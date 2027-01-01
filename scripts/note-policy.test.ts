import { test } from "node:test";
import assert from "node:assert/strict";
import { validateNotes } from "./note-policy";
import { readMermaidMeta } from "../src/lib/remark-mermaid";

test("Note rejects code blocks and tables but allows prose and quoted examples", () => {
  const note = (body: string) => `<Note title="x">\n\n${body}\n\n</Note>`;
  assert.throws(
    () => validateNotes(note("```sh\nls\n```"), "a.mdx"),
    /code block/,
  );
  assert.throws(
    () => validateNotes(note("| a |\n| --- |\n| 1 |"), "a.mdx"),
    /table/,
  );
  validateNotes(note("Version `v1`."), "a.mdx");
  for (const mention of ["Use `<Note>` for asides.", "{/* <Note> */}"])
    validateNotes(
      `${mention}\n\n\`\`\`sh\nls\n\`\`\`\n\n${note("x")}`,
      "a.mdx",
    );
  validateNotes("````md\n" + note("```sh\nls\n```") + "\n````", "a.mdx");
});

test("Mermaid comment metadata is read and fence meta overrides it", () => {
  const code = "%% title: T\n%% caption: C\nflowchart LR\n A-->B";
  assert.deepEqual(readMermaidMeta(code), { title: "T", caption: "C" });
  assert.deepEqual(readMermaidMeta(code, 'title="M"'), {
    title: "M",
    caption: "C",
  });
});
