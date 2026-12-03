export type ReferenceNote = { id: string; anchor: number; height: number };

/** Place notes near citations; an activated note has priority over its neighbors. */
export function arrangeReferenceNotes(
  notes: ReferenceNote[],
  activeId?: string,
): { id: string; top: number }[] {
  const gap = 16;
  const placed: { id: string; top: number; height: number }[] = [];
  const active = notes.find((note) => note.id === activeId);
  if (active) placed.push({ ...active, top: Math.max(0, active.anchor) });
  for (const note of [...notes].sort((a, b) => a.anchor - b.anchor)) {
    if (note === active) continue;
    let top = Math.max(0, note.anchor);
    for (const previous of placed) {
      if (top + note.height + gap <= previous.top) break;
      if (top < previous.top + previous.height + gap)
        top = previous.top + previous.height + gap;
    }
    placed.push({ id: note.id, top, height: note.height });
    placed.sort((a, b) => a.top - b.top);
  }
  return placed.map(({ id, top }) => ({ id, top }));
}
