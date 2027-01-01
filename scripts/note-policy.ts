import { noteBlocks } from "./note-blocks";

/** `<Note>` is for a short aside: no code blocks or tables inside it. */
export function validateNotes(source: string, path: string) {
  for (const { body, line } of noteBlocks(source)) {
    const found = /^[ \t>]*(?:`{3,}|~{3,})|<pre\b/m.test(body)
      ? "code block"
      : /^[ \t]*\|?[ \t]*:?-{3,}:?[ \t]*\|/m.test(body) || /<table\b/.test(body)
        ? "table"
        : undefined;
    if (found) {
      throw new Error(
        `${path}:${line}: <Note> must not contain a ${found}; move it into the body or an external repository`,
      );
    }
  }
}
