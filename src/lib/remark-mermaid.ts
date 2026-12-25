import { renderMermaidSvg } from "./mermaid";

type MdastNode = {
  type: string;
  lang?: string | null;
  value?: string;
  position?: { start?: { line?: number } };
  children?: MdastNode[];
  [key: string]: unknown;
};

type VFileLike = {
  path?: string;
};

export type RemarkMermaidOptions = {
  lang?: string;
};

function makeMermaidElement(svg: string): MdastNode {
  return {
    type: "mdxJsxFlowElement",
    name: "MermaidDiagram",
    attributes: [
      {
        type: "mdxJsxAttribute",
        name: "svg",
        value: svg,
      },
    ],
    children: [],
  };
}

function hashFilePrefix(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Remark plugin that pre-renders ```mermaid fenced code blocks into static inline
 * SVG via <MermaidDiagram /> at build time, leaving all other code blocks intact.
 */
export function remarkMermaid(options: RemarkMermaidOptions = {}) {
  const targetLang = options.lang ?? "mermaid";

  return (tree: MdastNode, file?: VFileLike) => {
    const filePath = file?.path;
    const fileHash = hashFilePrefix(filePath ?? "mermaid");
    let diagramIndex = 0;

    const visit = (node: MdastNode) => {
      if (!Array.isArray(node.children)) return;
      for (let i = 0; i < node.children.length; i++) {
        const child = node.children[i];
        if (child.type === "code" && child.lang === targetLang) {
          diagramIndex++;
          const line = child.position?.start?.line;
          const location = filePath
            ? `${filePath}:${line ?? 1}`
            : line
              ? `line ${line}`
              : undefined;
          const svg = renderMermaidSvg(String(child.value ?? ""), {
            idPrefix: `mmd-${fileHash}-${diagramIndex}`,
            location,
          });
          node.children[i] = makeMermaidElement(svg);
          continue;
        }
        visit(child);
      }
    };

    visit(tree);
  };
}
