import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Note } from "../src/components/blog/note";
import { collectCitationIds, parseCitations } from "../src/lib/citations";

test("Note renders collapsed details by default and supports defaultOpen and static mode", () => {
  const collapsed = renderToStaticMarkup(
    createElement(Note, { title: "核验基线" }, "Kubernetes v1.38.0"),
  );
  assert.match(collapsed, /<aside class="article-note">/);
  assert.match(collapsed, /<details class="article-note__details">/);
  assert.doesNotMatch(collapsed, /open=""/);
  assert.match(
    collapsed,
    /<summary class="article-note__summary">核验基线<\/summary>/,
  );
  assert.match(collapsed, /Kubernetes v1\.38\.0/);

  const opened = renderToStaticMarkup(
    createElement(Note, { title: "说明", defaultOpen: true }, "展开内容"),
  );
  assert.match(opened, /<details[^>]*open=""/);

  const staticNote = renderToStaticMarkup(
    createElement(Note, { title: "固定说明", collapsible: false }, "正文"),
  );
  assert.doesNotMatch(staticNote, /<details/);
  assert.match(staticNote, /article-note--static/);
  assert.match(staticNote, /固定说明/);
});

test("citation parser collects Cite markers nested inside Note", () => {
  const source = `---
title: Note Citations
---

<Note title="核验基线">

本文机制基于 Kubernetes v1.38.0 <Cite id="k8s-docs" /> 与 Volcano v1.16.1 <Cite id="volcano-docs" />。

</Note>

正文引用 <Cite id="k8s-docs" />。
`;
  const parsed = parseCitations(source);
  assert.equal(parsed.length, 3);
  assert.ok(parsed.every((item) => item.problems.length === 0));
  assert.deepEqual(collectCitationIds(source), ["k8s-docs", "volcano-docs"]);
});
