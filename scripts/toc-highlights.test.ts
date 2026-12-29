import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { jsx } from "react/jsx-runtime";
import {
  ArticleTOC,
  computeHighlightedSectionIds,
} from "../src/components/blog/article-toc";

test("ArticleTOC renders collapsible minimap bars and floating panel with aria labels", () => {
  const html = renderToStaticMarkup(
    jsx(ArticleTOC, {
      toc: [
        { title: "背景", url: "#background", depth: 2 },
        { title: "细节", url: "#details", depth: 3 },
      ],
      lang: "zh",
      children: jsx("div", { className: "article-body", children: "Body" }),
    }),
  );
  assert.match(html, /class="article-toc"/);
  assert.match(html, /data-expanded="false"/);
  assert.match(html, /data-pinned="false"/);
  assert.match(html, /data-highlights-active="false"/);
  assert.match(html, /aria-label="本文目录"/);
  assert.match(html, /class="article-toc__minimap"/);
  assert.equal((html.match(/class="article-toc__bar"/g) ?? []).length, 2);
  assert.match(html, /class="article-toc__panel"/);
  assert.match(html, /class="article-toc__toggle"/);
  assert.match(html, /article-toc__items/);
  assert.match(html, /href="#background"/);
  assert.match(html, /href="#details"/);
});

test("computeHighlightedSectionIds bubbles subsection hits to parent chapters and leaves empty sections out", () => {
  const toc = [
    { url: "#intro", depth: 2 },
    { url: "#detail-a", depth: 3 },
    { url: "#detail-b", depth: 3 },
    { url: "#conclusion", depth: 2 },
    { url: "#refs", depth: 2 },
  ];
  const sections = computeHighlightedSectionIds(toc, ["detail-b"]);
  assert.deepEqual([...sections].sort(), ["detail-b", "intro"]);
  assert.equal(sections.has("detail-a"), false);
  assert.equal(sections.has("conclusion"), false);
  assert.equal(sections.has("refs"), false);
});
