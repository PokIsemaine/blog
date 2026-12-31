import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  loadSeriesCatalog,
  parseSeriesCatalog,
  resolveArticleSeries,
  type SeriesArticleLike,
} from "../src/lib/series";
import { SeriesNav, SeriesPager } from "../src/components/blog/series-nav";
import { validateContent } from "./validate-content";
import { basePath } from "../src/lib/site";

const catalogYaml = `series:
  - id: gpu-platform
    title:
      zh: 模型算力平台
      en: GPU Platform
    description:
      zh: 从单卡共享到规模化运营。
    items:
      - slug: gpu-sharing
        order: 1
        title:
          zh: 一张 GPU 怎么分
          en: Sharing one GPU
      - slug: gpu-scheduler
        order: 2
        title:
          zh: GPU 集群调度器
          en: GPU Cluster Scheduler
      - slug: training-recovery
        order: 3
        title:
          zh: 训练重启与恢复
          en: Training Recovery
`;

test("parseSeriesCatalog rejects duplicate series IDs, slugs, and orders", () => {
  const parsed = parseSeriesCatalog(catalogYaml);
  assert.equal(parsed.series.length, 1);
  assert.equal(parsed.series[0].items.length, 3);

  assert.throws(
    () =>
      parseSeriesCatalog(`series:
  - id: dup
    title: { zh: A }
  - id: dup
    title: { zh: B }`),
    /duplicate series id/,
  );

  assert.throws(
    () =>
      parseSeriesCatalog(`series:
  - id: s
    title: { zh: S }
    items:
      - slug: a
        order: 1
        title: { zh: A }
      - slug: a
        order: 2
        title: { zh: B }`),
    /duplicate slug/,
  );

  assert.throws(
    () =>
      parseSeriesCatalog(`series:
  - id: s
    title: { zh: S }
    items:
      - slug: a
        order: 1
        title: { zh: A }
      - slug: b
        order: 1
        title: { zh: B }`),
    /duplicate order/,
  );
});

test("resolveArticleSeries merges visible articles and planned entries with prev/next links", () => {
  const catalog = parseSeriesCatalog(catalogYaml);
  const visible: SeriesArticleLike[] = [
    {
      slug: "gpu-sharing",
      lang: "zh",
      title: "单卡共享实践",
      status: "published",
      series: { id: "gpu-platform", order: 1 },
    },
    {
      slug: "gpu-scheduler",
      lang: "zh",
      title: "调度器架构",
      status: "draft",
      series: { id: "gpu-platform", order: 2 },
    },
    {
      slug: "gpu-sharing",
      lang: "en",
      title: "Single-GPU Sharing",
      status: "published",
      series: { id: "gpu-platform", order: 1 },
    },
  ];
  const resolved = resolveArticleSeries(visible[1], visible, catalog);
  assert.ok(resolved);
  assert.equal(resolved.title, "模型算力平台");
  assert.equal(resolved.items.length, 3);
  assert.equal(resolved.currentIndex, 1);
  assert.equal(resolved.publishedCount, 1);
  assert.equal(resolved.prev?.slug, "gpu-sharing");
  assert.equal(resolved.next, undefined);
  assert.equal(resolved.prevEntry?.slug, "gpu-sharing");
  assert.equal(resolved.nextEntry?.slug, "training-recovery");
  assert.equal(resolved.items[2].planned, true);
  assert.equal(resolved.items[2].href, undefined);

  const navHtml = renderToStaticMarkup(
    createElement(SeriesNav, { series: resolved, lang: "zh" }),
  );
  assert.match(navHtml, /id="series-nav"/);
  assert.match(navHtml, /series-nav not-prose/);
  assert.match(navHtml, /series-nav__chevron/);
  assert.match(navHtml, /已发布 1 \/ 共 3 篇/);
  assert.match(navHtml, /<details[^>]*class="series-nav__box"[^>]*>/);
  assert.doesNotMatch(navHtml, /<details[^>]*open/);
  assert.match(navHtml, /aria-current="page"/);
  assert.match(navHtml, /当前/);
  assert.ok(navHtml.includes(`href="${basePath}/zh/blog/gpu-sharing/"`));
  assert.match(navHtml, /待发布/);
  assert.match(navHtml, /草稿/);

  const pagerHtml = renderToStaticMarkup(
    createElement(SeriesPager, {
      prev: resolved.prev,
      next: resolved.next,
      prevEntry: resolved.prevEntry,
      nextEntry: resolved.nextEntry,
      seriesTitle: resolved.title,
      currentOrder: 2,
      totalCount: 3,
      lang: "zh",
    }),
  );
  assert.match(pagerHtml, /上一篇/);
  assert.ok(pagerHtml.includes(`href="${basePath}/zh/blog/gpu-sharing/"`));
  assert.match(pagerHtml, /下一篇（待发布）/);
  assert.match(pagerHtml, /训练重启与恢复/);
  assert.doesNotMatch(pagerHtml, /返回系列目录/);

  // First article where all subsequent parts are planned: teaser + back link.
  const firstResolved = resolveArticleSeries(visible[0], visible, catalog);
  assert.ok(firstResolved);
  const firstPagerHtml = renderToStaticMarkup(
    createElement(SeriesPager, {
      prev: firstResolved.prev,
      next: undefined,
      prevEntry: firstResolved.prevEntry,
      nextEntry: {
        slug: "gpu-scheduler",
        order: 2,
        title: "GPU 集群调度器",
        isCurrent: false,
        planned: true,
      },
      seriesTitle: firstResolved.title,
      currentOrder: 1,
      totalCount: 3,
      lang: "zh",
    }),
  );
  assert.match(firstPagerHtml, /series-pager__teaser/);
  assert.match(firstPagerHtml, /href="#series-nav"/);
  assert.match(firstPagerHtml, /返回系列目录/);
});

test("loadSeriesCatalog returns empty catalog when missing", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "series-missing-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  assert.deepEqual(await loadSeriesCatalog(root), { series: [] });
});

function makeArticle(slug: string, order: number) {
  return `---
title: "${slug}"
description: "Desc for ${slug}."
type: argument
slug: ${slug}
lang: zh
status: draft
date: "2026-12-01"
series:
  id: gpu-platform
  order: ${order}
---

Body.
`;
}

test("validateContent checks series.yaml and rejects duplicate or mismatched series orders", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "series-validate-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, "series.yaml"), catalogYaml);
  await mkdir(join(root, "gpu-sharing"), { recursive: true });
  await mkdir(join(root, "gpu-scheduler"), { recursive: true });
  await writeFile(
    join(root, "gpu-sharing/article-zh.mdx"),
    makeArticle("gpu-sharing", 1),
  );
  await writeFile(
    join(root, "gpu-scheduler/article-zh.mdx"),
    makeArticle("gpu-scheduler", 2),
  );
  assert.equal(await validateContent(root, () => {}), 2);

  // Mismatched order vs series.yaml
  await writeFile(
    join(root, "gpu-scheduler/article-zh.mdx"),
    makeArticle("gpu-scheduler", 3),
  );
  await assert.rejects(
    () => validateContent(root, () => {}),
    /does not match series\.yaml order/,
  );

  // Duplicate order within the same series+lang (without series.yaml)
  const root2 = await mkdtemp(join(tmpdir(), "series-dup-order-"));
  t.after(() => rm(root2, { recursive: true, force: true }));
  await mkdir(join(root2, "gpu-sharing"), { recursive: true });
  await mkdir(join(root2, "gpu-scheduler"), { recursive: true });
  await writeFile(
    join(root2, "gpu-sharing/article-zh.mdx"),
    makeArticle("gpu-sharing", 1),
  );
  await writeFile(
    join(root2, "gpu-scheduler/article-zh.mdx"),
    makeArticle("gpu-scheduler", 1),
  );
  await assert.rejects(
    () => validateContent(root2, () => {}),
    /duplicate series order 1/,
  );
});
