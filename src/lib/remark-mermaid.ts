import { validateMermaidSource } from "./mermaid";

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

/**
 * Fence meta plus `%% title:` / `%% caption:` comment lines. Comments keep the
 * fence info a bare `mermaid`, which editors that treat the whole info string as
 * the language (e.g. Orca rich mode) need to draw the diagram. Meta wins.
 */
export function readMermaidMeta(
  code: string,
  meta?: string | null,
): MermaidMeta {
  const result: MermaidMeta = {};
  for (const [, key, value] of code.matchAll(
    /^[ \t]*%%[ \t]*(title|caption):[ \t]*(\S.*?)[ \t]*$/gm,
  )) {
    result[key as keyof MermaidMeta] = value;
  }
  return { ...result, ...parseMermaidMeta(meta) };
}

function makeMermaidElement(code: string, meta?: MermaidMeta): MdastNode {
  const attributes: Array<{
    type: "mdxJsxAttribute";
    name: string;
    value: string;
  }> = [
    {
      type: "mdxJsxAttribute",
      name: "code",
      value: code,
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

/**
 * Remark plugin that validates ```mermaid fenced code blocks at build time and
 * replaces them with <MermaidDiagram code={...} /> for on-demand client rendering,
 * leaving all other code blocks intact and keeping Mermaid source out of search indexes.
 */
export function remarkMermaid(options: RemarkMermaidOptions = {}) {
  const targetLang = options.lang ?? "mermaid";

  return (tree: MdastNode, file?: VFileLike) => {
    const filePath = file?.path;

    const visit = (node: MdastNode) => {
      if (!Array.isArray(node.children)) return;
      for (let i = 0; i < node.children.length; i++) {
        const child = node.children[i];
        if (child.type === "code" && child.lang === targetLang) {
          const line = child.position?.start?.line;
          const location = filePath
            ? `${filePath}:${line ?? 1}`
            : line
              ? `line ${line}`
              : undefined;
          const code = validateMermaidSource(String(child.value ?? ""), {
            location,
          });
          node.children[i] = makeMermaidElement(
            code,
            readMermaidMeta(code, child.meta),
          );
          continue;
        }
        visit(child);
      }
    };

    visit(tree);
  };
}
