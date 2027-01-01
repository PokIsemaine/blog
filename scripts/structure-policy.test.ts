import { test } from "node:test";
import assert from "node:assert/strict";
import { inspectStructure } from "./structure-policy";

test("flags h1 and skipped levels outside frontmatter, comments and fences", () => {
  const ok = "---\ntitle: T\n---\n{/* # no */}\n## A\n### B\n```sh\n# c\n```\n";
  assert.deepEqual(inspectStructure(ok).headings, []);
  assert.deepEqual(
    inspectStructure("# T\n\n## A\n\n#### B\n").headings.map((h) => [
      h.code,
      h.line,
    ]),
    [
      ["RR-SEC-HEADINGS.001", 1],
      ["RR-SEC-HEADINGS.002", 5],
    ],
  );
});

test("warns on single-item lists and long notes", () => {
  const { warnings } = inspectStructure(
    "- only\n\n<Note>\n\n一。二。三。四。\n\n</Note>\n",
  );
  assert.equal(warnings.length, 2);
});
