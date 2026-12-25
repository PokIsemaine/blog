import { renderMermaidSVG } from "beautiful-mermaid";

export type RenderMermaidOptions = {
  /** Optional prefix for SVG <defs> IDs so multiple diagrams on one page stay unique. */
  idPrefix?: string;
  /** Optional source location (e.g. "content/blog/foo/zh.mdx:42") for error messages. */
  location?: string;
};

const FLOWCHART_HEADER = /^(?:graph|flowchart)\s+(?:TB|TD|BT|RL|LR)\b/i;
const TRAILING_ARROW = /(?:-->|==>|-\.->|<-->|--o|--x|o--o|x--x|---)\s*;?\s*$/i;
const DRAWABLE_ELEMENT =
  /<(?:rect|polygon|circle|ellipse|path|polyline|line|text)\b/;

function hashSource(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatError(message: string, location?: string): Error {
  return new Error(location ? `${location}: ${message}` : message);
}

function stripQuotedAndBrackets(line: string): string {
  return line
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/\[[^\]]*\]/g, "[]")
    .replace(/\{[^}]*\}/g, "{}")
    .replace(/\([^)]*\)/g, "()");
}

function validateFlowchartSyntax(source: string, location?: string): void {
  const lines = source.split(/\r?\n/);
  const headerIndex = lines.findIndex((line) => {
    const trimmed = line.trim();
    return trimmed.length > 0 && !trimmed.startsWith("%%");
  });
  if (headerIndex === -1 || !FLOWCHART_HEADER.test(lines[headerIndex].trim())) {
    return;
  }

  let subgraphDepth = 0;
  for (let i = headerIndex + 1; i < lines.length; i++) {
    const raw = lines[i];
    const withoutComment = raw.replace(/%%.*$/, "").trim();
    if (!withoutComment) continue;

    if (/^subgraph\b/i.test(withoutComment)) {
      subgraphDepth++;
      continue;
    }
    if (/^end\s*;?$/i.test(withoutComment)) {
      subgraphDepth--;
      if (subgraphDepth < 0) {
        throw formatError(
          `unexpected "end" without matching "subgraph" (line ${i + 1})`,
          location,
        );
      }
      continue;
    }

    const stripped = stripQuotedAndBrackets(withoutComment);
    if (TRAILING_ARROW.test(stripped)) {
      throw formatError(
        `incomplete edge missing target node: ${JSON.stringify(withoutComment)} (line ${i + 1})`,
        location,
      );
    }
  }

  if (subgraphDepth !== 0) {
    throw formatError(
      `unbalanced subgraph/end block (${subgraphDepth} unclosed)`,
      location,
    );
  }
}

function sanitizeAndScopeSvg(svg: string, prefix: string): string {
  // Remove beautiful-mermaid's base <style> block (which imports Google Fonts and
  // declares global `svg` / `text` selectors). Equivalent scoped styles live in
  // src/app/style.css under `.mermaid-diagram svg`.
  let result = svg.replace(/<style>[\s\S]*?<\/style>/g, (block) => {
    if (block.includes("Derived from --bg and --fg")) return "";
    return block.replace(/@import\s+url\([^)]*\)\s*;?\s*/gi, "");
  });

  // Drop inline theme variable overrides on the root <svg> element so light/dark
  // CSS variables in src/app/style.css control colors without re-rendering.
  result = result.replace(/^<svg\b([^>]*)>/, (_match, attrs: string) => {
    const cleaned = attrs.replace(/\sstyle="[^"]*"/, "");
    return `<svg${cleaned}>`;
  });

  // Prefix <defs> IDs and corresponding url(#...) references so multiple inline
  // Mermaid SVGs on the same page never share duplicate HTML IDs.
  const defsIds = new Set<string>();
  const defsPattern = /<defs\b[^>]*>([\s\S]*?)<\/defs>/g;
  for (const defsMatch of result.matchAll(defsPattern)) {
    for (const idMatch of defsMatch[1].matchAll(/\bid="([^"]+)"/g)) {
      defsIds.add(idMatch[1]);
    }
  }

  for (const id of defsIds) {
    const scopedId = `${prefix}-${id}`;
    const escaped = escapeRegExp(id);
    result = result
      .replace(new RegExp(`\\bid="${escaped}"`, "g"), `id="${scopedId}"`)
      .replace(new RegExp(`url\\(#${escaped}\\)`, "g"), `url(#${scopedId})`);
  }

  return result.trim();
}

export function renderMermaidSvg(
  source: string,
  options: RenderMermaidOptions = {},
): string {
  const { location } = options;
  const trimmed = source.trim();
  if (!trimmed) {
    throw formatError("Mermaid code block is empty", location);
  }

  validateFlowchartSyntax(trimmed, location);

  let rawSvg: string;
  try {
    rawSvg = renderMermaidSVG(trimmed, { transparent: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw formatError(`Mermaid render failed: ${message}`, location);
  }

  const viewBoxMatch = /\bviewBox="[^"]*\s+([\d.eE+-]+)\s+([\d.eE+-]+)"/.exec(
    rawSvg,
  );
  const width = viewBoxMatch ? Number(viewBoxMatch[1]) : 0;
  const height = viewBoxMatch ? Number(viewBoxMatch[2]) : 0;
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0 ||
    !DRAWABLE_ELEMENT.test(rawSvg)
  ) {
    throw formatError(
      "Mermaid diagram rendered an empty SVG; check diagram syntax",
      location,
    );
  }

  const prefix = options.idPrefix ?? `mmd-${hashSource(trimmed)}`;
  return sanitizeAndScopeSvg(rawSvg, prefix);
}
