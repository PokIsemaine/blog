import { fromMarkdown } from "mdast-util-from-markdown";

type Node = ReturnType<typeof fromMarkdown>["children"][number];

/** Bodies of real `<Note>` elements, ignoring ones quoted in code or comments. */
export function noteBlocks(source: string) {
  const blank = (text: string) => text.replace(/[^\n]/g, " ");
  const ranges: [number, number][] = [];
  const visit = (node: Node) => {
    if (node.type === "code" || node.type === "inlineCode")
      ranges.push([node.position!.start.offset!, node.position!.end.offset!]);
    if ("children" in node) node.children.forEach(visit);
  };
  fromMarkdown(source).children.forEach(visit);
  // Same length and line breaks as the source, so offsets stay valid.
  let masked = source;
  for (const [start, end] of ranges)
    masked =
      masked.slice(0, start) +
      masked.slice(start, end).replace(/<(?=\/?Note\b)/g, " ") +
      masked.slice(end);
  masked = masked.replace(/\{\/\*[\s\S]*?\*\/\}/g, blank);
  return [...masked.matchAll(/<Note\b[^>]*(?<!\/)>([\s\S]*?)<\/Note>/g)].map(
    (match) => ({
      body: match[1],
      line: masked.slice(0, match.index).split("\n").length,
    }),
  );
}
