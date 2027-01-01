import { readdir, readFile, realpath } from "node:fs/promises";
import { resolve, relative, isAbsolute, sep } from "node:path";
import { fromMarkdown } from "mdast-util-from-markdown";
import {
  EXPERIMENT_GENERAL_RULE,
  SCRIPT_ONLY_RULE_IDS,
  ruleApplicability,
  experimentReviewSections,
  type ReviewFactsEntry,
} from "./ai-review-core";
import { SCRIPT_HEADING_CHECKS } from "./structure-policy";
import { readReviewStatus, replaceReviewStatus } from "./review-markdown";

export const RULE_CATEGORIES: Record<string, string> = {
  ART: "1. 文章核心",
  SEC: "2. 章节",
  PAR: "3. 段落",
  SEN: "4. 句子",
  TBL: "5. 表格",
  FIG: "6. 图片",
  OTH: "7. 证据与其他要求",
};
const results = [
  "通过",
  "建议",
  "未通过",
  "待核验",
  "未审查",
  "不适用",
] as const;
const modelSubtypeRules = new Set([
  "review-rules/05-presentation/figures/architecture-diagram.md",
  "review-rules/05-presentation/figures/method-diagram.md",
  "review-rules/05-presentation/figures/experiment-plot.md",
  "review-rules/05-presentation/tables/comparison-table.md",
  "review-rules/05-presentation/tables/experiment-table.md",
  "review-rules/05-presentation/tables/taxonomy-table.md",
  "review-rules/04-sentence/notation.md",
]);
export type RuleResult = (typeof results)[number];
export interface RuleDefinition {
  code: string;
  path: string;
  title: string;
  category: string;
  text: string;
  group: string;
  strength: "严格禁止" | "建议";
  section: string;
  conditional?: boolean;
}
export interface RuleCheck extends RuleDefinition {
  engine: "script" | "model";
  scope: string[];
  result: RuleResult;
  items: string;
  detail: string;
}

export async function loadRuleCatalog(root: string): Promise<RuleDefinition[]> {
  const checkout = await realpath(root);
  const paths: string[] = [];
  async function walk(directory: string) {
    let entries;
    try {
      entries = await readdir(resolve(checkout, directory), {
        withFileTypes: true,
      });
    } catch (error) {
      if (
        (error as NodeJS.ErrnoException).code === "ENOENT" &&
        directory === "review-rules"
      )
        return;
      throw error;
    }
    for (const entry of entries) {
      if (entry.isDirectory() && /^[a-zA-Z0-9_-]+$/.test(entry.name)) {
        await walk(`${directory}/${entry.name}`);
      } else if (
        entry.name !== "README.md" &&
        /^[a-zA-Z0-9_-]+\.md$/.test(entry.name)
      ) {
        paths.push(`${directory}/${entry.name}`);
      }
    }
  }
  await walk("review-rules");
  const seen = new Set<string>();
  const rules: RuleDefinition[] = [];
  for (const path of paths.sort()) {
    const actual = await realpath(resolve(checkout, path));
    const local = relative(checkout, actual);
    if (isAbsolute(local) || local === ".." || local.startsWith(`..${sep}`))
      throw new Error("Review rule must remain inside checkout");
    const text = await readFile(actual, "utf8");
    const nodes = fromMarkdown(text).children;
    const declarations = [
      ...nodes
        .filter((n) => n.type === "html")
        .map((n) => n.value)
        .join("\n")
        .matchAll(/<!--\s*review-rule:\s*([^\s]+)\s*-->/g),
    ];
    const code = declarations[0]?.[1];
    if (
      declarations.length !== 1 ||
      !/^RR-(ART|SEC|PAR|SEN|TBL|FIG|OTH)-[A-Z]+(?:-[A-Z]+)*$/.test(code ?? "")
    )
      throw new Error(`Expected one semantic review-rule group in ${path}`);
    if (seen.has(code)) throw new Error(`Duplicate review-rule group ${code}`);
    seen.add(code);
    const headings: { depth: number; title: string }[] = [];
    let count = 0;
    const lines = nodes.flatMap((node) => {
      const source = (n: typeof node) =>
        text.slice(n.position!.start.offset!, n.position!.end.offset!);
      if (node.type === "heading") return [source(node)];
      if (node.type === "list")
        return node.children.map((item) =>
          text
            .slice(item.position!.start.offset!, item.position!.end.offset!)
            .replace(/\s*\n\s*/g, " "),
        );
      return [];
    });
    for (const line of lines) {
      const heading = line.match(/^(#{1,6}) (.+)$/);
      if (heading) {
        while (headings.length && headings.at(-1)!.depth >= heading[1].length)
          headings.pop();
        headings.push({ depth: heading[1].length, title: heading[2] });
      }
      const bullet = line.match(/^- (.+)$/);
      if (!bullet) continue;
      const strength =
        bullet[1].match(/\*\*(严格禁止|建议)\*\*/)?.[1] ??
        headings.findLast((h) => h.title === "严格禁止" || h.title === "建议")
          ?.title;
      const markers = [
        ...line.matchAll(/<!--\s*check:\s*([^\s;]+)(; conditional)?\s*-->/g),
      ];
      if (!strength && !markers.length) continue; // Sources/context are not checks.
      if (!markers.length)
        throw new Error(`Unnumbered requirement in ${path}: ${line}`);
      if (markers.length !== 1 || !/^\d{3}$/.test(markers[0][1]) || !strength)
        throw new Error(`Invalid check declaration in ${path}`);
      const leafCode = `${code}.${markers[0][1]}`;
      if (seen.has(leafCode)) throw new Error(`Duplicate check ${leafCode}`);
      seen.add(leafCode);
      const body = bullet[1]
        .replace(/<!--.*?-->/g, "")
        .replace(/^\s*\*\*(严格禁止|建议)\*\*：?\s*/, "")
        .trim();
      const section = headings
        .filter(
          (h) => h.depth > 1 && h.title !== "严格禁止" && h.title !== "建议",
        )
        .map((h) => h.title)
        .join(" / ");
      rules.push({
        code: leafCode,
        group: code,
        path,
        title: `${section ? section + " / " : ""}${body.slice(0, 36)}${body.length > 36 ? "…" : ""}`,
        category: code.split("-")[1],
        text: body,
        strength: strength as RuleDefinition["strength"],
        section,
        conditional: Boolean(markers[0][2]),
      });
      count++;
    }
    if (!count) throw new Error(`Expected numbered checks in ${path}`);
  }
  return rules;
}

export function createRuleChecks(
  rules: RuleDefinition[],
  entries: ReviewFactsEntry[],
): RuleCheck[] {
  return rules.map((rule) => {
    const always = SCRIPT_ONLY_RULE_IDS.has(rule.path);
    const script =
      always ||
      Object.values<string>(SCRIPT_HEADING_CHECKS).includes(rule.code);
    const scope = entries
      .filter(
        (e) =>
          e.file.endsWith(".mdx") &&
          (always ||
            (ruleApplicability(rule.path, e.facts) &&
              (rule.path !== EXPERIMENT_GENERAL_RULE ||
                experimentReviewSections(e.facts).some((section) =>
                  rule.section.startsWith(section),
                )))),
      )
      .map((e) => e.file);
    return {
      ...rule,
      engine: script ? "script" : "model",
      scope,
      result: scope.length ? "未审查" : "不适用",
      items: scope.join("；") || "无适用对象",
      detail: scope.length
        ? "尚未执行该规则检查。"
        : "审查范围内没有适用对象。",
    };
  });
}

export function summarizeRuleChecks(checks: RuleCheck[]) {
  const count = (result: RuleResult) =>
    checks.filter((c) => c.result === result).length;
  const passed = count("通过"),
    suggested = count("建议"),
    failed = count("未通过");
  return {
    total: checks.length,
    reviewed: passed + suggested + failed,
    passed,
    suggested,
    failed,
    pending: count("待核验"),
    unreviewed: count("未审查"),
    notApplicable: count("不适用"),
  };
}
const cell = (value: string) =>
  value.replaceAll("|", "\\|").replace(/[\r\n]+/g, "；");
export function renderRuleStatistics(checks: RuleCheck[]) {
  const rows = Object.entries(RULE_CATEGORIES).map(
    ([category, label]) =>
      [label, checks.filter((c) => c.category === category)] as const,
  );
  rows.push(["合计", checks]);
  return (
    "| 分类 | 总 rule 数 | 已 review | 通过 | 建议 | 未通过 | 待核验 | 未审查 | 不适用 |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- |\n" +
    rows
      .map(([label, group]) => {
        const s = summarizeRuleChecks([...group]);
        return `| ${label} | ${s.total} | ${s.reviewed} | ${s.passed} | ${s.suggested} | ${s.failed} | ${s.pending} | ${s.unreviewed} | ${s.notApplicable} |`;
      })
      .join("\n")
  );
}
export function renderRuleChecks(checks: RuleCheck[]) {
  return Object.entries(RULE_CATEGORIES)
    .flatMap(([category, label]) => {
      const candidates = checks.filter((c) => c.category === category);
      if (!candidates.length) return [];
      return [
        `### ${label}\n\n` +
          [...new Set(candidates.map((c) => c.group))]
            .map((group) => {
              const members = candidates.filter((c) => c.group === group);
              return (
                `#### ${group} · [规则来源](${members[0].path})\n\n| 编码 | Rule | 结果 | 覆盖对象与具体条目 | 依据与结论 |\n| --- | --- | --- | --- | --- |\n` +
                members
                  .map(
                    (c) =>
                      `| ${c.code} | ${cell(c.title)}（${c.strength}；${c.engine === "script" ? "脚本" : "模型"}） | ${c.result} | ${cell(c.items)} | ${cell(c.detail)} |`,
                  )
                  .join("\n")
              );
            })
            .join("\n\n"),
      ];
    })
    .join("\n\n");
}

export type SpecialistId =
  "structure" | "evidence" | "expression" | "presentation" | "occam";

export interface SpecialistDefinition {
  id: SpecialistId;
  label: string;
  focus: string;
}

export const REVIEW_SPECIALISTS: readonly SpecialistDefinition[] = [
  {
    id: "structure",
    label: "reviewer-structure",
    focus:
      "Article core, thesis, scope, non-experiment sections, content focus (minimizing incidental boundary cases/config values outside implementation articles), and paragraph organization.",
  },
  {
    id: "evidence",
    label: "reviewer-evidence",
    focus:
      "Experiments, materials/reproducibility, ablation, evidence support, statistics, and citation traceability.",
  },
  {
    id: "expression",
    label: "reviewer-expression",
    focus:
      "Sentence clarity, syntax, cohesion, mathematical notation, and terminology discipline (avoiding jargon pile-ups and removing unnecessary terms).",
  },
  {
    id: "presentation",
    label: "reviewer-presentation",
    focus:
      "Tables, figures, Mermaid diagram audit, and quantitative complexity metrics provided in REVIEW_FACTS.files[].mermaidDiagrams.",
  },
  {
    id: "occam",
    label: "reviewer-occam",
    focus:
      "Independent Occam's razor deletion test: prune unnecessary concepts, layers, redundancies, and detours while strictly preserving boundary conditions, evidence, counterexamples, and failure costs.",
  },
];

export interface SpecialistRuleBatch extends SpecialistDefinition {
  part: number;
  totalParts: number;
  checks: RuleCheck[];
}

const EVIDENCE_GROUPS = new Set([
  "RR-SEC-EXPERIMENTS",
  "RR-SEC-EXPERIMENT-MATERIALS",
  "RR-SEC-EXPERIMENT-ABLATION",
  "RR-OTH-EVIDENCE",
  "RR-OTH-STATISTICS",
  "RR-OTH-CITATION",
  "RR-OTH-ABLATION",
]);

function assignSpecialist(check: RuleCheck): SpecialistId {
  if (check.group === "RR-OTH-OCCAM") return "occam";
  if (EVIDENCE_GROUPS.has(check.group)) return "evidence";
  if (check.category === "SEN" || check.group === "RR-OTH-TERMINOLOGY")
    return "expression";
  if (check.category === "TBL" || check.category === "FIG")
    return "presentation";
  return "structure";
}

/**
 * Partition eligible model checks across orthogonal specialist reviewers so
 * each dimension runs independently in parallel; split any specialist over `size`.
 */
export function specialistRuleBatches(
  checks: RuleCheck[],
  size = 20,
): SpecialistRuleBatch[] {
  if (!Number.isInteger(size) || size < 1 || size > 20)
    throw new Error("Invalid review batch size");
  const eligible = checks.filter(
    (c) => c.engine === "model" && c.result !== "不适用",
  );
  const grouped = new Map<SpecialistId, RuleCheck[]>();
  for (const check of eligible) {
    const id = assignSpecialist(check);
    const list = grouped.get(id) ?? [];
    list.push(check);
    grouped.set(id, list);
  }
  const batches: SpecialistRuleBatch[] = [];
  for (const specialist of REVIEW_SPECIALISTS) {
    const members = grouped.get(specialist.id);
    if (!members?.length) continue;
    const totalParts = Math.ceil(members.length / size);
    for (let part = 0; part < totalParts; part++) {
      batches.push({
        ...specialist,
        part: part + 1,
        totalParts,
        checks: members.slice(part * size, (part + 1) * size),
      });
    }
  }
  return batches;
}

// Full article context is supplied to every batch; only the scored checks differ.
export function modelRuleBatches(checks: RuleCheck[], size = 20) {
  if (!Number.isInteger(size) || size < 1 || size > 20)
    throw new Error("Invalid review batch size");
  const eligible = checks.filter(
    (c) => c.engine === "model" && c.result !== "不适用",
  );
  const batches: RuleCheck[][] = [];
  for (let start = 0; start < eligible.length; start += size)
    batches.push(eligible.slice(start, start + size));
  return batches;
}

export function mergeModelReports(
  reports: { report: string; checks: RuleCheck[] }[],
  baseline: RuleCheck[],
) {
  if (!reports.length) throw new Error("Missing model reports");
  const evaluated = new Map<string, RuleCheck>();
  for (const report of reports)
    for (const check of report.checks) {
      if (evaluated.has(check.code))
        throw new Error(`Duplicate batch check: ${check.code}`);
      if (
        !baseline.some(
          (c) =>
            c.code === check.code &&
            c.engine === "model" &&
            c.result !== "不适用",
        )
      )
        throw new Error(`Unknown batch check: ${check.code}`);
      evaluated.set(check.code, check);
    }
  const checks = baseline.map((check) => {
    if (check.engine === "script" || check.result === "不适用") return check;
    const result = evaluated.get(check.code);
    if (!result) throw new Error(`Missing batch check: ${check.code}`);
    return result;
  });
  const counts = summarizeRuleChecks(checks);
  const status =
    counts.failed ||
    reports.some((r) => readReviewStatus(r.report) === "reject")
      ? "reject"
      : counts.pending ||
          counts.unreviewed ||
          reports.some((r) => readReviewStatus(r.report) === "incomplete")
        ? "incomplete"
        : "accept";
  const content = (report: string, name: string) => {
    const range = section(report, name);
    return report.slice(range.start, range.end).trim();
  };
  const body = ["结构与表达检查", "严格禁止项", "建议", "待核验与限制"]
    .map((name) => {
      const parts = [...new Set(reports.map((r) => content(r.report, name)))];
      return `## ${name}\n\n${parts.join("\n\n")}`;
    })
    .join("\n\n");
  return {
    checks,
    report: `# Review 结果\n\nReview-Status: ${status}\n\n## 审查统计\n\n${renderRuleStatistics(checks)}\n\n## 分类逐项审查\n\n${renderRuleChecks(checks)}\n\n## 文章核心\n\n${content(reports[0].report, "文章核心")}\n\n${body}`,
  };
}

function section(markdown: string, title: string) {
  const nodes = fromMarkdown(markdown).children;
  function semanticText(node: {
    value?: string;
    children?: readonly unknown[];
  }): string {
    if (node.value !== undefined) return node.value;
    return (node.children ?? [])
      .map((child) => semanticText(child as Parameters<typeof semanticText>[0]))
      .join("");
  }
  const matches = nodes.flatMap((n, index) =>
    n.type === "heading" && n.depth === 2 && semanticText(n).trim() === title
      ? [index]
      : [],
  );
  if (matches.length !== 1)
    throw new Error(`Expected one report section: ${title}`);
  const start = matches[0];
  const heading = nodes[start];
  let endIndex = start + 1;
  while (
    endIndex < nodes.length &&
    !(
      nodes[endIndex].type === "heading" &&
      (nodes[endIndex] as { depth: number }).depth <= 2
    )
  )
    endIndex++;
  return {
    start: heading.position!.end.offset!,
    end: nodes[endIndex]?.position?.start.offset ?? markdown.length,
    nodes: nodes.slice(start + 1, endIndex),
  };
}

// Only top-level prose tables count. Fenced/quoted examples are not coverage.
export function completeModelReport(markdown: string, baseline: RuleCheck[]) {
  const status = readReviewStatus(markdown);
  if (status === "skipped") throw new Error("Model cannot skip review");
  for (const title of [
    "文章核心",
    "结构与表达检查",
    "严格禁止项",
    "建议",
    "待核验与限制",
  ]) {
    const range = section(markdown, title);
    if (!markdown.slice(range.start, range.end).trim())
      throw new Error(`Empty report section: ${title}`);
  }
  const ledger = section(markdown, "分类逐项审查");
  const parsed = new Map<
    string,
    { result: RuleResult; items: string; detail: string }
  >();
  for (const node of ledger.nodes) {
    if (node.type !== "paragraph") continue;
    const text = markdown.slice(
      node.position!.start.offset!,
      node.position!.end.offset!,
    );
    for (const line of text.split("\n")) {
      const columns = line
        .trim()
        .split(/(?<!\\)\|/)
        .map((c) => c.trim());
      const code = columns[1]?.replaceAll("`", "");
      if (!code?.startsWith("RR-")) continue;
      const check = baseline.find((c) => c.code === code);
      if (!check || parsed.has(code))
        throw new Error(`Unknown or duplicate rule row: ${code}`);
      if (
        columns.length !== 7 ||
        !results.includes(columns[3] as RuleResult) ||
        !columns[4] ||
        !columns[5]
      )
        throw new Error(`Invalid rule row: ${code}`);
      const result = columns[3] as RuleResult;
      if (check.strength === "建议" && result === "未通过")
        throw new Error(`Recommendation cannot fail: ${code}`);
      if (check.engine === "script" && check.result !== result)
        throw new Error(`Cannot override script rule ${code}`);
      if (check.result === "不适用" && result !== "不适用")
        throw new Error(`Rule is not applicable: ${code}`);
      if (
        check.result !== "不适用" &&
        result === "不适用" &&
        !modelSubtypeRules.has(check.path) &&
        !check.conditional
      )
        throw new Error(`Cannot exclude an applicable rule: ${code}`);
      if (
        check.engine === "model" &&
        !check.scope.every((file) =>
          new Set(
            columns[4].match(
              /(?<![a-zA-Z0-9_./-])(?:content\/blog|src\/components\/interactive)\/[a-zA-Z0-9_./-]+/g,
            ) ?? [],
          ).has(file),
        )
      )
        throw new Error(`Missing article scope: ${code}`);
      parsed.set(code, { result, items: columns[4], detail: columns[5] });
    }
  }
  const checks = baseline.map((check) => {
    if (check.engine === "script" || check.result === "不适用") return check;
    const row = parsed.get(check.code);
    if (!row) throw new Error(`Missing rule row: ${check.code}`);
    return { ...check, ...row };
  });
  const counts = summarizeRuleChecks(checks);
  const finalStatus =
    status === "reject" || counts.failed
      ? "reject"
      : status === "incomplete" || counts.pending || counts.unreviewed
        ? "incomplete"
        : "accept";
  const stats = section(markdown, "审查统计");
  // Apply from the end so source offsets remain valid.
  let output = markdown;
  for (const replacement of [
    { ...stats, body: renderRuleStatistics(checks) },
    { ...ledger, body: renderRuleChecks(checks) },
  ].sort((a, b) => b.start - a.start)) {
    output =
      output.slice(0, replacement.start) +
      "\n\n" +
      replacement.body +
      "\n\n" +
      output.slice(replacement.end);
  }
  return { report: replaceReviewStatus(output, finalStatus), checks };
}
