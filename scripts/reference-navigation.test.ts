import { test } from "node:test";
import assert from "node:assert/strict";

test("history restores a repeated citation's actual occurrence", async () => {
  const { restoreCitationOccurrence } =
    await import("../src/components/blog/reference-notes");
  const hashes = ["#a", "#b", "#a", "#c"];
  assert.equal(
    restoreCitationOccurrence(
      { articleCitation: { pathname: "/post/", hash: "#a", index: 2 } },
      "/post/",
      "#a",
      hashes,
    ),
    2,
  );
});

test("direct fragments and stale history use the first matching citation", async () => {
  const { restoreCitationOccurrence } =
    await import("../src/components/blog/reference-notes");
  const hashes = ["#a", "#b", "#a"];
  for (const state of [
    null,
    {},
    { articleCitation: { pathname: "/other/", hash: "#a", index: 2 } },
    { articleCitation: { pathname: "/post/", hash: "#b", index: 2 } },
    { articleCitation: { pathname: "/post/", hash: "#a", index: 1 } },
    { articleCitation: { pathname: "/post/", hash: "#a", index: 12 } },
    { articleCitation: { pathname: "/post/", hash: "#a", index: -1 } },
  ]) {
    assert.equal(restoreCitationOccurrence(state, "/post/", "#a", hashes), 0);
  }
  assert.equal(
    restoreCitationOccurrence(null, "/post/", "#missing", hashes),
    -1,
  );
});
