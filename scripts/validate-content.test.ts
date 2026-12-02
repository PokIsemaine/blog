import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateContent } from "./validate-content";

test("validateContent ignores article data snapshots", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "article-data-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, "data-test");
  await mkdir(join(dir, "data"), { recursive: true });
  await writeFile(
    join(dir, "en.mdx"),
    `---
title: Data Test
description: Test article data directories.
type: argument
slug: data-test
lang: en
status: draft
date: 2026-11-28
---

Body.
`,
  );
  await writeFile(join(dir, "data", "summary.json"), "{}\n");

  assert.equal(await validateContent(root), 1);
});
