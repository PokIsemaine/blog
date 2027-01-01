import { fromMarkdown } from "mdast-util-from-markdown";
import { noteBlocks } from "./note-blocks";

export const SCRIPT_HEADING_CHECKS = {
  h1: "RR-SEC-HEADINGS.001",
  skip: "RR-SEC-HEADINGS.002",
} as const;

type Node = ReturnType<typeof fromMarkdown>["children"][number];
export type Finding = { line: number; message: string };
export type HeadingProblem = Finding & {
  code: (typeof SCRIPT_HEADING_CHECKS)[keyof typeof SCRIPT_HEADING_CHECKS];
};

// Blank out frontmatter and MDX comments while keeping line numbers.
const body = (source: string) =>
  source.replace(/^---\r?\n[\s\S]*?\r?\n---|\{\/\*[\s\S]*?\*\/\}/g, (block) =>
    block.replace(/[^\n]/g, ""),
  );

/** Markdown structure that needs no model judgement. */
export function inspectStructure(source: string) {
  const text = body(source);
  const headings: HeadingProblem[] = [];
  const warnings: Finding[] = [];
  let depth = 1;
  const visit = (node: Node, listDepth: number) => {
    const line = node.position?.start.line ?? 1;
    if (node.type === "heading") {
      if (node.depth === 1)
        headings.push({
          code: SCRIPT_HEADING_CHECKS.h1,
          line,
          message: "level-1 heading in body; the page template owns the title",
        });
      else if (node.depth > depth + 1)
        headings.push({
          code: SCRIPT_HEADING_CHECKS.skip,
          line,
          message: `heading level jumps from ${depth} to ${node.depth}`,
        });
      depth = node.depth;
    }
    if (node.type === "list") {
      listDepth++;
      if (node.children.length === 1 || node.children.length > 7)
        warnings.push({
          line,
          message: `list has ${node.children.length} item(s); RR-PAR-LISTS suggests 2-7`,
        });
      if (listDepth === 4)
        warnings.push({ line, message: "list is nested more than 3 levels" });
    }
    if ("children" in node)
      for (const child of node.children) visit(child, listDepth);
  };
  for (const node of fromMarkdown(text).children) visit(node, 0);

  for (const { body, line } of noteBlocks(text)) {
    const sentences = body.match(/[。！？]|[.!?](?=\s|$)/g)?.length ?? 0;
    if (sentences > 3)
      warnings.push({
        line,
        message: `<Note> has ${sentences} sentences; RR-SEC-GENERAL.013 suggests about 3`,
      });
  }
  return { headings, warnings };
}
