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

test("validateContent accepts canonical article-en.mdx and discussion.md with no warnings", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "working-files-canonical-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, "working-files");
  await mkdir(dir);
  await writeFile(join(dir, "article-en.mdx"), article);
  await writeFile(join(dir, "discussion.md"), "# Discussion and outline\n");

  const warnings: string[] = [];
  assert.equal(
    await validateContent(root, (message) => warnings.push(message)),
    1,
  );
  assert.deepEqual(warnings, []);
});

test("validateContent accepts legacy en.mdx and retired flow.md with deprecation warnings", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "working-files-legacy-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, "working-files");
  await mkdir(dir);
  await writeFile(join(dir, "en.mdx"), article);
  await writeFile(join(dir, "discussion.md"), "# Messy discussion\n");
  await writeFile(join(dir, "flow.md"), "# Legacy flow\n");

  const warnings: string[] = [];
  assert.equal(
    await validateContent(root, (message) => warnings.push(message)),
    1,
  );
  assert.ok(warnings.some((w) => /flow\.md is retired/.test(w)));
  assert.ok(warnings.some((w) => /rename to article-en\.mdx/.test(w)));
});

test("validateContent rejects duplicate canonical and legacy language files", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "duplicate-lang-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, "working-files");
  await mkdir(dir);
  await writeFile(join(dir, "en.mdx"), article);
  await writeFile(join(dir, "article-en.mdx"), article);

  await assert.rejects(
    () => validateContent(root, () => {}),
    /duplicate language file for en/,
  );
});

test("validateContent still rejects unknown files in an article directory", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "unexpected-file-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, "working-files");
  await mkdir(dir);
  await writeFile(join(dir, "article-en.mdx"), article);
  await writeFile(join(dir, "notes.txt"), "Unexpected\n");

  await assert.rejects(
    () => validateContent(root, () => {}),
    /Unexpected file: notes\.txt/,
  );
});

test("drafts are allowed until the same language is published", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "drafts-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, "working-files");
  await mkdir(join(dir, "drafts"), { recursive: true });
  await writeFile(join(dir, "drafts", "article-en.v1.mdx"), "draft\n");
  await writeFile(join(dir, "article-en.mdx"), article);
  assert.equal(await validateContent(root, () => {}), 1);

  await writeFile(
    join(dir, "article-en.mdx"),
    article.replace("status: draft", "status: published"),
  );
  await assert.rejects(
    () => validateContent(root, () => {}),
    /remove drafts\/article-en\.v1\.mdx/,
  );
});
