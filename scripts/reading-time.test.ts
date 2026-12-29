import { test } from "node:test";
import assert from "node:assert/strict";
import {
  estimateReadingTime,
  formatArticleType,
  formatReadingTime,
} from "../src/lib/reading-time";

test("estimateReadingTime counts CJK, Latin, and non-Mermaid code while stripping frontmatter and Mermaid", () => {
  const sample = `---
title: "Test"
date: "2026-12-20"
---

import { TLDR } from "@/components/blog/tldr";

{/* ignored comment */}

${"中".repeat(700)}

\`\`\`mermaid title="ignored"
flowchart LR
  A[Very long node text that should not count] --> B[End]
\`\`\`

\`\`\`ts
const alpha = 1;
const beta = 2;
\`\`\`
`;
  const result = estimateReadingTime(sample);
  assert.equal(result.cjkChars, 700);
  assert.equal(result.minutes, 2);

  const enSample = `${"word ".repeat(440)}`;
  assert.equal(estimateReadingTime(enSample).minutes, 2);
  assert.equal(estimateReadingTime("Short").minutes, 1);
});

test("formatReadingTime and formatArticleType localize cleanly", () => {
  assert.equal(formatReadingTime(8, "zh"), "预计阅读 8 分钟");
  assert.equal(formatReadingTime(8, "en"), "8 min read");
  assert.equal(formatArticleType("argument", "zh"), "观点论证");
  assert.equal(formatArticleType("practice", "en"), "Practice");
});
