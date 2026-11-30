import { z } from "zod";
import {
  countTldrUnits,
  extractTldrBlocks,
  TLDR_MAX_UNITS,
} from "../src/lib/tldr-length";
import { frontmatter } from "../src/lib/frontmatter";

export const PR_DESCRIPTION_FILE = "PR_DESCRIPTION";
export const ARTICLE_LENGTH_RULE = "review-rules/article-length.md";
export const ARTICLE_MAX_REVIEW_CHARACTERS = 18000;
export const SCRIPT_ONLY_RULE_IDS = new Set([
  "review-rules/pr-issue-link.md",
  ARTICLE_LENGTH_RULE,
]);

const reviewPathPattern =
  /^(?:content\/blog\/|src\/components\/interactive\/)[a-zA-Z0-9_./-]+\.(?:mdx|tsx?|jsx?)$/;

export function isSafeReviewPath(path: string) {
  return reviewPathPattern.test(path) && !path.split("/").includes("..");
}

const reviewFileSchema = z
  .string()
  .max(500)
  .refine(
    (value) => value === PR_DESCRIPTION_FILE || isSafeReviewPath(value),
    "Invalid review file",
  );

export const reviewIssueSchema = z
  .strictObject({
    severity: z.enum(["blocking", "advisory"]),
    rule: z.string().trim().min(1).max(200),
    file: reviewFileSchema,
    line: z.number().int().positive(),
    endLine: z.number().int().positive().optional(),
    action: z.enum(["add", "remove", "rewrite"]),
    scope: z.enum(["article", "section"]),
    issue: z.string().trim().min(1).max(2000),
    fix: z.string().trim().min(1).max(2000),
  })
  .refine(
    (value) => value.endLine === undefined || value.endLine >= value.line,
    {
      message: "endLine must not precede line",
      path: ["endLine"],
    },
  );

export const reviewResponseSchema = z
  .strictObject({
    结论: z.enum(["ac", "reject"]),
    文章主线: z.string().trim().min(1).max(600),
    问题: z.array(reviewIssueSchema).max(50),
  })
  .refine(
    (value) =>
      (value.结论 === "reject") ===
      value.问题.some((issue) => issue.severity === "blocking"),
    {
      message:
        "Conclusion must be reject exactly when at least one blocking issue exists",
      path: ["结论"],
    },
  );

export type ReviewIssue = z.infer<typeof reviewIssueSchema>;
export type ReviewResponse = z.infer<typeof reviewResponseSchema>;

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
  hasTables: boolean;
  hasFormulas: boolean;
  hasCode: boolean;
  hasExperimentSignals: boolean;
  hasDataClaims: boolean;
  declaresNoExperiment: boolean;
  articleType: "argument" | "practice";
  hasControlledComparison: boolean;
  hasAttributionClaim: boolean;
}

export interface ReviewContext {
  ruleIds: string[];
  files: Map<string, ReviewFileFacts>;
  contentComplete: boolean;
}

export interface ReviewMerge {
  file: string;
  line: number;
  endLine: number;
  kept: string;
  dropped: string[];
  reason: string;
}

export interface NormalizedReview {
  conclusion: ReviewResponse["结论"];
  mainLine: string;
  issues: ReviewIssue[];
  merges: ReviewMerge[];
  filtered: string[];
  adjusted: string[];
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

export class ReviewContractFailure extends Error {
  constructor(readonly problems: string[]) {
    super("review contract");
  }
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

export function deterministicReview(issues: ReviewIssue[]): NormalizedReview {
  return {
    conclusion: issues.some((issue) => issue.severity === "blocking")
      ? "reject"
      : "ac",
    mainLine: "文章没有完整进入评审上下文，因此本次不能给出通过结论。",
    issues: [...issues].sort(
      (left, right) =>
        Number(right.severity === "blocking") -
          Number(left.severity === "blocking") ||
        left.file.localeCompare(right.file) ||
        left.line - right.line ||
        left.rule.localeCompare(right.rule),
    ),
    merges: [],
    filtered: [],
    adjusted: [],
  };
}

const prose = (source: string) =>
  source
    .replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, " ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/~~~[\s\S]*?~~~/g, " ")
    .replace(/`[^`\n]*`/g, " ");

function articleType(source: string): "argument" | "practice" {
  try {
    const data = frontmatter(source);
    if (data && typeof data === "object" && "type" in data)
      return (data as { type?: unknown }).type === "practice"
        ? "practice"
        : "argument";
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
  if (/<table\b/i.test(source)) return true;
  const lines = source.split("\n");
  return lines.some((line, index) => {
    const next = lines[index + 1] ?? "";
    return (
      line.includes("|") &&
      /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(next)
    );
  });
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
      /<(?:ArticleImage|img|svg|figure)\b/i.test(visible),
    hasTables: hasMarkdownTable(visible),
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

const PRACTICE_EVALUATION_RULES = new Set([
  "review-rules/experiment-description.md",
  "review-rules/reproducible-experiment.md",
]);

const PRACTICE_CONTROLLED_RULES = new Set([
  "review-rules/ablation.md",
  "review-rules/reproducible-ablation.md",
  "review-rules/experiment-order.md",
]);

export function ruleApplicability(ruleId: string, facts: ReviewFileFacts) {
  if (SCRIPT_ONLY_RULE_IDS.has(ruleId)) return false;
  if (!facts.file.endsWith(".mdx")) return false;
  if (ruleId === "review-rules/practice-report.md")
    return facts.articleType === "practice";
  if (facts.articleType === "practice" && PRACTICE_EVALUATION_RULES.has(ruleId))
    return facts.hasExperimentSignals || facts.hasDataClaims;
  if (facts.articleType === "practice" && PRACTICE_CONTROLLED_RULES.has(ruleId))
    return (
      (facts.hasControlledComparison || facts.hasAttributionClaim) &&
      facts.hasDataClaims
    );
  switch (ruleId) {
    case "review-rules/image.md":
      return facts.hasImages;
    case "review-rules/table.md":
      return facts.hasTables;
    case "review-rules/experiment-description.md":
      return facts.hasExperimentSignals && !facts.declaresNoExperiment;
    case "review-rules/ablation.md":
    case "review-rules/reproducible-ablation.md":
    case "review-rules/experiment-order.md":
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
      hasTables: facts.hasTables,
      hasFormulas: facts.hasFormulas,
      hasCode: facts.hasCode,
      hasExperimentSignals: facts.hasExperimentSignals,
      hasDataClaims: facts.hasDataClaims,
      declaresNoExperiment: facts.declaresNoExperiment,
      articleType: facts.articleType,
      hasControlledComparison: facts.hasControlledComparison,
      hasAttributionClaim: facts.hasAttributionClaim,
      applicableRules: ruleIds.filter((ruleId) =>
        ruleApplicability(ruleId, facts),
      ),
      notApplicableRules: ruleIds.filter(
        (ruleId) => !ruleApplicability(ruleId, facts),
      ),
    })),
  };
}

function issueRange(issue: ReviewIssue) {
  return {
    start: issue.line,
    end: issue.endLine ?? issue.line,
  };
}

function rangesOverlap(
  left: { start: number; end: number },
  right: { start: number; end: number },
) {
  return left.start <= right.end && right.start <= left.end;
}

function claimsTldrOverLimit(issue: ReviewIssue) {
  const text = `${issue.issue} ${issue.fix}`;
  return (
    /(TLDR|摘要)[^。\n]{0,60}(?:超过|超出|超限)[^。\n]{0,40}(?:120|语义单位|上限)/i.test(
      text,
    ) ||
    /(?:120|语义单位|上限)[^。\n]{0,40}(?:超过|超出|超限|过长|太长)/i.test(text)
  );
}

function tldrLengthClaimIsFalse(issue: ReviewIssue, facts: ReviewFileFacts) {
  if (issue.rule !== "review-rules/summary.md" || !claimsTldrOverLimit(issue))
    return false;
  const range = issueRange(issue);
  const block =
    facts.tldr.find((candidate) =>
      rangesOverlap(range, {
        start: candidate.startLine,
        end: candidate.endLine,
      }),
    ) ?? (facts.tldr.length === 1 ? facts.tldr[0] : undefined);
  return block !== undefined && block.units <= block.maximum;
}

const globalClaimPattern =
  /(全文|通篇|整篇|全篇|全文中|the\s+(?:entire|whole)\s+(?:article|document)|across\s+the\s+(?:entire|whole)\s+article)/gi;

function sanitizeScope(
  issue: ReviewIssue,
  restricted: boolean,
): { issue: ReviewIssue; adjusted: boolean } {
  if (!restricted) return { issue, adjusted: false };
  const scope = "section";
  const issueText = issue.issue.replace(globalClaimPattern, "已提供的正文片段");
  const fix = issue.fix.replace(globalClaimPattern, "已提供的正文片段");
  return {
    issue: {
      ...issue,
      scope,
      issue: issueText,
      fix,
    },
    adjusted:
      issue.scope !== scope || issueText !== issue.issue || fix !== issue.fix,
  };
}

const rulePriority: Record<string, number> = {
  "review-rules/original-contribution.md": 95,
  "review-rules/title-slug-alignment.md": 92,
  "review-rules/evidence.md": 90,
  "review-rules/workload-specificity.md": 88,
  "review-rules/single-conclusion.md": 85,
  "review-rules/summary.md": 80,
  "review-rules/problem-section.md": 76,
  "review-rules/opening.md": 75,
  "review-rules/high-level-idea.md": 72,
  "review-rules/paragraph-intent.md": 68,
  "review-rules/experiment-description.md": 66,
  "review-rules/terminology.md": 64,
  "review-rules/experiment-order.md": 62,
  "review-rules/ablation.md": 60,
  "review-rules/reproducible-ablation.md": 58,
  "review-rules/notation.md": 54,
  "review-rules/table.md": 50,
  "review-rules/image.md": 46,
  "review-rules/academic-expression.md": 42,
  "review-rules/direct-writing.md": 38,
};

function issuePriority(issue: ReviewIssue) {
  return (
    (issue.severity === "blocking" ? 1000 : 0) +
    (rulePriority[issue.rule] ?? 0) +
    (issue.action === "remove" ? 1 : 0)
  );
}

function issueLabel(issue: ReviewIssue) {
  return `${issue.rule} / ${issue.action} / ${issue.issue}`;
}

function resolveConflicts(issues: ReviewIssue[]) {
  const keep = new Set<number>();
  const merges: ReviewMerge[] = [];
  const files = new Set(issues.map((issue) => issue.file));
  for (const file of files) {
    const indices = issues
      .map((issue, index) => ({ issue, index }))
      .filter(({ issue }) => issue.file === file)
      .sort(
        (left, right) =>
          left.issue.line - right.issue.line ||
          (left.issue.endLine ?? left.issue.line) -
            (right.issue.endLine ?? right.issue.line),
      );
    const groups: (typeof indices)[] = [];
    for (const candidate of indices) {
      const last = groups.at(-1);
      const lastEnd = last
        ? Math.max(...last.map(({ issue }) => issue.endLine ?? issue.line))
        : -1;
      if (last && candidate.issue.line <= lastEnd) last.push(candidate);
      else groups.push([candidate]);
    }
    for (const group of groups) {
      const actions = new Set(group.map(({ issue }) => issue.action));
      if (!actions.has("add") || !actions.has("remove")) {
        for (const { index } of group) keep.add(index);
        continue;
      }
      const ranked = [...group].sort(
        (left, right) =>
          issuePriority(right.issue) - issuePriority(left.issue) ||
          (left.issue.endLine ?? left.issue.line) -
            (right.issue.endLine ?? right.issue.line) ||
          left.issue.rule.localeCompare(right.issue.rule) ||
          left.issue.issue.localeCompare(right.issue.issue),
      );
      const [winner, ...dropped] = ranked;
      keep.add(winner.index);
      merges.push({
        file,
        line: Math.min(...group.map(({ issue }) => issue.line)),
        endLine: Math.max(
          ...group.map(({ issue }) => issue.endLine ?? issue.line),
        ),
        kept: issueLabel(winner.issue),
        dropped: dropped.map(({ issue }) => issueLabel(issue)),
        reason:
          "同一声明范围同时出现 add 与 remove；按严重级别、规则对文章主线的优先级，并在同分时优先删减，保留一条可执行的修改方向。",
      });
    }
  }
  return {
    issues: issues.filter((_, index) => keep.has(index)),
    merges,
  };
}

export function normalizeReview(
  review: ReviewResponse,
  context: ReviewContext,
): NormalizedReview {
  const problems: string[] = [];
  const filtered: string[] = [];
  const adjusted: string[] = [];
  const accepted: ReviewIssue[] = [];
  for (const [index, issue] of review.问题.entries()) {
    const position = index + 1;
    if (!context.ruleIds.includes(issue.rule)) {
      problems.push(`问题 ${position}: 使用了未提供的规则路径`);
      continue;
    }
    const facts = context.files.get(issue.file);
    if (!facts?.included) {
      problems.push(`问题 ${position}: 引用了未提供或不存在的文件`);
      continue;
    }
    const endLine = issue.endLine ?? issue.line;
    if (endLine < issue.line) {
      problems.push(`问题 ${position}: endLine 早于 line`);
      continue;
    }
    if (
      issue.line < facts.suppliedStartLine ||
      endLine > facts.suppliedEndLine
    ) {
      problems.push(`问题 ${position}: 行号超出已提供的范围`);
      continue;
    }
    if (!ruleApplicability(issue.rule, facts)) {
      filtered.push(`问题 ${position}: ${issue.rule} 对该文件不适用`);
      continue;
    }
    if (tldrLengthClaimIsFalse(issue, facts)) {
      filtered.push(`问题 ${position}: TLDR 计数没有超过 ${TLDR_MAX_UNITS}`);
      continue;
    }
    const narrowed = sanitizeScope(
      issue,
      !context.contentComplete || !facts.complete,
    );
    if (narrowed.adjusted) adjusted.push(`问题 ${position}: 审查范围已收窄`);
    accepted.push(narrowed.issue);
  }
  if (problems.length) throw new ReviewContractFailure(problems);

  if (accepted.some((issue) => issue.severity === "blocking"))
    adjusted.push("模型内容问题已降级为 advisory；只有确定性检查可以阻塞");
  const advisoryOnly = accepted.map((issue) => ({
    ...issue,
    severity: "advisory" as const,
  }));

  const deduplicated = new Map<string, ReviewIssue>();
  for (const issue of advisoryOnly) {
    const key = [
      issue.rule,
      issue.file,
      issue.line,
      issue.endLine ?? issue.line,
      issue.action,
    ].join("|");
    const existing = deduplicated.get(key);
    if (!existing) deduplicated.set(key, issue);
  }
  const conflictFree = resolveConflicts([...deduplicated.values()]);
  const issues = conflictFree.issues.sort(
    (left, right) =>
      Number(right.severity === "blocking") -
        Number(left.severity === "blocking") ||
      left.file.localeCompare(right.file) ||
      left.line - right.line ||
      (left.endLine ?? left.line) - (right.endLine ?? right.line) ||
      left.rule.localeCompare(right.rule) ||
      left.issue.localeCompare(right.issue),
  );
  const conclusion = "ac" as const;
  if (review.结论 !== conclusion)
    adjusted.push(
      `模型结论已从 ${review.结论} 调整为 ${conclusion}；内容审查不单独阻塞`,
    );
  const mainLine = context.contentComplete
    ? review.文章主线
    : review.文章主线.replace(globalClaimPattern, "已提供的正文片段");
  if (mainLine !== review.文章主线) adjusted.push("文章主线中的审查范围已收窄");
  return {
    conclusion,
    mainLine,
    issues,
    merges: conflictFree.merges,
    filtered,
    adjusted,
  };
}

export function blockingFingerprint(issues: ReviewIssue[]) {
  return issues
    .filter((issue) => issue.severity === "blocking")
    .map((issue) =>
      [
        issue.rule,
        issue.file,
        issue.line,
        issue.endLine ?? issue.line,
        issue.action,
      ].join("|"),
    )
    .sort();
}

export function extractPreviousReview(body: string) {
  const revision = /Advisory AI review · ([a-f0-9]{7,40})/i.exec(body)?.[1];
  const json = /```json\s*([\s\S]*?)```/i.exec(body)?.[1];
  if (!json) return undefined;
  try {
    const parsed: unknown = JSON.parse(json);
    if (!parsed || typeof parsed !== "object") return undefined;
    const review = parsed as {
      结论?: unknown;
      文章主线?: unknown;
      问题?: unknown;
      建议?: unknown;
    };
    return {
      revision,
      结论:
        review.结论 === "ac" || review.结论 === "reject"
          ? review.结论
          : undefined,
      文章主线:
        typeof review.文章主线 === "string"
          ? review.文章主线.slice(0, 600)
          : undefined,
      问题: Array.isArray(review.问题) ? review.问题.slice(0, 30) : undefined,
      建议: Array.isArray(review.建议)
        ? review.建议
            .filter((item): item is string => typeof item === "string")
            .slice(0, 30)
            .map((item) => item.slice(0, 800))
        : undefined,
    };
  } catch {
    return undefined;
  }
}
