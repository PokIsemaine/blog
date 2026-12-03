import { createProcessor } from "@mdx-js/mdx";
import type { Nodes } from "mdast";
import type { ArticleReference } from "../src/lib/schema";

const processor = createProcessor();

/** Check authored citation nodes, excluding code, comments and frontmatter. */
export function validateCitations(
  source: string,
  references: ArticleReference[],
  article: string,
) {
  // Preserve line numbers for diagnostics while excluding YAML from MDX parsing.
  const body = source.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, (yaml) =>
    yaml.replace(/[^\r\n]/g, " "),
  );
  const tree = processor.parse(body);
  // JSX in expressions/exports/attribute values lives in ESTree, outside MDX's
  // children. Require the direct marker form instead of evaluating JavaScript.
  function rejectExpressionCitations(value: unknown) {
    if (!value || typeof value !== "object") return;
    const node = value as Record<string, unknown>;
    if (
      node.type === "JSXOpeningElement" &&
      node.name &&
      typeof node.name === "object" &&
      "name" in node.name &&
      node.name.name === "Cite"
    ) {
      throw new Error(
        `${article}: Cite must appear directly in MDX, not inside JavaScript expressions; use <Cite id="source-id" />`,
      );
    }
    for (const child of Object.values(node)) rejectExpressionCitations(child);
  }
  rejectExpressionCitations(tree);
  const ids = new Set(references.map((reference) => reference.id));
  function visit(node: Nodes) {
    if (
      (node.type === "mdxJsxTextElement" ||
        node.type === "mdxJsxFlowElement") &&
      node.name === "Cite"
    ) {
      const id = node.attributes.find(
        (attribute) =>
          attribute.type === "mdxJsxAttribute" && attribute.name === "id",
      );
      if (
        node.attributes.length !== 1 ||
        !id ||
        id.type !== "mdxJsxAttribute" ||
        typeof id.value !== "string" ||
        node.children.length
      ) {
        throw new Error(
          `${article}:${node.position?.start.line}: Cite requires a single literal id and no children; use <Cite id="source-id" />`,
        );
      }
      if (!ids.has(id.value)) {
        throw new Error(
          `${article}:${node.position?.start.line}: undefined citation ${JSON.stringify(id.value)}; declare it in references`,
        );
      }
    }
    if ("children" in node) {
      for (const child of node.children) visit(child);
    }
  }
  visit(tree);
}
