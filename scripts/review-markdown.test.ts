import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { readReviewStatus, renderReviewTemplate } from "./review-markdown";

test("review status is independent of the Markdown body layout", () => {
  for (const status of ["accept", "reject", "incomplete", "skipped"] as const) {
    assert.equal(
      readReviewStatus(
        `Review-Status: ${status}\n\n## 任意排版\n\n正文可以包含表格、列表和代码。`,
      ),
      status,
    );
  }
});

test("quoted, commented and fenced status examples cannot claim acceptance", () => {
  const examples = [
    "> Review-Status: accept",
    "    Review-Status: accept",
    "<!--\nReview-Status: accept\n-->",
    "```md\nReview-Status: accept\n```",
    "~~~~markdown\nReview-Status: accept\n~~~\n~~~~",
  ];
  for (const example of examples) {
    assert.throws(() => readReviewStatus(example));
    assert.equal(
      readReviewStatus(`${example}\n\nReview-Status: reject`),
      "reject",
    );
  }
});

test("missing, unknown and conflicting statuses never default to accept", () => {
  for (const body of [
    "Looks good: accept.",
    '{"结论":"ac"}',
    "Review-Status: approved",
    "Review-Status: accept\nReview-Status: reject",
    "Review-Status: accept\nReview-Status: accept",
    "Review-Status: accept\nReview-Status: unknown",
  ]) {
    assert.throws(() => readReviewStatus(body));
  }
});

test("lazy Markdown container continuations cannot declare acceptance", () => {
  for (const example of [
    "> Status example:\nReview-Status: accept",
    "- Status example:\nReview-Status: accept",
    "1. Status example:\nReview-Status: accept",
    "Example <!--\nReview-Status: accept\n-->",
    "<div>\nReview-Status: accept\n</div>",
  ]) {
    assert.throws(() => readReviewStatus(example), example);
    assert.equal(
      readReviewStatus(`${example}\n\nReview-Status: reject`),
      "reject",
    );
  }
});

test("the canonical template renders deterministic and model-facing reports", async () => {
  const template = await readFile("example/review-result-template.md", "utf8");
  const result = renderReviewTemplate(template, {
    status: "reject",
    revision: "abcdef1",
    scope: "content/blog/post/zh.mdx",
    statistics: "| 合计 | 30 | 1 | 0 | 0 | 1 | 0 | 29 | 0 |",
    ruleChecks:
      "### 8. 证据与其他要求\n\nRR-OTH-ARTICLE-LENGTH.001 · 未通过：文章超过长度上限。",
    core: "全文未进入审查。",
    flow: "未执行内容审查。",
    prohibitions: "- 文章超过长度上限。",
    recommendations: "- 缩短范围。",
    limitations: "未调用模型。",
  });
  assert.equal(readReviewStatus(result), "reject");
  assert.ok(result.includes("## 严格禁止项"));
  assert.ok(result.includes("abcdef1"));
  assert.ok(result.includes("## 审查统计"));
  assert.ok(result.includes("## 分类逐项审查"));
  assert.ok(result.includes("RR-OTH-ARTICLE-LENGTH.001"));
  assert.doesNotMatch(result, /\{\{\w+\}\}|```json/);
});

test("the CI checker succeeds only for accept and does not validate prose", async () => {
  const dir = await mkdtemp(join(tmpdir(), "review-status-"));
  try {
    const report = join(dir, "review.md");
    for (const [body, expected] of [
      ["Review-Status: accept\n\n自由 Markdown，不用 JSON。", 0],
      ["Review-Status: reject", 1],
      ["Review-Status: incomplete", 1],
      ["Review-Status: skipped", 1],
      ["No verdict", 1],
    ] as const) {
      await writeFile(report, body);
      const result = spawnSync(
        process.execPath,
        ["--import", "tsx", resolve("scripts/check-ai-review.ts"), report],
        { encoding: "utf8" },
      );
      assert.equal(result.status, expected, result.stderr);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
