import { test } from "node:test";
import assert from "node:assert/strict";
import { articleMetadata, siteMetadata } from "../src/lib/seo";
import { absolute } from "../src/lib/site";

test("siteMetadata and articleMetadata emit OpenGraph, Twitter, and RSS alternates", () => {
  const site = siteMetadata("zh");
  assert.equal(site.openGraph?.locale, "zh_CN");
  assert.equal(
    (site.alternates?.types as Record<string, string>)["application/rss+xml"],
    absolute("/zh/rss.xml"),
  );
  assert.equal(
    (site.twitter as { card?: string } | undefined)?.card,
    "summary",
  );

  const meta = articleMetadata(
    {
      slug: "demo",
      title: "Demo Title",
      description: "Demo desc",
      date: "2026-12-20",
      status: "published",
      tags: ["GPU"],
    },
    "zh",
    { zh: "https://example.github.io/zh/blog/demo/" },
  );
  assert.equal(
    (meta.openGraph as { type?: string } | undefined)?.type,
    "article",
  );
  assert.equal(meta.openGraph?.title, "Demo Title");
  assert.equal(meta.robots, undefined);

  const draftMeta = articleMetadata(
    {
      slug: "draft",
      title: "Draft",
      description: "Draft desc",
      date: "2026-12-20",
      status: "draft",
      tags: [],
    },
    "en",
    {},
  );
  assert.deepEqual(draftMeta.robots, { index: false, follow: false });
});
