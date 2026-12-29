import { test } from "node:test";
import assert from "node:assert/strict";
import {
  selectVisibleArticles,
  sortArticlesByDateDesc,
} from "../src/lib/article-visibility";

const articles = [
  { slug: "older", status: "published", date: "2026-01-10" },
  { slug: "published", status: "published", date: "2026-12-20" },
  { slug: "draft", status: "draft", date: "2026-12-25" },
] as const;

test("draft previews are visible only in development and sorted newest first", () => {
  assert.deepEqual(
    selectVisibleArticles(articles, "production").map((a) => a.slug),
    ["published", "older"],
  );
  assert.deepEqual(
    selectVisibleArticles(articles, "development").map((a) => a.slug),
    ["draft", "published", "older"],
  );
  assert.deepEqual(
    selectVisibleArticles(articles, undefined).map((a) => a.slug),
    ["published", "older"],
  );
});

test("sortArticlesByDateDesc orders newest first with slug ascending tie-break", () => {
  assert.deepEqual(
    sortArticlesByDateDesc([
      { date: "2026-05-01", slug: "zeta" },
      { date: "2026-12-01", slug: "mid" },
      { date: "2026-05-01", slug: "alpha" },
    ]).map((a) => a.slug),
    ["mid", "alpha", "zeta"],
  );
});
