import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkSingleUrl,
  classifyHttpStatus,
  formatLinkReport,
} from "./check-external-links";

test("classifyHttpStatus separates ok, broken, and transient/anti-bot warnings", () => {
  assert.equal(classifyHttpStatus(200), "ok");
  assert.equal(classifyHttpStatus(302), "ok");
  assert.equal(classifyHttpStatus(404), "broken");
  assert.equal(classifyHttpStatus(410), "broken");
  assert.equal(classifyHttpStatus(403), "warn");
  assert.equal(classifyHttpStatus(429), "warn");
  assert.equal(classifyHttpStatus(503), "warn");
});

test("checkSingleUrl falls back from HEAD 405 to GET and reports network errors cleanly", async () => {
  const calls: string[] = [];
  const res = await checkSingleUrl(
    "https://example.org/doc",
    ["demo/references.bib"],
    async (_url, init) => {
      calls.push(String(init?.method));
      if (init?.method === "HEAD") return new Response(null, { status: 405 });
      return new Response("ok", { status: 200 });
    },
  );
  assert.deepEqual(calls, ["HEAD", "GET"]);
  assert.equal(res.status, "ok");

  const fail = await checkSingleUrl(
    "https://example.org/missing",
    ["demo/references.bib"],
    async () => new Response(null, { status: 404 }),
  );
  assert.equal(fail.status, "broken");

  const report = formatLinkReport([res, fail]);
  assert.match(report, /Total checked: 2/);
  assert.match(report, /Broken \(404\/410\/network\): 1/);
  assert.match(report, /https:\/\/example\.org\/missing/);
});
