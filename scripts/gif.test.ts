import { test } from "node:test";
import assert from "node:assert/strict";
import { gifBudgetError, inspectGif, readGif } from "./gif";

test("the two-frame GIF fixture stays animated and within budget", async () => {
  const asset = await readGif("public/fixtures/gif-loop.gif");
  assert.deepEqual(asset.info, { width: 640, height: 360, frames: 2 });
  assert.equal(
    gifBudgetError("public/fixtures/gif-loop.gif", asset),
    undefined,
  );
});

test("GIF inspection rejects non-GIF and truncated files", () => {
  assert.throws(
    () => inspectGif(Buffer.from("this is not a gif file")),
    /signature/,
  );
  const fixture = Buffer.from(
    "47494638396101000100800000000000ffffff2c00000000010001000002024401003b",
    "hex",
  );
  assert.deepEqual(inspectGif(fixture), { width: 1, height: 1, frames: 1 });
  assert.throws(() => inspectGif(fixture.subarray(0, 20)), /truncated/);
});

test("GIF budget reports each violated limit", () => {
  assert.match(
    gifBudgetError("static.gif", {
      bytes: 10,
      info: { width: 100, height: 100, frames: 1 },
    }) ?? "",
    /animated/,
  );
  assert.match(
    gifBudgetError("wide.gif", {
      bytes: 10,
      info: { width: 961, height: 100, frames: 2 },
    }) ?? "",
    /width/,
  );
  assert.match(
    gifBudgetError("large.gif", {
      bytes: 2 * 1024 * 1024 + 1,
      info: { width: 100, height: 100, frames: 2 },
    }) ?? "",
    /bytes/,
  );
});
