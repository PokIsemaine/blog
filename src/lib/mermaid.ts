export type ValidateMermaidOptions = {
  /** Optional source location (e.g. "content/blog/foo/zh.mdx:42") for error messages. */
  location?: string;
};

const FLOWCHART_HEADER =
  /^(?:flowchart(?:-v2|-elk)?|graph)(?:\s+(?:TB|TD|BT|RL|LR))?\s*;?$/i;

const OTHER_DIAGRAM_HEADER =
  /^(?:sequenceDiagram|classDiagram(?:-v2)?|stateDiagram(?:-v2)?|erDiagram|gantt|pie|gitGraph|journey|mindmap|timeline|quadrantChart|requirementDiagram|C4(?:Context|Container|Component|Dynamic|Deployment)|sankey-beta|xychart-beta|block-beta|packet-beta|kanban|architecture-beta|zenuml|radar-beta|treemap-beta|venn-beta|ishikawa-beta|info)(?:[\s;:]|$)/i;

const INFO_HEADER = /^info(?:[\s;:]|$)/i;

const FLOWCHART_DIRECTIVE =
  /^(?:direction\s+(?:TB|TD|BT|RL|LR)\s*;?$|classDef\s+|class\s+|style\s+|linkStyle\s+|click\s+|accTitle\b|accDescr\b)/i;

const DANGLING_EDGE_REGEX =
  /(?:^|[\s\w\])}"'])(?:<)?(?:--+>|-{3,}|-\.+-?>|-\.-|==+>|={3,}|--o|--x|o--o|x--x|~~~)(?:\|[^|]*\|)?$/;

function formatError(message: string, location?: string): Error {
  return new Error(location ? `${location}: ${message}` : message);
}

function scanLine(
  line: string,
  initialInDoubleQuote: boolean,
): {
  content: string;
  startedInQuote: boolean;
  inDoubleQuote: boolean;
} {
  let inDoubleQuote = initialInDoubleQuote;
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
      return {
        content: line.slice(0, i).trim(),
        startedInQuote: initialInDoubleQuote,
        inDoubleQuote,
      };
    }
  }

  return {
    content: line.trim(),
    startedInQuote: initialInDoubleQuote,
    inDoubleQuote,
  };
}

function stripTrailingSemicolon(line: string): string {
  return line.replace(/;\s*$/, "").trim();
}

function skipLeadingDirectivesAndComments(
  lines: string[],
  startIndex: number,
  location?: string,
): { index: number; firstContent: string } {
  let i = startIndex;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i++;
      continue;
    }

    if (trimmed.startsWith("%%{")) {
      const closeIdx = trimmed.indexOf("}%%", 3);
      if (closeIdx !== -1) {
        const rest = trimmed.slice(closeIdx + 3).trim();
        if (!rest) {
          i++;
          continue;
        }
        return { index: i, firstContent: scanLine(rest, false).content };
      }

      let foundClose = false;
      for (i = i + 1; i < lines.length; i++) {
        const line = lines[i];
        const innerClose = line.indexOf("}%%");
        if (innerClose !== -1) {
          foundClose = true;
          const rest = line.slice(innerClose + 3).trim();
          if (rest) {
            return { index: i, firstContent: scanLine(rest, false).content };
          }
          i++;
          break;
        }
      }
      if (!foundClose) {
        throw formatError("unclosed Mermaid directive", location);
      }
      continue;
    }

    if (trimmed.startsWith("%%")) {
      i++;
      continue;
    }

    const scanned = scanLine(trimmed, false).content;
    if (!scanned) {
      i++;
      continue;
    }

    return { index: i, firstContent: scanned };
  }

  return { index: lines.length, firstContent: "" };
}

function validateFlowchartBody(
  lines: string[],
  startIndex: number,
  location?: string,
): number {
  let subgraphDepth = 0;
  let inDoubleQuote = false;
  let inDirective = false;
  let bodyLines = 0;

  for (let i = startIndex; i < lines.length; i++) {
    let raw = lines[i];

    if (inDirective) {
      const closeIdx = raw.indexOf("}%%");
      if (closeIdx === -1) continue;
      inDirective = false;
      raw = raw.slice(closeIdx + 3);
    }

    if (!inDoubleQuote) {
      const trimmed = raw.trim();
      if (trimmed.startsWith("%%{")) {
        const closeIdx = trimmed.indexOf("}%%", 3);
        if (closeIdx === -1) {
          inDirective = true;
          continue;
        }
        raw = trimmed.slice(closeIdx + 3);
      }
    }

    const scanned = scanLine(raw, inDoubleQuote);
    inDoubleQuote = scanned.inDoubleQuote;
    const content = stripTrailingSemicolon(scanned.content);
    if (!content) continue;

    bodyLines++;
    if (scanned.startedInQuote) continue;

    if (/^subgraph\b/i.test(content)) {
      subgraphDepth++;
      continue;
    }
    if (/^end$/i.test(content)) {
      subgraphDepth--;
      if (subgraphDepth < 0) {
        throw formatError(
          `unexpected "end" without matching "subgraph" (line ${i + 1})`,
          location,
        );
      }
      continue;
    }
    if (FLOWCHART_DIRECTIVE.test(content)) continue;

    if (!inDoubleQuote && DANGLING_EDGE_REGEX.test(content)) {
      throw formatError(
        `incomplete edge missing target node: ${JSON.stringify(content)} (line ${i + 1})`,
        location,
      );
    }
  }

  if (inDirective) {
    throw formatError("unclosed Mermaid directive", location);
  }
  if (subgraphDepth !== 0) {
    throw formatError(
      `unbalanced subgraph/end block (${subgraphDepth} unclosed)`,
      location,
    );
  }

  return bodyLines;
}

function countNonCommentBodyLines(
  lines: string[],
  startIndex: number,
  location?: string,
): number {
  let inDirective = false;
  let bodyLines = 0;

  for (let i = startIndex; i < lines.length; i++) {
    let raw = lines[i];
    if (inDirective) {
      const closeIdx = raw.indexOf("}%%");
      if (closeIdx === -1) continue;
      inDirective = false;
      raw = raw.slice(closeIdx + 3);
    }

    const trimmed = raw.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith("%%{")) {
      const closeIdx = trimmed.indexOf("}%%", 3);
      if (closeIdx === -1) {
        inDirective = true;
        continue;
      }
      const rest = trimmed.slice(closeIdx + 3).trim();
      if (!rest) continue;
      if (scanLine(rest, false).content) bodyLines++;
      continue;
    }

    if (trimmed.startsWith("%%")) continue;
    if (scanLine(trimmed, false).content) bodyLines++;
  }

  if (inDirective) {
    throw formatError("unclosed Mermaid directive", location);
  }

  return bodyLines;
}

/**
 * Pure Node build-time validator for Mermaid source blocks.
 * Preserves valid official Mermaid source verbatim for client-side rendering.
 */
export function validateMermaidSource(
  source: string,
  options: ValidateMermaidOptions = {},
): string {
  const { location } = options;
  const normalized = source.replace(/\r\n/g, "\n").trim();
  if (!normalized) {
    throw formatError("Mermaid code block is empty", location);
  }

  const lines = normalized.split("\n");
  let cursor = 0;

  while (cursor < lines.length && !lines[cursor].trim()) {
    cursor++;
  }

  // Optional leading YAML frontmatter.
  if (cursor < lines.length && /^---\s*$/.test(lines[cursor].trim())) {
    let closed = false;
    for (let i = cursor + 1; i < lines.length; i++) {
      if (/^---\s*$/.test(lines[i].trim())) {
        cursor = i + 1;
        closed = true;
        break;
      }
    }
    if (!closed) {
      throw formatError("unclosed Mermaid YAML frontmatter", location);
    }
  }

  const { index: headerIndex, firstContent: headerLine } =
    skipLeadingDirectivesAndComments(lines, cursor, location);
  if (!headerLine) {
    throw formatError("Mermaid code block has no diagram content", location);
  }

  const isFlowchart = FLOWCHART_HEADER.test(headerLine);
  const isOtherDiagram = OTHER_DIAGRAM_HEADER.test(headerLine);
  if (!isFlowchart && !isOtherDiagram) {
    throw formatError(
      `unrecognized Mermaid diagram header: ${JSON.stringify(headerLine)}`,
      location,
    );
  }

  const bodyLines = isFlowchart
    ? validateFlowchartBody(lines, headerIndex + 1, location)
    : countNonCommentBodyLines(lines, headerIndex + 1, location);

  if (!INFO_HEADER.test(headerLine) && bodyLines === 0) {
    throw formatError("Mermaid diagram has no body content", location);
  }

  return normalized;
}
