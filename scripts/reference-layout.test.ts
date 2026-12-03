import { test } from "node:test";
import assert from "node:assert/strict";

test("margin sources align to their anchors and follow citation order", async () => {
  const { arrangeReferenceNotes } = await import("../src/lib/reference-layout");
  assert.deepEqual(
    arrangeReferenceNotes([
      { id: "later", anchor: 800, height: 100 },
      { id: "earlier", anchor: 120, height: 100 },
    ]),
    [
      { id: "earlier", top: 120 },
      { id: "later", top: 800 },
    ],
  );
});

test("dense source notes move down with a readable gap and never overlap", async () => {
  const { arrangeReferenceNotes } = await import("../src/lib/reference-layout");
  assert.deepEqual(
    arrangeReferenceNotes([
      { id: "a", anchor: 40, height: 180 },
      { id: "b", anchor: 50, height: 80 },
      { id: "c", anchor: 60, height: 100 },
    ]),
    [
      { id: "a", top: 40 },
      { id: "b", top: 236 },
      { id: "c", top: 332 },
    ],
  );
});

test("the activated source stays beside the clicked occurrence even in a dense cluster", async () => {
  const { arrangeReferenceNotes } = await import("../src/lib/reference-layout");
  const positions = arrangeReferenceNotes(
    [
      { id: "a", anchor: 10, height: 180 },
      { id: "b", anchor: 20, height: 100 },
      { id: "selected", anchor: 30, height: 80 },
    ],
    "selected",
  );
  assert.equal(positions.find((note) => note.id === "selected")?.top, 30);
  const heights = { a: 180, b: 100, selected: 80 };
  for (let i = 1; i < positions.length; i++) {
    const previous = positions[i - 1];
    assert.ok(
      positions[i].top >=
        previous.top + heights[previous.id as keyof typeof heights] + 16,
    );
  }
});

test("empty sources and negative anchor offsets stay bounded", async () => {
  const { arrangeReferenceNotes } = await import("../src/lib/reference-layout");
  assert.deepEqual(arrangeReferenceNotes([]), []);
  assert.deepEqual(
    arrangeReferenceNotes([{ id: "a", anchor: -15, height: 100 }]),
    [{ id: "a", top: 0 }],
  );
});
