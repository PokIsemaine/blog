import { articleSchema, type ArticleType } from "../src/lib/schema";
import {
  countTldrUnits,
  extractTldrBlocks,
  TLDR_MAX_UNITS,
} from "../src/lib/tldr-length";
import { frontmatter } from "../src/lib/frontmatter";
import {
  extractArticleMermaidMetrics,
  type MermaidMetrics,
} from "./figure-metrics";

export const PR_DESCRIPTION_FILE = "PR_DESCRIPTION";
export const ARTICLE_LENGTH_RULE = "review-rules/06-other/article-length.md";
export const ARTICLE_MAX_REVIEW_CHARACTERS = 18000;
export const SCRIPT_ONLY_RULE_IDS = new Set([
  "review-rules/06-other/pr-issue-link.md",
  ARTICLE_LENGTH_RULE,
]);

const reviewPathPattern =
  /^(?:content\/blog\/|src\/components\/interactive\/)[a-zA-Z0-9_./-]+\.(?:mdx|tsx?|jsx?)$/;

export function isSafeReviewPath(path: string) {
  const parts = path.split("/");
  return (
    reviewPathPattern.test(path) &&
    !parts.includes("..") &&
    !parts.includes("drafts")
  );
}

export interface ReviewIssue {
  severity: "blocking";
  rule: string;
  /** Exact leaf check, for rules with more than one scripted check. */
  code?: string;
  file: string;
  line: number;
  endLine?: number;
  action: "add" | "remove" | "rewrite";
  scope: "article" | "section";
  issue: string;
  fix: string;
}

export interface TldrFact {
  startLine: number;
  endLine: number;
  units: number;
  maximum: number;
}

export interface ReviewFileFacts {
  file: string;
  included: boolean;
  lineCount: number;
  suppliedStartLine: number;
  suppliedEndLine: number;
  complete: boolean;
  tldr: TldrFact[];
  tldrMalformed: boolean;
  hasImages: boolean;
  hasMermaidFigures: boolean;
  mermaidDiagrams: MermaidMetrics[];
  hasInteractiveFigures: boolean;
  hasTables: boolean;
  hasHeadings: boolean;
  hasLists: boolean;
  hasFormulas: boolean;
  hasCode: boolean;
  hasExperimentSignals: boolean;
  hasDataClaims: boolean;
  declaresNoExperiment: boolean;
  articleType: ArticleType;
  hasControlledComparison: boolean;
  hasAttributionClaim: boolean;
}

export interface ReviewFactsEntry {
  file: string;
  role: string;
  facts: ReviewFileFacts;
}

export interface ReviewContextFacts {
  contentComplete: boolean;
  diffComplete: boolean;
  omittedFiles: string[];
  diffTruncatedFiles: string[];
}

export interface ArticleReviewCoverage {
  file: string;
  sourceCharacters: number;
  lineCount: number;
  included: boolean;
  suppliedEndLine: number;
}

export function articleCoverageIssues(
  coverage: ArticleReviewCoverage[],
): ReviewIssue[] {
  const issues: ReviewIssue[] = [];
  for (const article of coverage) {
    const complete =
      article.included && article.suppliedEndLine >= article.lineCount;
    if (complete) continue;
    const firstOmittedLine = Math.min(
      article.lineCount,
      Math.max(1, article.suppliedEndLine + 1),
    );
    if (article.sourceCharacters > ARTICLE_MAX_REVIEW_CHARACTERS) {
      issues.push({
        severity: "blocking",
        rule: ARTICLE_LENGTH_RULE,
        file: article.file,
        line: firstOmittedLine,
        endLine: firstOmittedLine,
        action: "remove",
        scope: "article",
        issue: `文章有 ${article.sourceCharacters} 个字符，超过单篇 review 上限 ${ARTICLE_MAX_REVIEW_CHARACTERS}；全文无法被一次审查。`,
        fix: "删减重复、次要或可移到附录的内容，或拆成多篇文章，使全文落在上限内。",
      });
      continue;
    }
    issues.push({
      severity: "blocking",
      rule: ARTICLE_LENGTH_RULE,
      file: article.file,
      line: firstOmittedLine,
      endLine: firstOmittedLine,
      action: "rewrite",
      scope: "article",
      issue:
        article.suppliedEndLine > 0
          ? `本次 review 只提供了文章第 1-${article.suppliedEndLine} 行（共 ${article.lineCount} 行），全文未被完整审查。`
          : `本次 review 未提供文章正文（共 ${article.lineCount} 行），全文未被审查。`,
      fix: "缩短文章或拆分本次 PR，确保文章全文能进入一次 review。",
    });
  }
  return issues;
}

const prose = (source: string) =>
  source
    .replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, " ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/~~~[\s\S]*?~~~/g, " ")
    .replace(/`[^`\n]*`/g, " ");

function articleType(source: string): ArticleType {
  try {
    const data = frontmatter(source);
    const parsed = articleSchema.shape.type.safeParse(
      (data as { type?: unknown } | null | undefined)?.type,
    );
    if (parsed.success) return parsed.data;
  } catch {
    // Malformed frontmatter is a validation error; review falls back to argument.
  }
  return "argument";
}

function lineAt(source: string, index: number) {
  return source.slice(0, index).split("\n").length;
}

function extractTldrFacts(source: string) {
  try {
    const blocks = extractTldrBlocks(source);
    const matches = [
      ...source.matchAll(/<TLDR(?:\s[^>]*)?>([\s\S]*?)<\/TLDR>/g),
    ];
    return {
      tldr: matches.map((match, index) => ({
        startLine: lineAt(source, match.index ?? 0),
        endLine: lineAt(source, (match.index ?? 0) + match[0].length),
        units: countTldrUnits(blocks[index]),
        maximum: TLDR_MAX_UNITS,
      })),
      tldrMalformed: false,
    };
  } catch {
    return { tldr: [], tldrMalformed: true };
  }
}

function hasMarkdownTable(source: string) {
  if (/<(?:table|XetE2eTable|XetUploadTable)\b/i.test(source)) return true;
  const lines = source.split("\n");
  return lines.some((line, index) => {
    const next = lines[index + 1] ?? "";
    return (
      line.includes("|") &&
      /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(next)
    );
  });
}

function hasMarkdownHeading(source: string) {
  return /^#{1,6}\s+\S/m.test(source);
}

function hasMarkdownList(source: string) {
  return /^\s*(?:[-*+]|\d+[.)])\s+\S/m.test(source);
}

function hasMermaidFence(source: string): boolean {
  const body = source.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "");
  let fenceChar: "`" | "~" | null = null;
  let fenceLen = 0;

  for (const line of body.split(/\r?\n/)) {
    if (fenceChar === null) {
      const open = /^[ \t]*(`{3,}|~{3,})([^\n]*)$/.exec(line);
      if (!open) continue;
      const marker = open[1];
      const info = open[2];
      // CommonMark: backtick fence info strings cannot contain backticks.
      if (marker[0] === "`" && info.includes("`")) continue;
      fenceChar = marker[0] as "`" | "~";
      fenceLen = marker.length;
      const lang = info.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
      if (lang === "mermaid") return true;
      continue;
    }

    const closePattern = new RegExp(
      `^[ \\t]*${fenceChar}{${fenceLen},}[ \\t]*$`,
    );
    if (closePattern.test(line)) {
      fenceChar = null;
      fenceLen = 0;
    }
  }

  return false;
}

export function inspectReviewFile(
  file: string,
  source: string,
  suppliedEndLine?: number,
): ReviewFileFacts {
  const lineCount = source.split("\n").length;
  const endLine = Math.min(
    lineCount,
    Math.max(1, suppliedEndLine ?? lineCount),
  );
  const visible = prose(source);
  const hasInteractiveFigures = [
    ...visible.matchAll(
      /import\s+([^;"']+?)\s+from\s+["']@\/components\/interactive\/[a-zA-Z0-9_/-]+["']/g,
    ),
  ].some(([, clause]) =>
    [...clause.matchAll(/\b[A-Z][a-zA-Z0-9_]*\b/g)].some(([name]) =>
      new RegExp(`<${name}(?:\\s|/?>)`).test(visible),
    ),
  );
  const experimentScope = visible.replace(
    /(?:消融|ablation)\s*(?:实验|experiment)?/gi,
    " ",
  );
  const declaresNoExperiment =
    /(?:本文|本篇文章|这篇文章|本篇|作者|我|this (?:article|post)|we|our (?:article|post))[^。！？.!?\n]{0,40}(?:没有|未|不做|不含|不是|并非|not|no|without|do not|don't|did not|have not|has not)[^。！？.!?\n]{0,40}(实验|实测|测试|基准|benchmark|experiment|measurement)/i.test(
      experimentScope,
    ) ||
    /(决策建议|选型建议|不是[^。！？.!?\n]{0,20}(性能|收益|基准)[^。！？.!?\n]{0,20}结论)/i.test(
      visible,
    );
  const hasExperimentSignals =
    /(实验|实测|消融|ablation|experiment|benchmark|评测|测量|measurement|measured|随机种子|对照组|baseline)/i.test(
      visible,
    ) && !declaresNoExperiment;
  const declaresNoControlledComparison =
    /(?:没有|未|不做|不含|并非|不是|no|not|without)[^。！？.!?\n]{0,20}(?:消融|ablation|对照组|控制变量|A\/B|controlled|baseline|受控)/i.test(
      visible,
    );
  const hasControlledComparison =
    /(消融|ablation|对照组|控制变量|A\/B\s*(?:测试|test)|controlled\s+(?:experiment|comparison)|baseline\s+comparison)/i.test(
      visible,
    ) && !declaresNoControlledComparison;
  const changePattern =
    "(?:提升|提高|降低|减少|增加|下降|更快|更慢|节省|成本|吞吐|延迟|faster|slower|lower|higher|reduc(?:e|ed)|increas(?:e|ed)|improv(?:e|ed)|cut|drop|sav(?:e|ed)|cost|throughput|latency)";
  const hasAttributionClaim = new RegExp(
    `(?:因为|由于|归因于|得益于|because of|due to|thanks to|attributed to|caused by)[^。！？.!?\\n]{0,60}${changePattern}` +
      `|(?:导致|带来|使|led to|resulted in|caused|drove)[^。！？.!?\\n]{0,40}${changePattern}` +
      `|(?:the|this|our)\\s+(?:[a-z][a-z-]*\\s+){0,3}(?:change|configuration|optimization|migration|upgrade|fix|switch|approach|implementation)\\b[^。！？.!?\\n]{0,40}\\b(?:improved|reduced|increased|cut|dropped|lowered|raised|sped up|slowed down)\\b`,
    "i",
  ).test(visible);
  const hasMermaidFigures =
    hasMermaidFence(source) || /<MermaidDiagram(?:\s|\/?>)/.test(visible);
  return {
    file,
    included: true,
    lineCount,
    suppliedStartLine: 1,
    suppliedEndLine: endLine,
    complete: endLine === lineCount,
    ...extractTldrFacts(source),
    hasImages:
      /!\[[^\]]*\]\([^)]*\)/.test(visible) ||
      /<(?:ArticleImage|ScrollableFigure|AnimatedImage|img|svg|figure)\b/i.test(
        visible,
      ) ||
      hasMermaidFigures ||
      hasInteractiveFigures,
    hasMermaidFigures,
    mermaidDiagrams: hasMermaidFigures
      ? extractArticleMermaidMetrics(source)
      : [],
    hasInteractiveFigures,
    hasTables: hasMarkdownTable(visible),
    hasHeadings: hasMarkdownHeading(visible),
    hasLists: hasMarkdownList(visible),
    hasFormulas:
      /\\\(|\\\[|\\begin\{(?:equation|align|aligned)|<math\b|\$\$/.test(
        visible,
      ) || /\$[^$\n]*(?:\\[a-zA-Z]+|[_^]\{)[^$\n]*\$/.test(visible),
    hasCode: /(?:^|\n)\s*(?:`{3,}|~{3,})/.test(source),
    hasExperimentSignals,
    hasDataClaims:
      /\d/.test(visible) &&
      /(提升|提高|降低|减少|加速|节省|收益|成本|吞吐|延迟|准确率|错误率|内存|耗时|faster|slower|lower|higher|cut|drop|reduc(?:e|ed|es|ing)|increas(?:e|ed|es|ing)|improv(?:e|ed|es|ing)|sav(?:e|ed|es|ing)|costs?|throughput|latency|accuracy|error rate|memory|runtime|p50|p95|p99)/i.test(
        visible,
      ),
    declaresNoExperiment,
    articleType: articleType(source),
    hasControlledComparison,
    hasAttributionClaim,
  };
}

const PRACTICE_CONTROLLED_RULES = new Set([
  "review-rules/06-other/ablation.md",
]);

export const EXPERIMENT_GENERAL_RULE =
  "review-rules/02-section/experiments/general.md";
export const EXPERIMENT_MATERIALS_RULE =
  "review-rules/02-section/experiments/materials.md";
export const EXPERIMENT_ABLATION_RULE =
  "review-rules/02-section/experiments/ablation.md";

const EXPERIMENT_RULE_SECTIONS = new Map([
  [EXPERIMENT_GENERAL_RULE, ["正文与工程细节", "证据顺序"]],
  [EXPERIMENT_MATERIALS_RULE, ["材料与运行入口"]],
  [EXPERIMENT_ABLATION_RULE, ["消融变体"]],
]);

export function experimentReviewSections(facts: ReviewFileFacts) {
  if (!facts.file.endsWith(".mdx")) return [];
  const description =
    facts.articleType === "practice"
      ? facts.hasExperimentSignals || facts.hasDataClaims
      : facts.hasExperimentSignals && !facts.declaresNoExperiment;
  const order =
    facts.articleType === "practice"
      ? (facts.hasControlledComparison || facts.hasAttributionClaim) &&
        facts.hasDataClaims
      : facts.hasExperimentSignals &&
        facts.hasDataClaims &&
        !facts.declaresNoExperiment;
  return [
    description ? "正文与工程细节" : "",
    description ? "材料与运行入口" : "",
    order ? "证据顺序" : "",
    order ? "消融变体" : "",
  ].filter(Boolean);
}

export function ruleApplicability(ruleId: string, facts: ReviewFileFacts) {
  if (SCRIPT_ONLY_RULE_IDS.has(ruleId)) return false;
  if (!facts.file.endsWith(".mdx")) return false;
  const experimentSections = EXPERIMENT_RULE_SECTIONS.get(ruleId);
  if (experimentSections) {
    const activeSections = new Set(experimentReviewSections(facts));
    return experimentSections.some((section) => activeSections.has(section));
  }
  if (ruleId === "review-rules/02-section/headings.md")
    return facts.hasHeadings;
  if (ruleId === "review-rules/03-paragraph/lists.md") return facts.hasLists;
  if (ruleId === "review-rules/05-presentation/figures/mermaid.md")
    return facts.hasMermaidFigures;
  if (ruleId === "review-rules/05-presentation/figures/interactive-figure.md")
    return facts.hasInteractiveFigures;
  if (ruleId.startsWith("review-rules/05-presentation/figures/"))
    return facts.hasImages;
  if (ruleId.startsWith("review-rules/05-presentation/tables/"))
    return facts.hasTables;
  if (ruleId === "review-rules/01-article/argument.md")
    return facts.articleType === "argument";
  if (ruleId === "review-rules/01-article/tutorial.md")
    return facts.articleType === "tutorial";
  if (ruleId === "review-rules/01-article/practice.md")
    return facts.articleType === "practice";
  if (facts.articleType === "practice" && PRACTICE_CONTROLLED_RULES.has(ruleId))
    return (
      (facts.hasControlledComparison || facts.hasAttributionClaim) &&
      facts.hasDataClaims
    );
  if (ruleId === "review-rules/06-other/statistics.md")
    return (
      (facts.hasExperimentSignals && facts.hasDataClaims) ||
      (facts.articleType === "practice" && facts.hasDataClaims)
    );
  switch (ruleId) {
    case "review-rules/06-other/ablation.md":
      return (
        facts.hasExperimentSignals &&
        facts.hasDataClaims &&
        !facts.declaresNoExperiment
      );
    default:
      return true;
  }
}

export function reviewFactsForPrompt(
  entries: ReviewFactsEntry[],
  ruleIds: string[],
  context: ReviewContextFacts,
) {
  return {
    context: {
      contentComplete: context.contentComplete,
      diffComplete: context.diffComplete,
      omittedFiles: context.omittedFiles,
      diffTruncatedFiles: context.diffTruncatedFiles,
      tldrMaximumUnits: TLDR_MAX_UNITS,
    },
    files: entries.map(({ file, role, facts }) => ({
      file,
      role,
      lineCount: facts.lineCount,
      suppliedLineRange: [facts.suppliedStartLine, facts.suppliedEndLine],
      contentComplete: facts.complete,
      tldr: {
        malformed: facts.tldrMalformed,
        status: facts.tldrMalformed
          ? "malformed"
          : facts.tldr.length
            ? facts.tldr.every((block) => block.units <= block.maximum)
              ? "pass"
              : "fail"
            : "absent",
        blocks: facts.tldr,
      },
      hasImages: facts.hasImages,
      hasMermaidFigures: facts.hasMermaidFigures,
      mermaidDiagrams: facts.mermaidDiagrams,
      hasInteractiveFigures: facts.hasInteractiveFigures,
      hasTables: facts.hasTables,
      hasHeadings: facts.hasHeadings,
      hasLists: facts.hasLists,
      hasFormulas: facts.hasFormulas,
      hasCode: facts.hasCode,
      hasExperimentSignals: facts.hasExperimentSignals,
      hasDataClaims: facts.hasDataClaims,
      declaresNoExperiment: facts.declaresNoExperiment,
      articleType: facts.articleType,
      hasControlledComparison: facts.hasControlledComparison,
      hasAttributionClaim: facts.hasAttributionClaim,
      experimentReviewSections: experimentReviewSections(facts),
      applicableRules: ruleIds.filter((ruleId) =>
        ruleApplicability(ruleId, facts),
      ),
      notApplicableRules: ruleIds.filter(
        (ruleId) => !ruleApplicability(ruleId, facts),
      ),
    })),
  };
}
