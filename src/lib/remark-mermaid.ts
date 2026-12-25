import { renderMermaidSvg } from "./mermaid";

type MdastNode = {
  type: string;
  lang?: string | null;
  meta?: string | null;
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

export type MermaidMeta = {
  title?: string;
  caption?: string;
};

/**
 * Parse optional `title` and `caption` attributes from a Mermaid fence meta string.
 * Supports double-quoted, single-quoted (with backslash escapes), and unquoted values;
 * unknown keys are ignored.
 */
export function parseMermaidMeta(meta?: string | null): MermaidMeta {
  if (!meta) return {};
  const result: MermaidMeta = {};
  const pattern =
    /\b([a-zA-Z_][\w-]*)=(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|([^\s"']+))/g;
  for (const match of meta.matchAll(pattern)) {
    const key = match[1];
    if (key !== "title" && key !== "caption") continue;
    const rawValue =
      match[2] !== undefined
        ? match[2].replace(/\\(["'\\])/g, "$1")
        : match[3] !== undefined
          ? match[3].replace(/\\(["'\\])/g, "$1")
          : match[4];
    const value = rawValue.trim();
    if (value) result[key] = value;
  }
  return result;
}

function makeMermaidElement(svg: string, meta?: MermaidMeta): MdastNode {
  const attributes: Array<{
    type: "mdxJsxAttribute";
    name: string;
    value: string;
  }> = [
    {
      type: "mdxJsxAttribute",
      name: "svg",
      value: svg,
    },
  ];
  if (meta?.title) {
    attributes.push({
      type: "mdxJsxAttribute",
      name: "title",
      value: meta.title,
    });
  }
  if (meta?.caption) {
    attributes.push({
      type: "mdxJsxAttribute",
      name: "caption",
      value: meta.caption,
    });
  }
  return {
    type: "mdxJsxFlowElement",
    name: "MermaidDiagram",
    attributes,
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
          node.children[i] = makeMermaidElement(
            svg,
            parseMermaidMeta(child.meta),
          );
          continue;
        }
        visit(child);
      }
    };

    visit(tree);
  };
}
