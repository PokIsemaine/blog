import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRssXml, escapeXml } from "../src/lib/feed";

test("buildRssXml escapes XML, sorts newest first, includes basePath, and excludes drafts", () => {
  assert.equal(
    escapeXml(`a & b <c> "d" 'e'`),
    "a &amp; b &lt;c&gt; &quot;d&quot; &apos;e&apos;",
  );

  const xml = buildRssXml({
    lang: "zh",
    siteOrigin: "https://example.github.io",
    basePath: "/blog",
    articles: [
      {
        slug: "older",
        lang: "zh",
        title: "旧文章 & 测试",
        description: "包含 <标签>。",
        date: "2026-01-02",
        status: "published",
        tags: ["Systems"],
      },
      {
        slug: "newer",
        lang: "zh",
        title: "新文章",
        description: "最新说明",
        date: "2026-12-20",
        status: "published",
        tags: ["GPU", "Kubernetes"],
      },
      {
        slug: "secret-draft",
        lang: "zh",
        title: "草稿不应出现",
        description: "draft",
        date: "2026-12-29",
        status: "draft",
        tags: [],
      },
      {
        slug: "english-only",
        lang: "en",
        title: "English",
        description: "en",
        date: "2026-12-25",
        status: "published",
        tags: [],
      },
    ],
  });

  assert.match(
    xml,
    /<rss version="2.0" xmlns:atom="http:\/\/www\.w3\.org\/2005\/Atom">/,
  );
  assert.match(
    xml,
    /<atom:link href="https:\/\/example\.github\.io\/blog\/zh\/rss\.xml" rel="self" type="application\/rss\+xml" \/>/,
  );
  assert.match(xml, /https:\/\/example\.github\.io\/blog\/zh\/blog\/newer\//);
  assert.match(xml, /旧文章 &amp; 测试/);
  assert.match(xml, /包含 &lt;标签&gt;。/);
  assert.doesNotMatch(xml, /secret-draft/);
  assert.doesNotMatch(xml, /english-only/);
  assert.ok(xml.indexOf("/newer/") < xml.indexOf("/older/"));
});
