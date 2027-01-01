import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  loadRuleCatalog,
  modelRuleBatches,
  specialistRuleBatches,
  mergeModelReports,
  createRuleChecks,
  summarizeRuleChecks,
  renderRuleStatistics,
  renderRuleChecks,
  completeModelReport,
  type RuleDefinition,
} from "./review-rules";
import { inspectReviewFile } from "./ai-review-core";
import { readReviewStatus } from "./review-markdown";

const rule = (code: string, path: string): RuleDefinition => ({
  code,
  path,
  title: code,
  category: code.split("-")[1],
  text: "",
  group: code.split(".")[0],
  strength: "严格禁止",
  section: "",
});
const catalog = [
  rule("RR-ART-GENERAL.001", "review-rules/01-article/general.md"),
  rule("RR-FIG-GENERAL.001", "review-rules/05-presentation/figures/image.md"),
  rule("RR-OTH-ARTICLE-LENGTH.001", "review-rules/06-other/article-length.md"),
  rule("RR-OTH-PR-ISSUE-LINK.001", "review-rules/06-other/pr-issue-link.md"),
];
const entries = ["zh", "en"].map((lang) => ({
  file: `content/blog/post/${lang}.mdx`,
  role: "article context",
  facts: inspectReviewFile(`content/blog/post/${lang}.mdx`, "A claim.", 1),
}));
const modelReport = (rows: string, status = "accept") =>
  `# Review 结果\n\nReview-Status: ${status}\n\n## 审查统计\n\nUntrusted numbers: 999\n\n## 分类逐项审查\n\n| 编码 | Rule | 结果 | 覆盖对象与具体条目 | 依据与结论 |\n| --- | --- | --- | --- |\n${rows}\n\n## 文章核心\n\nA bounded claim.\n\n## 结构与表达检查\n\n已核对。\n\n## 严格禁止项\n\n无。\n\n## 建议\n\n无。\n\n## 待核验与限制\n\n无。`;
const row = (status = "通过", scope = entries.map((e) => e.file).join("；")) =>
  `| RR-ART-GENERAL.001 | article-core | ${status} | ${scope}；读者与范围 | 正文第 1 行给出读者任务。 |`;

test("repository catalog counts checks separately from semantic groups and preserves specializations", async () => {
  const rules = await loadRuleCatalog(process.cwd());
  assert.equal(new Set(rules.map((r) => r.path)).size, 33);
  assert.ok(rules.length > 100);
  assert.equal(new Set(rules.map((r) => r.code)).size, rules.length);
  assert.ok(
    rules.every((r) =>
      /^RR-(ART|SEC|PAR|SEN|TBL|FIG|OTH)-[A-Z-]+\.\d{3}$/.test(r.code),
    ),
  );
  assert.ok(rules.filter((r) => r.group === "RR-SEC-EXPERIMENTS").length > 2);
  assert.ok(rules.some((r) => r.group === "RR-SEC-EXPERIMENT-MATERIALS"));
  assert.ok(rules.some((r) => r.group === "RR-SEC-EXPERIMENT-ABLATION"));
  assert.ok(rules.some((r) => r.group === "RR-SEC-HEADINGS"));
  assert.ok(rules.some((r) => r.group === "RR-PAR-LISTS"));
  assert.ok(rules.some((r) => r.group === "RR-OTH-STATISTICS"));
  assert.ok(rules.some((r) => r.group === "RR-FIG-MERMAID"));
  assert.ok(rules.some((r) => r.group === "RR-OTH-OCCAM"));
  assert.ok(rules.some((r) => r.code === "RR-SEC-GENERAL.012"));
  assert.ok(rules.some((r) => r.code === "RR-OTH-TERMINOLOGY.007"));
  assert.ok(rules.some((r) => r.code === "RR-OTH-TERMINOLOGY.008"));
  for (const name of [
    "general",
    "argument",
    "practice",
    "tutorial",
    "summary",
  ]) {
    assert.ok(
      rules.some((r) => r.path === `review-rules/01-article/${name}.md`),
    );
  }
  const checks = createRuleChecks(rules, entries);
  assert.ok(
    checks
      .filter((c) => c.group === "RR-ART-PRACTICE")
      .every((c) => c.result === "不适用"),
  );
  assert.ok(
    checks
      .filter((c) => c.group === "RR-SEN-NOTATION")
      .every((c) => c.category === "SEN"),
  );
  assert.equal(
    rules.filter((r) => r.path.endsWith("/article-length.md")).length,
    1,
  );
  assert.equal(
    rules.filter((r) => r.path.endsWith("/pr-issue-link.md")).length,
    1,
  );
});

test("a rule is counted once with all relevant article scopes; unrun checks never pass", () => {
  const checks = createRuleChecks(catalog, entries);
  assert.equal(checks.length, 4);
  assert.deepEqual(
    checks[0].scope,
    entries.map((e) => e.file),
  );
  assert.equal(checks[1].result, "不适用");
  assert.equal(checks[2].result, "未审查");
  assert.deepEqual(summarizeRuleChecks(checks), {
    total: 4,
    reviewed: 0,
    passed: 0,
    suggested: 0,
    failed: 0,
    pending: 0,
    unreviewed: 3,
    notApplicable: 1,
  });
  checks[0].result = "建议";
  checks[2].result = "通过";
  checks[3].result = "未通过";
  const summary = summarizeRuleChecks(checks);
  assert.equal(
    summary.reviewed,
    summary.passed + summary.suggested + summary.failed,
  );
  assert.equal(
    summary.total,
    summary.reviewed +
      summary.pending +
      summary.unreviewed +
      summary.notApplicable,
  );
  assert.match(renderRuleStatistics(checks), /合计.*4.*3.*1.*1.*1/);
  assert.match(renderRuleChecks(checks), /### 1\. 文章核心/);
});

test("model report gets grouped rows and derived statistics; script checks cannot be overridden", () => {
  const checks = createRuleChecks(catalog, entries);
  checks[2].result = "通过";
  checks[3].result = "通过";
  const completed = completeModelReport(modelReport(row("建议")), checks);
  assert.equal(readReviewStatus(completed.report), "accept");
  assert.doesNotMatch(completed.report, /999/);
  assert.match(completed.report, /RR-ART-GENERAL.001/);
  assert.match(completed.report, /RR-OTH-PR-ISSUE-LINK.001/);
  assert.match(completed.report, /### 6\. 图片/);
  assert.throws(
    () =>
      completeModelReport(
        modelReport(
          `${row()}\n| RR-OTH-PR-ISSUE-LINK.001 | PR | 未通过 | PR | invented |`,
        ),
        checks,
      ),
    /script|脚本/,
  );
});

test("unknown, duplicate, missing and incomplete-scope rows require repair", () => {
  const checks = createRuleChecks(catalog, entries);
  for (const rows of [
    "",
    `${row()}\n${row()}`,
    row().replace("RR-ART-GENERAL.001", "RR-ART-999"),
    row("通过", entries[0].file),
  ]) {
    assert.throws(() => completeModelReport(modelReport(rows), checks));
  }
  assert.throws(() =>
    completeModelReport(modelReport(row().replace("通过", "approved")), checks),
  );
  assert.throws(() =>
    completeModelReport(modelReport(`\`\`\`md\n${row()}\n\`\`\``), checks),
  );
  assert.throws(() =>
    completeModelReport(modelReport(row("不适用", "无")), checks),
  );
  assert.throws(() => completeModelReport(modelReport(row("不适用")), checks));
  assert.throws(() =>
    completeModelReport(
      modelReport(row()) + "\n\n## 分类逐项审查\n\n" + row("未通过"),
      checks,
    ),
  );
  assert.throws(() =>
    completeModelReport(modelReport(row()).split("## 文章核心")[0], checks),
  );
  assert.throws(() =>
    completeModelReport(
      modelReport(row()) + "\n\n## **分类逐项审查**\n\n" + row("未通过"),
      checks,
    ),
  );
  assert.throws(() =>
    completeModelReport(
      modelReport(row()) + "\n\n## `分类逐项审查`\n\n" + row("未通过"),
      checks,
    ),
  );
  assert.throws(() =>
    completeModelReport(
      modelReport(row("通过", entries.map((e) => e.file + ".bak").join("；"))),
      checks,
    ),
  );
  assert.throws(() =>
    completeModelReport(
      modelReport(
        row("通过", entries.map((e) => "extra/" + e.file).join("；")),
      ),
      checks,
    ),
  );
  const legal = createRuleChecks(catalog, entries);
  legal[2].result = legal[3].result = "通过";
  assert.equal(
    readReviewStatus(
      completeModelReport(
        modelReport(
          row("通过", entries.map((e) => `\`${e.file}:12\``).join("；")),
        ),
        legal,
      ).report,
    ),
    "accept",
  );
});

test("pending or failed rule results cannot claim acceptance and a genuine rejection is preserved", () => {
  const checks = createRuleChecks(catalog, entries);
  checks[2].result = "通过";
  checks[3].result = "通过";
  assert.equal(
    readReviewStatus(
      completeModelReport(modelReport(row("待核验")), checks).report,
    ),
    "incomplete",
  );
  assert.equal(
    readReviewStatus(
      completeModelReport(modelReport(row("未通过")), checks).report,
    ),
    "reject",
  );
  assert.equal(
    readReviewStatus(
      completeModelReport(modelReport(row(), "reject"), checks).report,
    ),
    "reject",
  );
  const exampleBeforeStatus =
    "```text\nReview-Status: accept\n```\n\n" + modelReport(row("未通过"));
  assert.equal(
    readReviewStatus(completeModelReport(exampleBeforeStatus, checks).report),
    "reject",
  );
});

test("semantic groups expose numeric checks with separate strength and reject unnumbered requirements", async () => {
  const root = await mkdtemp(join(tmpdir(), "rule-leaves-"));
  try {
    await mkdir(join(root, "review-rules"));
    const path = join(root, "review-rules/general.md");
    const source =
      "# General\n<!-- review-rule: RR-SEC-GENERAL -->\n## 严格禁止\n- <!-- check: 001 --> Never invent evidence.\n## 建议\n- <!-- check: 002 --> Explain the scope.\n";
    await writeFile(path, source);
    const rules = await loadRuleCatalog(root);
    assert.deepEqual(
      rules.map((r) => r.code),
      ["RR-SEC-GENERAL.001", "RR-SEC-GENERAL.002"],
    );
    assert.deepEqual(
      rules.map((r) => (r as RuleDefinition & { strength: string }).strength),
      ["严格禁止", "建议"],
    );
    assert.equal(
      summarizeRuleChecks(createRuleChecks(rules, entries)).total,
      2,
    );
    await writeFile(path, source.replace("check: 002", "check: 001"));
    await assert.rejects(loadRuleCatalog(root), /Duplicate/);
    await writeFile(path, source + "- Unnumbered requirement.\n");
    await assert.rejects(loadRuleCatalog(root), /Unnumbered/);
    await writeFile(path, source.replace("check: 002", "check: clear"));
    await assert.rejects(loadRuleCatalog(root), /check/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("leaf coverage cannot be replaced by a group row or a failed recommendation", () => {
  const checks = createRuleChecks(
    [
      rule("RR-SEC-GENERAL.001", "review-rules/02-section/general.md"),
      {
        ...rule("RR-SEC-GENERAL.002", "review-rules/02-section/general.md"),
        strength: "建议",
      },
    ],
    entries,
  );
  const rows = checks
    .map(
      (c) =>
        `| ${c.code} | check | 通过 | ${entries.map((e) => e.file).join("；")} | 核对条件。 |`,
    )
    .join("\n");
  assert.equal(
    readReviewStatus(completeModelReport(modelReport(rows), checks).report),
    "accept",
  );
  assert.throws(
    () =>
      completeModelReport(
        modelReport(rows.replace("RR-SEC-GENERAL.001", "RR-SEC-GENERAL")),
        checks,
      ),
    /Unknown/,
  );
  assert.throws(
    () =>
      completeModelReport(
        modelReport(
          rows.replace(".002 | check | 通过", ".002 | check | 未通过"),
        ),
        checks,
      ),
    /Recommendation/,
  );
});

test("experiment leaves keep section applicability for ordinary practice evaluation", async () => {
  const rules = await loadRuleCatalog(process.cwd());
  const file = "content/blog/practice/zh.mdx";
  const facts = inspectReviewFile(
    file,
    "---\ntype: practice\n---\n评测结果：before/after 为 10 ms / 8 ms。没有消融。",
    1,
  );
  const checks = createRuleChecks(
    rules.filter((r) => r.group === "RR-SEC-EXPERIMENTS"),
    [{ file, role: "article", facts }],
  );
  assert.ok(
    checks.some(
      (c) => c.section.startsWith("正文与工程细节") && c.result === "未审查",
    ),
  );
  assert.ok(
    checks
      .filter((c) => c.section.startsWith("证据顺序"))
      .every((c) => c.result === "不适用"),
  );
  const materials = createRuleChecks(
    rules.filter((r) => r.group === "RR-SEC-EXPERIMENT-MATERIALS"),
    [{ file, role: "article", facts }],
  );
  assert.ok(materials.every((c) => c.result === "未审查"));
  const ablation = createRuleChecks(
    rules.filter((r) => r.group === "RR-SEC-EXPERIMENT-ABLATION"),
    [{ file, role: "article", facts }],
  );
  assert.ok(ablation.every((c) => c.result === "不适用"));
});

test("bounded batches preserve all leaf checks and merge only validated complete reports", () => {
  const checks = createRuleChecks(
    Array.from({ length: 45 }, (_, i) =>
      rule(
        `RR-SEC-GENERAL.${String(i + 1).padStart(3, "0")}`,
        "review-rules/02-section/general.md",
      ),
    ),
    entries,
  );
  const batches = modelRuleBatches(checks);
  assert.deepEqual(
    batches.map((b) => b.length),
    [20, 20, 5],
  );
  assert.deepEqual(
    batches.flat().map((c) => c.code),
    checks.map((c) => c.code),
  );
  const completed = batches.map((batch, i) =>
    completeModelReport(
      modelReport(
        batch
          .map(
            (c) =>
              `| ${c.code} | check | ${i === 1 ? "未通过" : "通过"} | ${entries.map((e) => e.file).join("；")} | 核对正文条件。 |`,
          )
          .join("\n"),
      ),
      batch,
    ),
  );
  const merged = mergeModelReports(completed, checks);
  assert.equal(merged.checks.length, 45);
  assert.equal(summarizeRuleChecks(merged.checks).reviewed, 45);
  assert.equal(readReviewStatus(merged.report), "reject");
  assert.equal((merged.report.match(/^## 文章核心$/gm) ?? []).length, 1);
  assert.throws(() => mergeModelReports(completed.slice(1), checks), /Missing/);
  assert.throws(
    () => mergeModelReports([...completed, completed[0]], checks),
    /Duplicate/,
  );
});

test("only explicitly conditional leaves may exclude a supplied article, with full scope retained", async () => {
  const root = await mkdtemp(join(tmpdir(), "conditional-leaves-"));
  try {
    await mkdir(join(root, "review-rules"));
    await writeFile(
      join(root, "review-rules/general.md"),
      "# General\n<!-- review-rule: RR-ART-GENERAL -->\n## 严格禁止\n- <!-- check: 001; conditional --> Only on publication identity change.\n",
    );
    const checks = createRuleChecks(await loadRuleCatalog(root), entries);
    assert.equal(
      readReviewStatus(
        completeModelReport(modelReport(row("不适用")), checks).report,
      ),
      "accept",
    );
    assert.throws(
      () => completeModelReport(modelReport(row("不适用", "无")), checks),
      /scope/,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("specialistRuleBatches partitions eligible checks into five orthogonal dimensions", () => {
  const specs = [
    ...Array.from({ length: 22 }, (_, i) =>
      rule(
        `RR-ART-GENERAL.${String(i + 1).padStart(3, "0")}`,
        "review-rules/01-article/general.md",
      ),
    ),
    rule("RR-OTH-EVIDENCE.001", "review-rules/06-other/evidence.md"),
    rule("RR-OTH-TERMINOLOGY.001", "review-rules/06-other/terminology.md"),
    rule("RR-FIG-GENERAL.001", "review-rules/05-presentation/figures/image.md"),
    rule("RR-OTH-OCCAM.001", "review-rules/06-other/occams-razor.md"),
  ];
  const entriesWithFigure = [
    {
      file: "content/blog/post/article-zh.mdx",
      role: "article context",
      facts: inspectReviewFile(
        "content/blog/post/article-zh.mdx",
        "![图](/a.svg)",
        1,
      ),
    },
  ];
  const checks = createRuleChecks(specs, entriesWithFigure);
  const batches = specialistRuleBatches(checks, 20);
  assert.deepEqual(
    batches.map((b) => [b.id, b.part, b.totalParts, b.checks.length]),
    [
      ["structure", 1, 2, 20],
      ["structure", 2, 2, 2],
      ["evidence", 1, 1, 1],
      ["expression", 1, 1, 1],
      ["presentation", 1, 1, 1],
      ["occam", 1, 1, 1],
    ],
  );
  const allCodes = batches.flatMap((b) => b.checks.map((c) => c.code));
  assert.equal(new Set(allCodes).size, checks.length);
  assert.equal(allCodes.length, checks.length);
});

test("catalog ignores fenced examples and retains multiline requirements", async () => {
  const root = await mkdtemp(join(tmpdir(), "rule-markdown-"));
  try {
    await mkdir(join(root, "review-rules"));
    await writeFile(
      join(root, "review-rules/general.md"),
      "# General\n<!-- review-rule: RR-SEC-GENERAL -->\n## 严格禁止\n- <!-- check: 001 --> Preserve the claim\n  and its scope.\n\n```md\n<!-- review-rule: RR-SEC-FAKE -->\n- <!-- check: 002 --> Fenced example only.\n```\n",
    );
    const rules = await loadRuleCatalog(root);
    assert.equal(rules.length, 1);
    assert.match(rules[0].text, /and its scope/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
