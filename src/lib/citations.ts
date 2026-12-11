import { createProcessor } from "@mdx-js/mdx";
import type { Nodes } from "mdast";

export type ParsedCitation = {
  line?: number;
  id?: string;
  problems: string[];
};

const processor = createProcessor();

function rejectExpressionCitations(value: unknown) {
  if (!value || typeof value !== "object") return;
  const node = value as Record<string, unknown>;
  if (
    node.type === "JSXOpeningElement" &&
    node.name &&
    typeof node.name === "object" &&
    "name" in node.name &&
    node.name.name === "Cite"
  )
    throw new Error(
      'Cite must appear directly in MDX, not inside JavaScript expressions; use <Cite id="source-id" />',
    );
  for (const child of Object.values(node)) rejectExpressionCitations(child);
}

/** Parse authored citation markers, excluding code, comments and frontmatter. */
export function parseCitations(source: string): ParsedCitation[] {
  // Preserve line numbers for diagnostics while excluding YAML from MDX parsing.
  const body = source.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, (yaml) =>
    yaml.replace(/[^\r\n]/g, " "),
  );
  const tree = processor.parse(body);
  // JSX in expressions/exports/attribute values lives in ESTree, outside MDX's
  // children. Require the direct marker form instead of evaluating JavaScript.
  rejectExpressionCitations(tree);

  const citations: ParsedCitation[] = [];
  function visit(node: Nodes) {
    if (
      (node.type === "mdxJsxTextElement" ||
        node.type === "mdxJsxFlowElement") &&
      node.name === "Cite"
    ) {
      const attribute = node.attributes.find(
        (item) => item.type === "mdxJsxAttribute" && item.name === "id",
      );
      const literal =
        attribute?.type === "mdxJsxAttribute" &&
        typeof attribute.value === "string" &&
        attribute.value.length > 0;
      const problems =
        node.attributes.length === 1 && node.children.length === 0 && literal
          ? []
          : [
              'Cite requires a single literal id and no children; use <Cite id="source-id" />',
            ];
      citations.push({
        line: node.position?.start.line,
        id: literal ? (attribute.value as string) : undefined,
        problems,
      });
    }
    if ("children" in node) {
      for (const child of node.children) visit(child);
    }
  }
  visit(tree);
  return citations;
}

/** Citation keys in first-use order, with repeats removed. */
export function collectCitationIds(source: string): string[] {
  const ids: string[] = [];
  for (const citation of parseCitations(source))
    if (citation.id && !ids.includes(citation.id)) ids.push(citation.id);
  return ids;
}
