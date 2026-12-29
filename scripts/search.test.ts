import { test } from "node:test";
import assert from "node:assert/strict";
import { create, load, search, type AnyZBSearch } from "zbsearch";
import { createSearchAPI } from "fumadocs-core/search/server";

test("native Fumadocs search returns heading locations, segments CJK words, and avoids false positives", async () => {
  const index = createSearchAPI("advanced", {
    localeFilter: true,
    language: "multilingual",
    search: { threshold: 0 },
    indexes: [
      {
        id: "en/index",
        title: "Indexes",
        locale: "en",
        url: "/blog/en/blog/index/",
        structuredData: {
          headings: [{ id: "heap", content: "Heap lookup" }],
          contents: [
            { heading: "heap", content: "An index may require heap lookups." },
          ],
        },
      },
      {
        id: "zh/index",
        title: "数据库索引与 GPU 批调度",
        locale: "zh",
        url: "/blog/zh/blog/index/",
        structuredData: {
          headings: [{ id: "lookup", content: "查询索引" }],
          contents: [
            {
              heading: "lookup",
              content:
                "索引查询可能需要回表。多卡协同与跨节点抢占依赖硬件拓扑感知。",
            },
          ],
        },
      },
    ],
  });

  const en = await index.search("heap", { locale: "en" });
  assert.ok(en.length > 0);
  assert.ok(en.every((r) => r.url.startsWith("/blog/en/")));
  assert.ok(en.some((r) => r.url.includes("#heap")));

  const zh = await index.search("索引", { locale: "zh" });
  assert.ok(zh.length > 0);
  assert.ok(zh.every((r) => r.url.startsWith("/blog/zh/")));

  assert.equal(
    (await index.search("no-such-phrase-xyz", { locale: "en" })).length,
    0,
  );

  // Verify static-export roundtrip (load into browser-equivalent DB).
  const data = await index.staticGET();
  assert.equal(data.status, 200);
  const exported = await data.json();
  assert.equal(exported.language, "multilingual");

  const clientDb = create({ schema: { _: "string" } }) as AnyZBSearch;
  load(clientDb, exported);

  for (const query of [
    "回表",
    "跨节点抢占",
    "硬件拓扑",
    "批调度",
    "GPU批调度",
  ]) {
    const result = await search(clientDb, {
      term: query,
      threshold: 0,
      properties: ["content"],
      where: { locale: { eq: "zh" } },
    });
    assert.ok(result.count > 0, `expected static search hit for "${query}"`);
    assert.ok(
      result.hits.every((hit) =>
        String(hit.document.url).startsWith("/blog/zh/"),
      ),
    );
  }

  // With threshold: 0, unrelated Chinese phrases sharing particles must not match.
  for (const miss of ["不存在的中文词组", "完全无关的苹果香蕉"]) {
    const result = await search(clientDb, {
      term: miss,
      threshold: 0,
      properties: ["content"],
      where: { locale: { eq: "zh" } },
    });
    assert.equal(result.count, 0, `expected no false positive for "${miss}"`);
  }
});
