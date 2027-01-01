import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { imageSize } from "image-size";
import { readMermaidMeta, type MermaidMeta } from "../src/lib/remark-mermaid";
import { extractArticleImages } from "./article-image-policy";

export type MermaidBlock = {
  line: number;
  code: string;
  meta: MermaidMeta;
};

export type MermaidMetrics = {
  line: number;
  diagramType: string;
  direction?: string;
  hasMixedDirection: boolean;
  nodeCount: number;
  edgeCount: number;
  density: number;
  cyclomaticComplexity: number;
  maxNestingDepth: number;
  maxFanOut: number;
  maxLabelChars: number;
  hasTitle: boolean;
  hasCaption: boolean;
  warnings: string[];
};

export type StaticImageMetrics = {
  src: string;
  type: string;
  width?: number;
  height?: number;
  bytes: number;
  aspectRatio?: number;
  svgElementCount?: number;
  svgTextCount?: number;
  minFontSizePx?: number;
  warnings: string[];
};

export type ArticleFigureMetrics = {
  mermaidDiagrams: MermaidMetrics[];
  staticImages: StaticImageMetrics[];
  warnings: string[];
};

export const MERMAID_THRESHOLDS = {
  maxNodes: 18,
  maxEdges: 24,
  maxDensity: 0.35,
  minNodesForDensity: 6,
  maxCyclomaticComplexity: 15,
  maxNestingDepth: 2,
  maxFanOut: 6,
  maxLabelChars: 48,
} as const;

export const IMAGE_THRESHOLDS = {
  maxSvgElements: 60,
  maxSvgTextNodes: 35,
  minSvgFontSizePx: 11,
  maxSvgBytes: 512 * 1024,
  maxRasterBytes: 1024 * 1024,
  minRasterWidth: 320,
  maxAspectRatio: 3.2,
  minAspectRatio: 0.35,
} as const;

function stripFrontmatterPreserveLines(source: string): string {
  return source.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, (yaml) =>
    yaml.replace(/[^\r\n]/g, " "),
  );
}

function jsxAttr(tag: string, name: string): string | undefined {
  const match = new RegExp(
    String.raw`(?:^|\s)${name}=(?:"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|\{("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\`(?:\\.|[^\`\\])*\`)\})`,
  ).exec(tag);
  if (!match) return undefined;
  if (match[1] !== undefined) return match[1].replace(/\\(["'\\])/g, "$1");
  if (match[2] !== undefined) return match[2].replace(/\\(["'\\])/g, "$1");
  if (match[3] !== undefined) {
    return match[3]
      .slice(1, -1)
      .replace(/\\n/g, "\n")
      .replace(/\\(["'`\\])/g, "$1");
  }
  return undefined;
}

export function extractMermaidBlocks(source: string): MermaidBlock[] {
  const body = stripFrontmatterPreserveLines(source);
  const lines = body.split(/\r?\n/);
  const blocks: MermaidBlock[] = [];
  const outsideFenceLines: string[] = [];

  let fenceChar: "`" | "~" | null = null;
  let fenceLen = 0;
  let fenceLang = "";
  let fenceMeta = "";
  let fenceStartLine = 0;
  let fenceContent: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (fenceChar === null) {
      const open = /^[ \t]*(`{3,}|~{3,})([^\n]*)$/.exec(line);
      if (open) {
        const marker = open[1];
        const info = open[2];
        if (!(marker[0] === "`" && info.includes("`"))) {
          fenceChar = marker[0] as "`" | "~";
          fenceLen = marker.length;
          const trimmedInfo = info.trim();
          const firstSpace = trimmedInfo.search(/\s/);
          fenceLang = (
            firstSpace === -1 ? trimmedInfo : trimmedInfo.slice(0, firstSpace)
          ).toLowerCase();
          fenceMeta =
            firstSpace === -1 ? "" : trimmedInfo.slice(firstSpace).trim();
          fenceStartLine = i + 1;
          fenceContent = [];
          outsideFenceLines.push("");
          continue;
        }
      }
      outsideFenceLines.push(line);
      continue;
    }

    const closePattern = new RegExp(
      `^[ \\t]*${fenceChar}{${fenceLen},}[ \\t]*$`,
    );
    if (closePattern.test(line)) {
      if (fenceLang === "mermaid") {
        blocks.push({
          line: fenceStartLine,
          code: fenceContent.join("\n").trim(),
          meta: readMermaidMeta(fenceContent.join("\n"), fenceMeta),
        });
      }
      fenceChar = null;
      fenceLen = 0;
      fenceLang = "";
      fenceMeta = "";
      fenceContent = [];
      outsideFenceLines.push("");
      continue;
    }
    fenceContent.push(line);
    outsideFenceLines.push("");
  }

  const outside = outsideFenceLines
    .join("\n")
    .replace(/`[^`\n]*`/g, (m) => " ".repeat(m.length));
  for (const match of outside.matchAll(
    /<MermaidDiagram\b(?:[^>"'{}]|"[^"]*"|'[^']*'|\{[^}]*\})*\/?>/g,
  )) {
    const tag = match[0];
    const code = jsxAttr(tag, "code")?.trim();
    if (!code) continue;
    const line = outside.slice(0, match.index ?? 0).split("\n").length;
    blocks.push({
      line,
      code,
      meta: {
        title: jsxAttr(tag, "title")?.trim() || undefined,
        caption: jsxAttr(tag, "caption")?.trim() || undefined,
      },
    });
  }

  return blocks.sort((a, b) => a.line - b.line);
}

function stripMermaidHeaderAndComments(code: string): {
  header: string;
  bodyLines: string[];
} {
  let text = code.replace(/\r\n/g, "\n").trim();
  // Strip optional YAML frontmatter inside Mermaid block.
  text = text.replace(/^---\s*\n[\s\S]*?\n---\s*(?:\n|$)/, "");
  // Strip %%{...}%% directives.
  text = text.replace(/%%\{[\s\S]*?\}%%/g, "");
  const lines = text
    .split("\n")
    .map((raw) => raw.trim())
    .filter((line) => line.length > 0 && !line.startsWith("%%"));
  return {
    header: lines[0] ?? "",
    bodyLines: lines.slice(1),
  };
}

function cleanNodeToken(raw: string): { id: string; label?: string } | null {
  const token = raw
    .trim()
    .replace(/;$/, "")
    .replace(/:::[A-Za-z0-9_-]+$/, "")
    .trim();
  if (!token) return null;
  const shapeMatch =
    /^([A-Za-z0-9_.-]+)\s*(?:\[\[([\s\S]*?)\]\]|\[\(([\s\S]*?)\)\]|\[\/([\s\S]*?)[/\\]\]|\[\(([\s\S]*?)\)\]|\(\[([\s\S]*?)\]\)|\(\(([\s\S]*?)\)\)|\{\{([\s\S]*?)\}\}|\[([\s\S]*?)\]|\(([\s\S]*?)\)|\{([\s\S]*?)\}|>([\s\S]*?)\])/.exec(
      token,
    );
  if (shapeMatch) {
    const id = shapeMatch[1];
    const label = shapeMatch
      .slice(2)
      .find((value) => value !== undefined)
      ?.replace(/^"(.*)"$/, "$1")
      .replace(/<br\s*\/?>/gi, " ")
      .trim();
    return { id, label };
  }
  const bareMatch = /^([A-Za-z0-9_.-]+)$/.exec(token);
  if (bareMatch) return { id: bareMatch[1] };
  return null;
}

function analyzeFlowchart(
  header: string,
  bodyLines: string[],
): Omit<
  MermaidMetrics,
  "line" | "diagramType" | "hasTitle" | "hasCaption" | "warnings"
> {
  const headerDir = /\b(TB|TD|BT|RL|LR)\b/i.exec(header)?.[1]?.toUpperCase();
  const directions = new Set<string>(headerDir ? [headerDir] : []);
  const nodes = new Set<string>();
  const outEdges = new Map<string, number>();
  let edgeCount = 0;
  let nestingDepth = 0;
  let maxNestingDepth = 0;
  let maxLabelChars = 0;

  const trackLabel = (label: string | undefined) => {
    if (!label) return;
    const len = label.replace(/\s+/g, " ").trim().length;
    if (len > maxLabelChars) maxLabelChars = len;
  };

  const registerNode = (raw: string): string | null => {
    const parsed = cleanNodeToken(raw);
    if (!parsed) return null;
    if (
      /^(?:subgraph|end|direction|classDef|class|style|linkStyle|click)$/i.test(
        parsed.id,
      )
    ) {
      return null;
    }
    nodes.add(parsed.id);
    trackLabel(parsed.label);
    return parsed.id;
  };

  const EDGE_SPLIT =
    /\s*(?:<)?(?:--+>|-{3,}|-\.+-?>|-\.-|==+>|={3,}|--o|--x|o--o|x--x|~~~)(?:\|([^|]*)\|)?\s*/g;
  const DIRECTIVE_LINE =
    /^(?:classDef|class|style|linkStyle|click|accTitle|accDescr)\b/i;

  for (const line of bodyLines) {
    if (/^subgraph\b/i.test(line)) {
      nestingDepth++;
      if (nestingDepth > maxNestingDepth) maxNestingDepth = nestingDepth;
      const sgLabel =
        /^subgraph\s+[A-Za-z0-9_.-]+\s*\[([\s\S]+?)\]/.exec(line)?.[1] ??
        /^subgraph\s+"([^"]+)"/.exec(line)?.[1];
      trackLabel(sgLabel);
      continue;
    }
    if (/^end\s*;?$/i.test(line)) {
      nestingDepth = Math.max(0, nestingDepth - 1);
      continue;
    }
    const dirMatch = /^direction\s+(TB|TD|BT|RL|LR)\b/i.exec(line);
    if (dirMatch) {
      directions.add(dirMatch[1].toUpperCase());
      continue;
    }
    if (DIRECTIVE_LINE.test(line)) continue;

    // Extract inline edge labels of form -- "label" --> / -- label -->.
    let normalized = line.replace(
      /--\s+(?:"([^"]*)"|([^-=<>|][^->]*?))\s+-->/g,
      (_, q: string | undefined, u: string | undefined) => {
        trackLabel(q ?? u);
        return " -->|x| ";
      },
    );
    normalized = normalized.replace(/;\s*$/, "");

    EDGE_SPLIT.lastIndex = 0;
    const matches = [...normalized.matchAll(EDGE_SPLIT)];
    if (!matches.length) {
      for (const part of normalized.split("&")) registerNode(part);
      continue;
    }

    const segments: string[] = [];
    let cursor = 0;
    for (const match of matches) {
      segments.push(normalized.slice(cursor, match.index));
      if (match[1] && match[1] !== "x") trackLabel(match[1]);
      cursor = (match.index ?? 0) + match[0].length;
    }
    segments.push(normalized.slice(cursor));

    const segmentIds = segments.map((segment) =>
      segment
        .split("&")
        .map(registerNode)
        .filter((id): id is string => id !== null),
    );
    for (let i = 0; i < segmentIds.length - 1; i++) {
      const sources = segmentIds[i];
      const targets = segmentIds[i + 1];
      if (!sources.length || !targets.length) continue;
      for (const src of sources) {
        for (const dst of targets) {
          edgeCount++;
          outEdges.set(src, (outEdges.get(src) ?? 0) + 1);
          void dst;
        }
      }
    }
  }

  const nodeCount = nodes.size;
  const density =
    nodeCount > 1
      ? Number((edgeCount / (nodeCount * (nodeCount - 1))).toFixed(3))
      : 0;
  const cyclomaticComplexity = Math.max(1, edgeCount - nodeCount + 2);
  const maxFanOut = Math.max(0, ...outEdges.values());
  const normalizedDirs = new Set(
    [...directions].map((d) => (d === "TD" ? "TB" : d)),
  );

  return {
    direction: headerDir,
    hasMixedDirection: normalizedDirs.size > 1,
    nodeCount,
    edgeCount,
    density,
    cyclomaticComplexity,
    maxNestingDepth,
    maxFanOut,
    maxLabelChars,
  };
}

function analyzeSequence(
  bodyLines: string[],
): Omit<
  MermaidMetrics,
  "line" | "diagramType" | "hasTitle" | "hasCaption" | "warnings"
> {
  const nodes = new Set<string>();
  const outEdges = new Map<string, number>();
  let edgeCount = 0;
  let nestingDepth = 0;
  let maxNestingDepth = 0;
  let maxLabelChars = 0;

  for (const line of bodyLines) {
    const actor =
      /^(?:participant|actor)\s+([A-Za-z0-9_.-]+)(?:\s+as\s+(.+))?/i.exec(line);
    if (actor) {
      nodes.add(actor[1]);
      if (actor[2])
        maxLabelChars = Math.max(maxLabelChars, actor[2].trim().length);
      continue;
    }
    if (/^(?:alt|opt|loop|par|critical|break|rect)\b/i.test(line)) {
      nestingDepth++;
      maxNestingDepth = Math.max(maxNestingDepth, nestingDepth);
      continue;
    }
    if (/^end$/i.test(line)) {
      nestingDepth = Math.max(0, nestingDepth - 1);
      continue;
    }
    const msg =
      /^([A-Za-z0-9_.-]+?)\s*(?:-->>|->>|-->|->|--x|-x|--\)|-\))\s*[+-]?([A-Za-z0-9_.-]+)\s*:\s*(.*)$/.exec(
        line,
      );
    if (msg) {
      nodes.add(msg[1]);
      nodes.add(msg[2]);
      edgeCount++;
      outEdges.set(msg[1], (outEdges.get(msg[1]) ?? 0) + 1);
      maxLabelChars = Math.max(maxLabelChars, msg[3].trim().length);
    }
  }

  const nodeCount = nodes.size;
  const density =
    nodeCount > 1
      ? Number((edgeCount / (nodeCount * (nodeCount - 1))).toFixed(3))
      : 0;
  return {
    hasMixedDirection: false,
    nodeCount,
    edgeCount,
    density,
    cyclomaticComplexity: Math.max(1, edgeCount - nodeCount + 2),
    maxNestingDepth,
    maxFanOut: Math.max(0, ...outEdges.values()),
    maxLabelChars,
  };
}

function analyzeStateOrEntity(
  bodyLines: string[],
  kind: "state" | "class" | "er",
): Omit<
  MermaidMetrics,
  "line" | "diagramType" | "hasTitle" | "hasCaption" | "warnings"
> {
  const nodes = new Set<string>();
  const outEdges = new Map<string, number>();
  let edgeCount = 0;
  let nestingDepth = 0;
  let maxNestingDepth = 0;
  let maxLabelChars = 0;

  for (const line of bodyLines) {
    if (line.endsWith("{")) {
      nestingDepth++;
      maxNestingDepth = Math.max(maxNestingDepth, nestingDepth);
      const decl = /^(?:state|class)\s+([A-Za-z0-9_.-]+)/i.exec(line);
      if (decl) nodes.add(decl[1]);
      else if (kind === "er") {
        const erEntity = /^([A-Za-z0-9_.-]+)\s*\{$/.exec(line);
        if (erEntity) nodes.add(erEntity[1]);
      }
      continue;
    }
    if (line === "}") {
      nestingDepth = Math.max(0, nestingDepth - 1);
      continue;
    }
    if (kind === "state") {
      const trans =
        /^(\[\*\]|[A-Za-z0-9_.-]+)\s*-->\s*(\[\*\]|[A-Za-z0-9_.-]+)(?:\s*:\s*(.*))?$/.exec(
          line,
        );
      if (trans) {
        if (trans[1] !== "[*]") nodes.add(trans[1]);
        if (trans[2] !== "[*]") nodes.add(trans[2]);
        edgeCount++;
        outEdges.set(trans[1], (outEdges.get(trans[1]) ?? 0) + 1);
        if (trans[3])
          maxLabelChars = Math.max(maxLabelChars, trans[3].trim().length);
      }
    } else if (kind === "class") {
      const rel =
        /^([A-Za-z0-9_.-]+)\s+(?:<\|--|--\|>|\*--|--\*|o--|--o|-->|<--|\.\.>|\.\.\|>|--|\.\.)\s+([A-Za-z0-9_.-]+)(?:\s*:\s*(.*))?$/.exec(
          line,
        );
      if (rel) {
        nodes.add(rel[1]);
        nodes.add(rel[2]);
        edgeCount++;
        outEdges.set(rel[1], (outEdges.get(rel[1]) ?? 0) + 1);
        if (rel[3])
          maxLabelChars = Math.max(maxLabelChars, rel[3].trim().length);
      }
    } else {
      const erRel =
        /^([A-Za-z0-9_.-]+)\s+[|}o{]+--[|}o{]+\s+([A-Za-z0-9_.-]+)(?:\s*:\s*(.*))?$/.exec(
          line,
        );
      if (erRel) {
        nodes.add(erRel[1]);
        nodes.add(erRel[2]);
        edgeCount++;
        outEdges.set(erRel[1], (outEdges.get(erRel[1]) ?? 0) + 1);
        if (erRel[3]) {
          maxLabelChars = Math.max(
            maxLabelChars,
            erRel[3].replace(/^"|"$/g, "").trim().length,
          );
        }
      }
    }
  }

  const nodeCount = nodes.size;
  const density =
    nodeCount > 1
      ? Number((edgeCount / (nodeCount * (nodeCount - 1))).toFixed(3))
      : 0;
  return {
    hasMixedDirection: false,
    nodeCount,
    edgeCount,
    density,
    cyclomaticComplexity: Math.max(1, edgeCount - nodeCount + 2),
    maxNestingDepth,
    maxFanOut: Math.max(0, ...outEdges.values()),
    maxLabelChars,
  };
}

export function analyzeMermaidDiagram(
  code: string,
  meta: MermaidMeta = {},
  line = 1,
): MermaidMetrics {
  const { header, bodyLines } = stripMermaidHeaderAndComments(code);
  const diagramType = header.split(/[\s;:]/, 1)[0]?.toLowerCase() || "unknown";
  let stats: Omit<
    MermaidMetrics,
    "line" | "diagramType" | "hasTitle" | "hasCaption" | "warnings"
  >;

  if (/^(?:flowchart(?:-v2|-elk)?|graph)$/.test(diagramType)) {
    stats = analyzeFlowchart(header, bodyLines);
  } else if (diagramType === "sequencediagram") {
    stats = analyzeSequence(bodyLines);
  } else if (/^statediagram(?:-v2)?$/.test(diagramType)) {
    stats = analyzeStateOrEntity(bodyLines, "state");
  } else if (/^classdiagram(?:-v2)?$/.test(diagramType)) {
    stats = analyzeStateOrEntity(bodyLines, "class");
  } else if (diagramType === "erdiagram") {
    stats = analyzeStateOrEntity(bodyLines, "er");
  } else {
    stats = {
      hasMixedDirection: false,
      nodeCount: bodyLines.length,
      edgeCount: 0,
      density: 0,
      cyclomaticComplexity: 1,
      maxNestingDepth: 0,
      maxFanOut: 0,
      maxLabelChars: Math.max(0, ...bodyLines.map((l) => l.length)),
    };
  }

  const hasTitle = Boolean(meta.title?.trim());
  const hasCaption = Boolean(meta.caption?.trim());
  const warnings: string[] = [];

  if (stats.nodeCount > MERMAID_THRESHOLDS.maxNodes) {
    warnings.push(
      `nodeCount=${stats.nodeCount} exceeds ${MERMAID_THRESHOLDS.maxNodes}; consider splitting the diagram`,
    );
  }
  if (stats.edgeCount > MERMAID_THRESHOLDS.maxEdges) {
    warnings.push(
      `edgeCount=${stats.edgeCount} exceeds ${MERMAID_THRESHOLDS.maxEdges}; consider grouping or splitting paths`,
    );
  }
  if (
    stats.nodeCount >= MERMAID_THRESHOLDS.minNodesForDensity &&
    stats.density > MERMAID_THRESHOLDS.maxDensity
  ) {
    warnings.push(
      `density=${stats.density} exceeds ${MERMAID_THRESHOLDS.maxDensity}; graph may appear cluttered`,
    );
  }
  if (stats.cyclomaticComplexity > MERMAID_THRESHOLDS.maxCyclomaticComplexity) {
    warnings.push(
      `cyclomaticComplexity=${stats.cyclomaticComplexity} exceeds ${MERMAID_THRESHOLDS.maxCyclomaticComplexity}`,
    );
  }
  if (stats.maxNestingDepth > MERMAID_THRESHOLDS.maxNestingDepth) {
    warnings.push(
      `maxNestingDepth=${stats.maxNestingDepth} exceeds ${MERMAID_THRESHOLDS.maxNestingDepth}`,
    );
  }
  if (stats.maxFanOut > MERMAID_THRESHOLDS.maxFanOut) {
    warnings.push(
      `maxFanOut=${stats.maxFanOut} exceeds ${MERMAID_THRESHOLDS.maxFanOut}`,
    );
  }
  if (stats.maxLabelChars > MERMAID_THRESHOLDS.maxLabelChars) {
    warnings.push(
      `maxLabelChars=${stats.maxLabelChars} exceeds ${MERMAID_THRESHOLDS.maxLabelChars}; move verbose text to caption or prose`,
    );
  }
  if (stats.hasMixedDirection) {
    warnings.push("mixed layout directions inside subgraphs");
  }
  if (!hasTitle && !hasCaption) {
    warnings.push("missing both title and caption metadata");
  }

  return {
    line,
    diagramType,
    ...stats,
    hasTitle,
    hasCaption,
    warnings,
  };
}

export function extractArticleMermaidMetrics(source: string): MermaidMetrics[] {
  return extractMermaidBlocks(source).map((block) =>
    analyzeMermaidDiagram(block.code, block.meta, block.line),
  );
}

export async function inspectStaticImageMetrics(
  filePath: string,
  src: string,
): Promise<StaticImageMetrics> {
  const buffer = await readFile(filePath);
  const bytes = buffer.length;
  const warnings: string[] = [];
  let width: number | undefined;
  let height: number | undefined;
  let type = filePath.toLowerCase().endsWith(".svg") ? "svg" : "unknown";

  try {
    const dim = imageSize(buffer);
    if (dim.width) width = dim.width;
    if (dim.height) height = dim.height;
    if (dim.type) type = dim.type;
  } catch {
    // Non-decodable or minimal fixture assets still get byte-size reporting.
  }

  const aspectRatio =
    width && height ? Number((width / height).toFixed(2)) : undefined;
  if (
    aspectRatio !== undefined &&
    (aspectRatio > IMAGE_THRESHOLDS.maxAspectRatio ||
      aspectRatio < IMAGE_THRESHOLDS.minAspectRatio)
  ) {
    warnings.push(
      `aspectRatio=${aspectRatio} is extreme (expected ${IMAGE_THRESHOLDS.minAspectRatio}-${IMAGE_THRESHOLDS.maxAspectRatio})`,
    );
  }

  if (type === "svg" || filePath.toLowerCase().endsWith(".svg")) {
    const svgText = buffer.toString("utf8");
    const svgElementCount = (
      svgText.match(
        /<(?:rect|circle|ellipse|polygon|polyline|path|line|text|use)\b/gi,
      ) ?? []
    ).length;
    const svgTextCount = (svgText.match(/<text\b/gi) ?? []).length;
    const fontSizes = [
      ...svgText.matchAll(/font-size\s*[:=]\s*["']?([\d.]+)(?:px)?/gi),
    ]
      .map((m) => Number(m[1]))
      .filter((v) => Number.isFinite(v) && v > 0);
    const minFontSizePx = fontSizes.length ? Math.min(...fontSizes) : undefined;

    if (svgElementCount > IMAGE_THRESHOLDS.maxSvgElements) {
      warnings.push(
        `svgElementCount=${svgElementCount} exceeds ${IMAGE_THRESHOLDS.maxSvgElements}`,
      );
    }
    if (svgTextCount > IMAGE_THRESHOLDS.maxSvgTextNodes) {
      warnings.push(
        `svgTextCount=${svgTextCount} exceeds ${IMAGE_THRESHOLDS.maxSvgTextNodes}`,
      );
    }
    if (
      minFontSizePx !== undefined &&
      minFontSizePx < IMAGE_THRESHOLDS.minSvgFontSizePx
    ) {
      warnings.push(
        `minFontSizePx=${minFontSizePx} is below ${IMAGE_THRESHOLDS.minSvgFontSizePx}px`,
      );
    }
    if (bytes > IMAGE_THRESHOLDS.maxSvgBytes) {
      warnings.push(
        `bytes=${bytes} exceeds ${IMAGE_THRESHOLDS.maxSvgBytes} for SVG`,
      );
    }

    return {
      src,
      type: "svg",
      width,
      height,
      bytes,
      aspectRatio,
      svgElementCount,
      svgTextCount,
      minFontSizePx,
      warnings,
    };
  }

  if (bytes > IMAGE_THRESHOLDS.maxRasterBytes) {
    warnings.push(
      `bytes=${bytes} exceeds ${IMAGE_THRESHOLDS.maxRasterBytes} for raster image`,
    );
  }
  if (width !== undefined && width < IMAGE_THRESHOLDS.minRasterWidth) {
    warnings.push(
      `width=${width} is below ${IMAGE_THRESHOLDS.minRasterWidth}px`,
    );
  }

  return { src, type, width, height, bytes, aspectRatio, warnings };
}

export async function inspectArticleFigureMetrics(
  source: string,
  articlePath: string,
  publicRoot = "public",
): Promise<ArticleFigureMetrics> {
  const mermaidDiagrams = extractArticleMermaidMetrics(source);
  const refs = extractArticleImages(source);
  const staticImages: StaticImageMetrics[] = [];
  const seen = new Set<string>();

  for (const ref of refs) {
    const pathname = decodeURIComponent(ref.src.split(/[?#]/, 1)[0]);
    if (seen.has(pathname)) continue;
    seen.add(pathname);
    staticImages.push(
      await inspectStaticImageMetrics(join(publicRoot, pathname), ref.src),
    );
  }

  const warnings: string[] = [];
  for (const diagram of mermaidDiagrams) {
    for (const warning of diagram.warnings) {
      warnings.push(
        `${articlePath}:${diagram.line}: Mermaid (${diagram.diagramType}) ${warning}`,
      );
    }
  }
  for (const image of staticImages) {
    for (const warning of image.warnings) {
      warnings.push(
        `${articlePath}: image ${JSON.stringify(image.src)} ${warning}`,
      );
    }
  }

  return { mermaidDiagrams, staticImages, warnings };
}
