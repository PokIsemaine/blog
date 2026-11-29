import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ARTICLE_LENGTH_RULE,
  ARTICLE_MAX_REVIEW_CHARACTERS,
  articleCoverageIssues,
  blockingFingerprint,
  deterministicReview,
  inspectReviewFile,
  normalizeReview,
  ruleApplicability,
  reviewResponseSchema,
  ReviewContractFailure,
  type ReviewIssue,
  type ReviewResponse,
} from "./ai-review-core";

const articleFile = "content/blog/example/zh.mdx";
const rules = [
  "review-rules/title-slug-alignment.md",
  "review-rules/workload-specificity.md",
  "review-rules/summary.md",
  "review-rules/terminology.md",
  "review-rules/image.md",
  "review-rules/table.md",
  "review-rules/evidence.md",
  "review-rules/direct-writing.md",
];

function issue(overrides: Partial<ReviewIssue> = {}): ReviewIssue {
  const value: ReviewIssue = {
    severity: "advisory",
    rule: "review-rules/terminology.md",
    file: articleFile,
    line: 2,
    endLine: 2,
    action: "rewrite",
    scope: "section",
    issue: "术语含义不清。",
    fix: "在首次出现处补充定义。",
    ...overrides,
  };
  if (overrides.line !== undefined && overrides.endLine === undefined)
    value.endLine = overrides.line;
  return value;
}

function review(
  issues: ReviewIssue[],
  conclusion: ReviewResponse["结论"] = "ac",
): ReviewResponse {
  return {
    结论: conclusion,
    主结论: "文章给出一个有约束的技术判断。",
    问题: issues,
  };
}

test("deterministic facts expose the exact TLDR count and inapplicable rules", () => {
  const source = [
    "---",
    "title: Test",
    "---",
    "",
    "<TLDR>",
    "字".repeat(115),
    "</TLDR>",
    "",
    "一段纯文字说明。",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.tldr.length, 1);
  assert.equal(facts.tldr[0].units, 115);
  assert.equal(facts.tldr[0].maximum, 120);
  assert.equal(facts.hasImages, false);
  assert.equal(facts.hasTables, false);
  assert.equal(facts.hasExperimentSignals, false);
});

test("decision-only articles do not force image or ablation rules", () => {
  const source = [
    "本文没有做跨平台测试，结论是决策建议，不是性能基准。",
    "| 方案 | 成本 |",
    "| --- | --- |",
    "| A | 10 |",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.hasImages, false);
  assert.equal(facts.hasTables, true);
  assert.equal(facts.declaresNoExperiment, true);
  assert.equal(ruleApplicability("review-rules/image.md", facts), false);
  assert.equal(ruleApplicability("review-rules/table.md", facts), true);
  assert.equal(
    ruleApplicability("review-rules/problem-section.md", facts),
    true,
  );
  assert.equal(ruleApplicability("review-rules/ablation.md", facts), false);
  assert.equal(
    ruleApplicability("review-rules/experiment-description.md", facts),
    false,
  );
  assert.equal(
    ruleApplicability("review-rules/experiment-order.md", facts),
    false,
  );
  assert.equal(ruleApplicability("review-rules/notation.md", facts), true);
  assert.equal(
    ruleApplicability("review-rules/title-slug-alignment.md", facts),
    true,
  );
});

test("title, slug, and thesis alignment applies to every MDX article", () => {
  const facts = inspectReviewFile(articleFile, "一段正文。");
  assert.equal(
    ruleApplicability("review-rules/title-slug-alignment.md", facts),
    true,
  );
  assert.equal(
    ruleApplicability(
      "review-rules/title-slug-alignment.md",
      inspectReviewFile("content/blog/example/model.ts", "export const x = 1;"),
    ),
    false,
  );
});

test("workload specificity applies to every MDX article", () => {
  const facts = inspectReviewFile(articleFile, "一段正文。");
  assert.equal(
    ruleApplicability("review-rules/workload-specificity.md", facts),
    true,
  );
  assert.equal(
    ruleApplicability(
      "review-rules/workload-specificity.md",
      inspectReviewFile("content/blog/example/model.ts", "export const x = 1;"),
    ),
    false,
  );
});

test("experiment-description checks apply to experiment-backed articles", () => {
  const source = [
    "实测固定一个公开模型文件，比较 Xet 与 Git LFS 的冷下载和范围读。",
    "结果显示小范围读更慢，大范围读开始占优。这是单次观察，不是重复基准测试。",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.hasExperimentSignals, true);
  assert.equal(facts.declaresNoExperiment, false);
  assert.equal(
    ruleApplicability("review-rules/experiment-description.md", facts),
    true,
  );

  const noMeasurement = inspectReviewFile(
    articleFile,
    "本文没有实测，只给出采用建议。",
  );
  assert.equal(noMeasurement.declaresNoExperiment, true);
  assert.equal(
    ruleApplicability("review-rules/experiment-description.md", noMeasurement),
    false,
  );
});

test("data-backed experimental articles enable experiment-order checks", () => {
  const source = [
    "实验显示完整方案相对 baseline 将吞吐提升 20%。",
    "消融实验去掉了缓存层，用于隔离该组件的贡献。",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.hasExperimentSignals, true);
  assert.equal(facts.hasDataClaims, true);
  assert.equal(facts.declaresNoExperiment, false);
  assert.equal(
    ruleApplicability("review-rules/experiment-order.md", facts),
    true,
  );
});

test("partial article coverage is blocking instead of a partial review", () => {
  const overlong = articleCoverageIssues([
    {
      file: articleFile,
      sourceCharacters: ARTICLE_MAX_REVIEW_CHARACTERS + 1,
      lineCount: 500,
      included: true,
      suppliedEndLine: 400,
    },
  ]);
  assert.equal(overlong.length, 1);
  assert.equal(overlong[0].severity, "blocking");
  assert.equal(overlong[0].rule, ARTICLE_LENGTH_RULE);
  assert.match(overlong[0].issue, /超过单篇 review 上限 18000/);

  const contextLimited = articleCoverageIssues([
    {
      file: articleFile,
      sourceCharacters: 5000,
      lineCount: 100,
      included: true,
      suppliedEndLine: 50,
    },
  ]);
  assert.equal(contextLimited.length, 1);
  assert.match(contextLimited[0].issue, /只提供了文章第 1-50 行/);
  assert.equal(deterministicReview(contextLimited).conclusion, "reject");
  assert.equal(
    articleCoverageIssues([
      {
        file: articleFile,
        sourceCharacters: 5000,
        lineCount: 100,
        included: true,
        suppliedEndLine: 100,
      },
    ]).length,
    0,
  );
});

test("a false TLDR length finding and an image rule on a text-only article are filtered", () => {
  const source = [
    "---",
    "title: Test",
    "---",
    "",
    "<TLDR>",
    "字".repeat(115),
    "</TLDR>",
    "",
    "一段纯文字说明。",
    "第二段继续说明。",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  const normalized = normalizeReview(
    review(
      [
        issue({
          severity: "blocking",
          rule: "review-rules/summary.md",
          line: 5,
          endLine: 7,
          action: "remove",
          issue: "TLDR 超过 120 个语义单位，需要删减。",
          fix: "压缩到 120 字以内。",
        }),
        issue({
          severity: "blocking",
          rule: "review-rules/image.md",
          line: 9,
          issue: "正文没有图片。",
          fix: "补一张流程图。",
        }),
      ],
      "reject",
    ),
    {
      ruleIds: rules,
      files: new Map([[articleFile, facts]]),
      contentComplete: true,
    },
  );
  assert.equal(normalized.conclusion, "ac");
  assert.deepEqual(normalized.issues, []);
  assert.equal(normalized.filtered.length, 2);
});

test("model content findings are always advisory and cannot reject", () => {
  const source = Array.from({ length: 20 }, () => "说明。").join("\n");
  const facts = inspectReviewFile(articleFile, source);
  const advisory = review([issue()], "ac");
  assert.equal(reviewResponseSchema.safeParse(advisory).success, true);
  assert.equal(
    reviewResponseSchema.safeParse(review([issue()], "reject")).success,
    false,
  );
  assert.equal(
    reviewResponseSchema.safeParse(
      review([issue({ severity: "blocking" })], "ac"),
    ).success,
    false,
  );
  const normalized = normalizeReview(
    review([issue({ severity: "blocking" })], "reject"),
    {
      ruleIds: rules,
      files: new Map([[articleFile, facts]]),
      contentComplete: true,
    },
  );
  assert.equal(normalized.conclusion, "ac");
  assert.equal(normalized.issues[0].severity, "advisory");
  assert.ok(
    normalized.adjusted.some((entry) =>
      entry.includes("模型内容问题已降级为 advisory"),
    ),
  );
});

test("bounded ancillary context sanitizes whole-article assertions", () => {
  const source = "第一段。\n第二段。\n第三段。";
  const facts = inspectReviewFile(articleFile, source);
  const normalized = normalizeReview(
    review([
      issue({
        line: 2,
        endLine: 2,
        scope: "article",
        issue: "全文没有解释这个术语。",
        fix: "在全文首次出现处补充定义。",
      }),
    ]),
    {
      ruleIds: rules,
      files: new Map([[articleFile, facts]]),
      contentComplete: false,
    },
  );
  assert.equal(normalized.issues[0].scope, "section");
  assert.doesNotMatch(
    `${normalized.issues[0].issue} ${normalized.issues[0].fix}`,
    /全文/,
  );
  assert.deepEqual(normalized.adjusted, ["问题 1: 审查范围已收窄"]);
});

test("findings outside supplied lines are a hard contract failure", () => {
  const source = "第一段。\n第二段。\n第三段。";
  const facts = inspectReviewFile(articleFile, source, 2);
  assert.throws(
    () =>
      normalizeReview(review([issue({ line: 3, endLine: 3 })]), {
        ruleIds: rules,
        files: new Map([[articleFile, facts]]),
        contentComplete: false,
      }),
    (error) =>
      error instanceof ReviewContractFailure &&
      error.problems.some((problem) => problem.includes("行号")),
  );
});

test("conflicting add/remove instructions are merged with an explicit decision", () => {
  const source = Array.from({ length: 20 }, () => "说明。").join("\n");
  const facts = inspectReviewFile(articleFile, source);
  const normalized = normalizeReview(
    review(
      [
        issue({
          severity: "blocking",
          rule: "review-rules/summary.md",
          line: 10,
          action: "add",
          issue: "TLDR 缺少证据边界。",
          fix: "补一句结果适用范围。",
        }),
        issue({
          severity: "advisory",
          rule: "review-rules/direct-writing.md",
          line: 10,
          action: "remove",
          issue: "TLDR 的限定语重复。",
          fix: "删除重复限定。",
        }),
      ],
      "reject",
    ),
    {
      ruleIds: rules,
      files: new Map([[articleFile, facts]]),
      contentComplete: true,
    },
  );
  assert.equal(normalized.issues.length, 1);
  assert.equal(normalized.issues[0].action, "add");
  assert.equal(normalized.merges.length, 1);
  assert.equal(normalized.merges[0].dropped.length, 1);
});

test("a 22-item review is stable across repeated normalization", () => {
  const source = Array.from({ length: 80 }, () => "说明。").join("\n");
  const facts = inspectReviewFile(articleFile, source);
  const findings: ReviewIssue[] = [];
  for (let index = 0; index < 11; index++) {
    const line = 10 + index * 3;
    findings.push(
      issue({
        severity: index % 4 === 0 ? "blocking" : "advisory",
        rule: "review-rules/summary.md",
        line,
        action: "add",
        issue: `补充问题 ${index}。`,
        fix: `补充修改 ${index}。`,
      }),
      issue({
        rule:
          index % 2 === 0
            ? "review-rules/direct-writing.md"
            : "review-rules/terminology.md",
        line,
        action: "remove",
        issue: `删减问题 ${index}。`,
        fix: `删减修改 ${index}。`,
      }),
    );
  }
  assert.equal(findings.length, 22);
  const context = {
    ruleIds: rules,
    files: new Map([[articleFile, facts]]),
    contentComplete: true,
  };
  const baseline = blockingFingerprint(
    normalizeReview(review(findings, "reject"), context).issues,
  );
  for (let run = 0; run < 4; run++) {
    const normalized = normalizeReview(review(findings, "reject"), context);
    assert.deepEqual(blockingFingerprint(normalized.issues), baseline);
    assert.equal(normalized.merges.length, 11);
    assert.equal(normalized.issues.length, 11);
  }
});

test("five sampled reviews never turn model wording into blocking", () => {
  const source = Array.from({ length: 20 }, () => "说明。").join("\n");
  const facts = inspectReviewFile(articleFile, source);
  const context = {
    ruleIds: rules,
    files: new Map([[articleFile, facts]]),
    contentComplete: true,
  };
  const fingerprints = Array.from({ length: 5 }, (_, sample) => {
    const normalized = normalizeReview(
      review(
        [
          issue({
            severity: "blocking",
            rule: "review-rules/evidence.md",
            line: 10,
            action: "rewrite",
            issue: `第 ${sample} 次措辞：这一主张没有证据。`,
            fix: `第 ${sample} 次措辞：补充来源或收窄结论。`,
          }),
          ...(sample % 2
            ? [
                issue({
                  rule: "review-rules/image.md",
                  line: 12,
                  issue: "建议补图。",
                  fix: "补一张图。",
                }),
              ]
            : []),
        ],
        "reject",
      ),
      context,
    );
    return blockingFingerprint(normalized.issues);
  });
  for (const fingerprint of fingerprints)
    assert.deepEqual(fingerprint, fingerprints[0]);
  assert.deepEqual(fingerprints[0], []);
});
