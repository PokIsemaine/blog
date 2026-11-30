import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  extractArticleImages,
  validateArticleImages,
} from "./article-image-policy";
import { validateContent } from "./validate-content";

test("article images are extracted from Markdown and HTML but not code examples", () => {
  const source = `![架构图](/blog-assets/example/architecture.png)

<img src="/blog-assets/example/result.png" alt="结果图" />

\`![inline example](/fixtures/inline.png)\`

\`\`\`mdx
![fenced example](/fixtures/fenced.png)
\`\`\``;

  assert.deepEqual(extractArticleImages(source), [
    {
      src: "/blog-assets/example/architecture.png",
      alt: "架构图",
      form: "markdown",
    },
    {
      src: "/blog-assets/example/result.png",
      alt: "结果图",
      form: "html",
    },
  ]);
});

test("article images must be non-empty files under public", async (t) => {
  const publicRoot = await mkdtemp(join(tmpdir(), "article-images-"));
  t.after(() => rm(publicRoot, { recursive: true, force: true }));
  await mkdir(join(publicRoot, "blog-assets/example"), { recursive: true });
  await writeFile(join(publicRoot, "blog-assets/example/figure.png"), "png");

  assert.equal(
    (
      await validateArticleImages(
        "![图](/blog-assets/example/figure.png?raw=1#top)",
        "example/zh.mdx",
        publicRoot,
      )
    ).length,
    1,
  );
  await assert.rejects(
    validateArticleImages(
      "![图](https://example.com/figure.png)",
      "example/zh.mdx",
      publicRoot,
    ),
    /not a repository asset/,
  );
  await assert.rejects(
    validateArticleImages(
      "![图](../../public/figure.png)",
      "example/zh.mdx",
      publicRoot,
    ),
    /must be root-relative/,
  );
  await assert.rejects(
    validateArticleImages(
      "![图](/blog-assets/example/missing.png)",
      "example/zh.mdx",
      publicRoot,
    ),
    /was not found/,
  );
});

test("content validation rejects article images outside the repository", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "article-content-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const articleDir = join(root, "example");
  await mkdir(articleDir, { recursive: true });
  await writeFile(
    join(articleDir, "zh.mdx"),
    `---
title: "图片校验"
description: "验证正文图片来自仓库。"
type: argument
slug: example
lang: zh
status: draft
date: "2026-12-01"
---

![架构图](https://example.com/architecture.png)
`,
  );

  await assert.rejects(validateContent(root), /not a repository asset/);
});
