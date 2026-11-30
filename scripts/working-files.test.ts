import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateContent } from "./validate-content";

const article = `---
title: Working Files
description: Validate article working files.
type: argument
slug: working-files
lang: en
status: draft
date: 2026-12-01
---

Article body.
`;

test("validateContent ignores discussion and flow working files", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "working-files-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, "working-files");
  await mkdir(dir);
  await writeFile(join(dir, "en.mdx"), article);
  await writeFile(join(dir, "discussion.md"), "# Messy discussion\n");
  await writeFile(join(dir, "flow.md"), "# Confirmed flow\n");

  assert.equal(await validateContent(root), 1);
});

test("validateContent still rejects unknown files in an article directory", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "unexpected-file-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, "working-files");
  await mkdir(dir);
  await writeFile(join(dir, "en.mdx"), article);
  await writeFile(join(dir, "notes.txt"), "Unexpected\n");

  await assert.rejects(
    () => validateContent(root),
    /Unexpected file: notes\.txt/,
  );
});
