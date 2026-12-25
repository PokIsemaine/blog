import { renderMermaidSVG } from "beautiful-mermaid";
import { renderFlowchartSvg } from "./mermaid-flowchart";

export type RenderMermaidOptions = {
  /** Optional prefix for SVG <defs> IDs so multiple diagrams on one page stay unique. */
  idPrefix?: string;
  /** Optional source location (e.g. "content/blog/foo/zh.mdx:42") for error messages. */
  location?: string;
};

const FLOWCHART_HEADER = /^(?:graph|flowchart)\s+(?:TB|TD|BT|RL|LR)\s*;?\s*$/i;
const DIRECTIVE_LINE =
  /^(?:subgraph\b|end\s*;?$|direction\s+(?:TB|TD|BT|RL|LR)\s*;?$|classDef\s+|class\s+|style\s+|linkStyle\s+)/i;
const STANDARD_ARROW_REGEX =
  /^(<)?(-->|-\.->|==>|---|-\.-|===)(?:\|([^|]*)\|)?/;
const CLASS_SHORTHAND_REGEX = /^:::([\w][\w-]*)/;
const BARE_NODE_REGEX = /^([\w-]+)/;
const DRAWABLE_ELEMENT =
  /<(?:rect|polygon|circle|ellipse|path|polyline|line|text)\b/;

const NODE_DELIMITERS: Array<{ open: string; close: string }> = [
  { open: "(((", close: ")))" },
  { open: "([", close: "])" },
  { open: "((", close: "))" },
  { open: "[[", close: "]]" },
  { open: "[(", close: ")]" },
  { open: "[/", close: "\\]" },
  { open: "[\\", close: "/]" },
  { open: ">", close: "]" },
  { open: "{{", close: "}}" },
  { open: "[", close: "]" },
  { open: "(", close: ")" },
  { open: "{", close: "}" },
];

const TEXT_ARROW_PATTERNS: Array<{
  regex: RegExp;
  toOp: (match: RegExpExecArray) => string;
  guardNext: RegExp;
}> = [
  {
    regex: /^(<)?-\.(?!-|>)([^\r\n]+?)\.(->|-)(?!>)/,
    toOp: (m) => `${m[1] ?? ""}${m[3] === "->" ? "-.->" : "-.-"}`,
    guardNext: /^-/,
  },
  {
    regex: /^(<)?--(?!-|>)([^\r\n]+?)--(>|-)(?!>)/,
    toOp: (m) => `${m[1] ?? ""}${m[3] === ">" ? "-->" : "---"}`,
    guardNext: /^--/,
  },
  {
    regex: /^(<)?==(?!=>|=)([^\r\n]+?)==(>|=)(?!>)/,
    toOp: (m) => `${m[1] ?? ""}${m[3] === ">" ? "==>" : "==="}`,
    guardNext: /^==/,
  },
];

const EMBEDDED_ARROW_OPERATOR = /(?:-->|---|-\.->|-\.-|==>|===)/;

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

function findHeaderLineIndex(lines: string[]): number {
  return lines.findIndex((line) => {
    const trimmed = line.trim();
    return trimmed.length > 0 && !trimmed.startsWith("%%");
  });
}

function stripTrailingComment(line: string): string {
  let inDoubleQuote = false;
  let bracketDepth = 0;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inDoubleQuote) {
      if (ch === "\\" && i + 1 < line.length) {
        i++;
      } else if (ch === '"') {
        inDoubleQuote = false;
      }
      continue;
    }
    if (ch === '"') {
      inDoubleQuote = true;
    } else if (ch === "[" || ch === "(" || ch === "{") {
      bracketDepth++;
    } else if (ch === "]" || ch === ")" || ch === "}") {
      bracketDepth = Math.max(0, bracketDepth - 1);
    } else if (bracketDepth === 0 && ch === "%" && line[i + 1] === "%") {
      return line.slice(0, i).trim();
    }
  }
  return line.trim();
}

function stripTrailingSemicolon(line: string): string {
  return line.replace(/;\s*$/, "").trim();
}

function findClosingDelimiter(
  text: string,
  start: number,
  close: string,
): number {
  let inDoubleQuote = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inDoubleQuote) {
      if (ch === "\\" && i + 1 < text.length) {
        i++;
      } else if (ch === '"') {
        inDoubleQuote = false;
      }
      continue;
    }
    if (ch === '"') {
      inDoubleQuote = true;
      continue;
    }
    if (text.startsWith(close, i)) {
      return i + close.length;
    }
  }
  return -1;
}

function consumeNode(input: string): { token: string; rest: string } | null {
  const idMatch = BARE_NODE_REGEX.exec(input);
  if (!idMatch) return null;

  let end = idMatch[0].length;
  const afterId = input.slice(end);
  for (const { open, close } of NODE_DELIMITERS) {
    if (!afterId.startsWith(open)) continue;
    const closeEnd = findClosingDelimiter(afterId, open.length, close);
    if (closeEnd !== -1) {
      end += closeEnd;
      break;
    }
  }

  const classMatch = CLASS_SHORTHAND_REGEX.exec(input.slice(end));
  if (classMatch) {
    end += classMatch[0].length;
  }

  return { token: input.slice(0, end), rest: input.slice(end).trimStart() };
}

function consumeNodeGroup(
  input: string,
): { token: string; rest: string } | null {
  const first = consumeNode(input);
  if (!first) return null;

  const parts = [first.token];
  let rest = first.rest;
  while (rest.startsWith("&")) {
    rest = rest.slice(1).trimStart();
    const next = consumeNode(rest);
    if (!next) return null;
    parts.push(next.token);
    rest = next.rest;
  }

  return { token: parts.join(" & "), rest };
}

function consumeAndNormalizeArrow(
  input: string,
  lineNumber: number,
  location?: string,
): { token: string; rest: string; incomplete: boolean } | null {
  const standard = STANDARD_ARROW_REGEX.exec(input);
  if (standard) {
    const rest = input.slice(standard[0].length).trimStart();
    return {
      token: standard[0],
      rest,
      incomplete: rest.length === 0,
    };
  }

  for (const pattern of TEXT_ARROW_PATTERNS) {
    if (!pattern.guardNext.test(input.replace(/^</, ""))) continue;
    const match = pattern.regex.exec(input);
    if (!match) continue;
    const rawLabel = match[2]!.trim();
    if (!rawLabel || EMBEDDED_ARROW_OPERATOR.test(rawLabel)) continue;
    if (rawLabel.includes("|")) {
      throw formatError(
        `edge label cannot contain "|" in text-embedded arrow: ${JSON.stringify(match[0])} (line ${lineNumber})`,
        location,
      );
    }
    const rest = input.slice(match[0].length).trimStart();
    return {
      token: `${pattern.toOp(match)}|${rawLabel}|`,
      rest,
      incomplete: rest.length === 0,
    };
  }

  return null;
}

function processFlowchartLine(
  line: string,
  lineNumber: number,
  location?: string,
): { normalized: string; hasIncompleteEdge: boolean; invalid: boolean } {
  const first = consumeNodeGroup(line);
  if (!first) {
    return { normalized: line, hasIncompleteEdge: false, invalid: true };
  }

  const out = [first.token];
  let rest = first.rest;
  while (rest.length > 0) {
    const arrow = consumeAndNormalizeArrow(rest, lineNumber, location);
    if (!arrow) {
      return { normalized: line, hasIncompleteEdge: false, invalid: true };
    }
    if (arrow.incomplete) {
      return { normalized: line, hasIncompleteEdge: true, invalid: false };
    }
    const nextGroup = consumeNodeGroup(arrow.rest);
    if (!nextGroup) {
      return { normalized: line, hasIncompleteEdge: false, invalid: true };
    }
    out.push(arrow.token, nextGroup.token);
    rest = nextGroup.rest;
  }

  return {
    normalized: out.join(" "),
    hasIncompleteEdge: false,
    invalid: false,
  };
}

/**
 * Normalize Mermaid text-embedded arrows (including spaceless forms like
 * `A -.可选配置.-> B`, `A --文字--> B`, `A ==文字==> B`) into `|label|` syntax
 * outside comments, quotes, and node-label delimiters.
 */
export function normalizeFlowchartSyntax(
  source: string,
  location?: string,
): string {
  const lines = source.split(/\r?\n/);
  const headerIndex = findHeaderLineIndex(lines);
  if (headerIndex === -1 || !FLOWCHART_HEADER.test(lines[headerIndex].trim())) {
    return source;
  }

  const result = [...lines];
  for (let i = headerIndex + 1; i < lines.length; i++) {
    const raw = lines[i];
    const withoutComment = stripTrailingSemicolon(stripTrailingComment(raw));
    if (!withoutComment || DIRECTIVE_LINE.test(withoutComment)) continue;

    const processed = processFlowchartLine(withoutComment, i + 1, location);
    if (!processed.invalid && !processed.hasIncompleteEdge) {
      const indent = raw.match(/^[ \t]*/)?.[0] ?? "";
      result[i] = `${indent}${processed.normalized}`;
    }
  }
  return result.join("\n");
}

function validateFlowchartSyntax(source: string, location?: string): void {
  const lines = source.split(/\r?\n/);
  const headerIndex = findHeaderLineIndex(lines);
  if (headerIndex === -1 || !FLOWCHART_HEADER.test(lines[headerIndex].trim())) {
    return;
  }

  let subgraphDepth = 0;
  for (let i = headerIndex + 1; i < lines.length; i++) {
    const withoutComment = stripTrailingSemicolon(
      stripTrailingComment(lines[i]),
    );
    if (!withoutComment) continue;

    if (/^subgraph\b/i.test(withoutComment)) {
      subgraphDepth++;
      continue;
    }
    if (/^end$/i.test(withoutComment)) {
      subgraphDepth--;
      if (subgraphDepth < 0) {
        throw formatError(
          `unexpected "end" without matching "subgraph" (line ${i + 1})`,
          location,
        );
      }
      continue;
    }
    if (DIRECTIVE_LINE.test(withoutComment)) continue;

    const processed = processFlowchartLine(withoutComment, i + 1, location);
    if (processed.hasIncompleteEdge) {
      throw formatError(
        `incomplete edge missing target node: ${JSON.stringify(withoutComment)} (line ${i + 1})`,
        location,
      );
    }
    if (processed.invalid) {
      throw formatError(
        `unsupported or invalid flowchart syntax: ${JSON.stringify(withoutComment)} (line ${i + 1})`,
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

function isFlowchartSource(source: string): boolean {
  const lines = source.split(/\r?\n/);
  const headerIndex = findHeaderLineIndex(lines);
  return headerIndex !== -1 && FLOWCHART_HEADER.test(lines[headerIndex].trim());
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

  const flowchart = isFlowchartSource(trimmed);
  const prepared = flowchart
    ? normalizeFlowchartSyntax(trimmed, location)
    : trimmed;
  if (flowchart) {
    validateFlowchartSyntax(prepared, location);
  }

  let rawSvg: string;
  try {
    rawSvg = flowchart
      ? renderFlowchartSvg(prepared)
      : renderMermaidSVG(prepared, { transparent: true });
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

  const prefix = options.idPrefix ?? `mmd-${hashSource(prepared)}`;
  return sanitizeAndScopeSvg(rawSvg, prefix);
}
