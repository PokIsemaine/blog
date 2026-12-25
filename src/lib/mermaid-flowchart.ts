import { parseMermaid, type MermaidGraph } from "beautiful-mermaid";
import type { ElkExtendedEdge, ElkNode, LayoutOptions } from "elkjs";
import ELKBundled from "elkjs/lib/elk.bundled.js";

type Direction = MermaidGraph["direction"];
type MermaidNode =
  MermaidGraph["nodes"] extends Map<string, infer V> ? V : never;
type MermaidEdge = MermaidGraph["edges"][number];
type MermaidSubgraph = MermaidGraph["subgraphs"][number];
type NodeShape = MermaidNode["shape"];
type EdgeStyle = MermaidEdge["style"];

type Point = { x: number; y: number };

type PositionedNode = {
  id: string;
  label: string;
  shape: NodeShape;
  x: number;
  y: number;
  width: number;
  height: number;
  inlineStyle?: Record<string, string>;
};

type PositionedEdge = {
  source: string;
  target: string;
  label?: string;
  style: EdgeStyle;
  hasArrowStart: boolean;
  hasArrowEnd: boolean;
  points: Point[];
  labelPosition?: Point;
  inlineStyle?: Record<string, string>;
};

type PositionedGroup = {
  id: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  children: PositionedGroup[];
};

type PositionedGraph = {
  width: number;
  height: number;
  nodes: PositionedNode[];
  edges: PositionedEdge[];
  groups: PositionedGroup[];
};

type RawFakeWorker = {
  postMessage(msg: unknown): void;
  onmessage: ((e: { data: Record<string, unknown> }) => void) | null;
  dispatcher: {
    saveDispatch(msg: { data: Record<string, unknown> }): void;
  };
};

type ElkGraphNode = ElkNode & {
  children?: ElkGraphNode[];
  edges?: ElkExtendedEdge[];
  ports?: Array<{ id: string }>;
};

type SubgraphPort = {
  portId: string;
  edgeIndex: number;
  direction: "incoming" | "outgoing";
  internalNodeId: string;
};

type EdgeSegment = {
  points: Point[];
  labelPosition?: Point;
};

type MarginInfo = {
  leftX: number;
  rightX: number;
};

const FONT_SIZES = {
  nodeLabel: 13,
  edgeLabel: 11,
  groupHeader: 12,
} as const;

const FONT_WEIGHTS = {
  nodeLabel: 500,
  edgeLabel: 400,
  groupHeader: 600,
} as const;

const NODE_PADDING = {
  horizontal: 14,
  vertical: 8,
} as const;

const STROKE_WIDTHS = {
  outerBox: 1,
  innerBox: 0.75,
  connector: 1,
} as const;

const ARROW_HEAD = {
  width: 8,
  height: 5,
} as const;

const EDGE_LABEL_PAD_X = 8;
const EDGE_LABEL_PAD_Y = 5;
const CANVAS_PAD = 16;
const GROUP_HEADER_HEIGHT = FONT_SIZES.groupHeader + 16;
const LINE_HEIGHT_RATIO = 1.3;

const NARROW_CHARS = new Set([
  "i",
  "l",
  "t",
  "f",
  "j",
  "I",
  "1",
  "!",
  "|",
  ".",
  ",",
  ":",
  ";",
  "'",
]);
const WIDE_CHARS = new Set(["W", "M", "w", "m", "@", "%"]);
const SEMI_NARROW_PUNCT = new Set([
  "(",
  ")",
  "[",
  "]",
  "{",
  "}",
  "/",
  "\\",
  "-",
  '"',
  "`",
]);
const EMOJI_REGEX = /\p{Emoji_Presentation}|\p{Extended_Pictographic}/u;
const FORMAT_TAG_REGEX = /<(\/)?(?:(b|strong)|(i|em)|(u)|(s|del))\s*>/gi;
const HAS_FORMAT_TAGS = /<\/?(?:b|strong|i|em|u|s|del)\s*>/i;

let elkInstance: unknown = null;
let rawWorker: RawFakeWorker | null = null;

function ensureElk(): void {
  if (elkInstance) return;

  const pending: Array<() => void> = [];
  const origSetTimeout = globalThis.setTimeout;
  const g = globalThis as Record<string, unknown>;
  const hadSelf = "self" in g;
  const origSelf = g.self;

  try {
    globalThis.setTimeout = ((fn: () => void, delay?: number) => {
      if (delay === 0) {
        pending.push(fn);
        return 0;
      }
      return origSetTimeout(fn, delay);
    }) as typeof setTimeout;

    if (hadSelf && typeof g.document === "undefined") {
      delete g.self;
    }

    elkInstance = new ELKBundled();
  } finally {
    if (hadSelf) g.self = origSelf;
    globalThis.setTimeout = origSetTimeout;
  }

  for (const fn of pending) fn();
  rawWorker = (elkInstance as { worker: { worker: RawFakeWorker } }).worker
    .worker;
}

function elkLayoutSync(graph: ElkNode): ElkNode {
  ensureElk();
  const worker = rawWorker!;
  let result: ElkNode | undefined;
  let error: unknown;

  const origOnmessage = worker.onmessage;
  try {
    worker.onmessage = (answer: { data: Record<string, unknown> }) => {
      if (answer.data.error) {
        error = answer.data.error;
      } else {
        result = answer.data.data as ElkNode;
      }
    };
    worker.dispatcher.saveDispatch({
      data: { id: 0, cmd: "layout", graph },
    });
  } finally {
    worker.onmessage = origOnmessage;
  }

  if (error) throw error;
  if (!result) throw new Error("ELK layout did not return synchronously");
  return result;
}

function isCombiningMark(code: number): boolean {
  return (
    (code >= 0x0300 && code <= 0x036f) ||
    (code >= 0x1ab0 && code <= 0x1aff) ||
    (code >= 0x1dc0 && code <= 0x1dff) ||
    (code >= 0x20d0 && code <= 0x20ff) ||
    (code >= 0xfe20 && code <= 0xfe2f)
  );
}

function isFullwidth(code: number): boolean {
  return (
    (code >= 0x1100 && code <= 0x115f) ||
    (code >= 0x2e80 && code <= 0x2eff) ||
    (code >= 0x2f00 && code <= 0x2fdf) ||
    (code >= 0x3000 && code <= 0x303f) ||
    (code >= 0x3040 && code <= 0x309f) ||
    (code >= 0x30a0 && code <= 0x30ff) ||
    (code >= 0x3100 && code <= 0x312f) ||
    (code >= 0x3130 && code <= 0x318f) ||
    (code >= 0x3190 && code <= 0x31ff) ||
    (code >= 0x3200 && code <= 0x33ff) ||
    (code >= 0x3400 && code <= 0x4dbf) ||
    (code >= 0x4e00 && code <= 0x9fff) ||
    (code >= 0xac00 && code <= 0xd7af) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6) ||
    code >= 0x20000
  );
}

function measureTextWidth(
  text: string,
  fontSize: number,
  fontWeight: number,
): number {
  let width = 0;
  for (const char of text) {
    const code = char.codePointAt(0);
    if (code === undefined || isCombiningMark(code)) continue;
    if (isFullwidth(code) || EMOJI_REGEX.test(char)) {
      width += 1.04 * fontSize;
    } else if (char === " ") {
      width += 0.3 * fontSize;
    } else if (NARROW_CHARS.has(char)) {
      width += 0.36 * fontSize;
    } else if (SEMI_NARROW_PUNCT.has(char)) {
      width += 0.43 * fontSize;
    } else if (WIDE_CHARS.has(char)) {
      width += 0.8 * fontSize;
    } else if (code >= 65 && code <= 90) {
      width += 0.66 * fontSize;
    } else {
      width += 0.56 * fontSize;
    }
  }
  const weightScale = fontWeight >= 500 ? 1.03 : 1.0;
  return width * weightScale + fontSize * 0.2;
}

function measureMultilineText(
  text: string,
  fontSize: number,
  fontWeight: number,
): { width: number; height: number; lines: string[]; lineHeight: number } {
  const lines = text.split("\n");
  const lineHeight = fontSize * LINE_HEIGHT_RATIO;
  let maxWidth = 0;
  for (const line of lines) {
    const plain = line.replace(/<\/?(?:b|strong|i|em|u|s|del)\s*>/gi, "");
    maxWidth = Math.max(
      maxWidth,
      measureTextWidth(plain, fontSize, fontWeight),
    );
  }
  return {
    width: maxWidth,
    height: lines.length * lineHeight,
    lines,
    lineHeight,
  };
}

function directionToElk(dir: Direction): string {
  switch (dir) {
    case "LR":
      return "RIGHT";
    case "RL":
      return "LEFT";
    case "BT":
      return "UP";
    case "TD":
    case "TB":
    default:
      return "DOWN";
  }
}

function estimateNodeSize(
  label: string,
  shape: NodeShape,
): { width: number; height: number } {
  if (shape === "state-start" || shape === "state-end") {
    return { width: 28, height: 28 };
  }

  const metrics = measureMultilineText(
    label,
    FONT_SIZES.nodeLabel,
    FONT_WEIGHTS.nodeLabel,
  );
  let width = Math.max(60, metrics.width + NODE_PADDING.horizontal * 2);
  let height = Math.max(36, metrics.height + NODE_PADDING.vertical * 2);

  if (shape === "diamond") {
    const dw = Math.max(width + 24, Math.ceil(metrics.width * 1.45) + 28);
    const dh = Math.max(
      height + 24,
      Math.ceil(metrics.height / (1 - metrics.width / dw)) + 24,
    );
    return { width: dw, height: dh };
  }

  if (shape === "circle" || shape === "doublecircle") {
    const diameter = Math.ceil(Math.sqrt(width * width + height * height)) + 8;
    const size = shape === "doublecircle" ? diameter + 12 : diameter;
    return { width: size, height: size };
  }

  if (
    shape === "hexagon" ||
    shape === "trapezoid" ||
    shape === "trapezoid-alt"
  ) {
    width += NODE_PADDING.horizontal * 2;
  } else if (shape === "asymmetric") {
    width += 12;
  } else if (shape === "cylinder") {
    height += 14;
  }

  return { width, height };
}

function findDfsBackEdges(graph: MermaidGraph): Set<number> {
  const adjacency = new Map<string, Array<{ target: string; index: number }>>();
  const inDegree = new Map<string, number>();

  for (const id of graph.nodes.keys()) {
    adjacency.set(id, []);
    inDegree.set(id, 0);
  }

  graph.edges.forEach((edge, index) => {
    if (edge.source === edge.target) return;
    if (!adjacency.has(edge.source)) {
      adjacency.set(edge.source, []);
      inDegree.set(edge.source, 0);
    }
    if (!inDegree.has(edge.target)) {
      inDegree.set(edge.target, 0);
    }
    adjacency.get(edge.source)!.push({ target: edge.target, index });
    inDegree.set(edge.target, (inDegree.get(edge.target) ?? 0) + 1);
  });

  const declarationOrder = [...adjacency.keys()];
  const orderedRoots = [
    ...declarationOrder.filter((id) => (inDegree.get(id) ?? 0) === 0),
    ...declarationOrder.filter((id) => (inDegree.get(id) ?? 0) > 0),
  ];

  // 0 = unvisited, 1 = on recursion stack, 2 = completed
  const state = new Map<string, number>();
  const backEdges = new Set<number>();

  function dfs(nodeId: string): void {
    state.set(nodeId, 1);
    for (const { target, index } of adjacency.get(nodeId) ?? []) {
      const targetState = state.get(target) ?? 0;
      if (targetState === 1) {
        backEdges.add(index);
      } else if (targetState === 0) {
        dfs(target);
      }
    }
    state.set(nodeId, 2);
  }

  for (const id of orderedRoots) {
    if ((state.get(id) ?? 0) === 0) {
      dfs(id);
    }
  }

  return backEdges;
}

function hasAnyDirectionOverride(subgraphs: MermaidSubgraph[]): boolean {
  return subgraphs.some(
    (sg) => sg.direction !== undefined || hasAnyDirectionOverride(sg.children),
  );
}

function collectSubgraphNodeIds(
  sg: MermaidSubgraph,
  nodeIds: Set<string>,
  subgraphIds: Set<string>,
): void {
  subgraphIds.add(sg.id);
  for (const id of sg.nodeIds) nodeIds.add(id);
  for (const child of sg.children) {
    collectSubgraphNodeIds(child, nodeIds, subgraphIds);
  }
}

function buildNodeToSubgraphMap(
  subgraphs: MermaidSubgraph[],
): Map<string, string> {
  const map = new Map<string, string>();
  function visit(sg: MermaidSubgraph): void {
    for (const nodeId of sg.nodeIds) map.set(nodeId, sg.id);
    for (const child of sg.children) visit(child);
  }
  for (const sg of subgraphs) visit(sg);
  return map;
}

function createElkEdgeLabel(label: string) {
  const metrics = measureMultilineText(
    label,
    FONT_SIZES.edgeLabel,
    FONT_WEIGHTS.edgeLabel,
  );
  return {
    text: label,
    width: metrics.width + EDGE_LABEL_PAD_X * 2,
    height: metrics.height + EDGE_LABEL_PAD_Y * 2,
    layoutOptions: {
      "elk.edgeLabels.inline": "true",
      "elk.edgeLabels.placement": "CENTER",
    },
  };
}

function subgraphToElk(
  sg: MermaidSubgraph,
  graph: MermaidGraph,
  edgesBySubgraph: Map<
    string | null,
    Array<{ index: number; source: string; target: string; edge: MermaidEdge }>
  >,
  subgraphPorts: Map<string, SubgraphPort[]>,
): ElkGraphNode {
  // Do NOT set elk.layered.cycleBreaking.strategy on child subgraphs:
  // elkjs@0.11.1 throws under INCLUDE_CHILDREN when cycleBreaking is set on children.
  const layoutOptions: LayoutOptions = {
    "elk.algorithm": "layered",
    "elk.padding": "[top=40,left=14,bottom=14,right=14]",
    "elk.edgeRouting": "ORTHOGONAL",
    "elk.contentAlignment": "H_CENTER V_CENTER",
    "elk.spacing.nodeNode": "20",
    "elk.layered.spacing.nodeNodeBetweenLayers": "28",
    "elk.spacing.edgeEdge": "10",
    "elk.spacing.edgeLabel": "8",
    "elk.spacing.labelLabel": "12",
    "elk.spacing.labelNode": "8",
    "elk.layered.spacing.edgeEdgeBetweenLayers": "10",
    "elk.layered.spacing.edgeNodeBetweenLayers": "10",
    "elk.layered.nodePlacement.bk.fixedAlignment": "BALANCED",
  };
  if (sg.direction) {
    layoutOptions["elk.direction"] = directionToElk(sg.direction);
  }

  const elkNode: ElkGraphNode = {
    id: sg.id,
    layoutOptions,
    labels: sg.label ? [{ text: sg.label }] : undefined,
    children: [],
    edges: [],
  };

  const ports = subgraphPorts.get(sg.id) ?? [];
  if (ports.length > 0) {
    elkNode.ports = ports.map((p) => ({ id: p.portId }));
  }

  for (const nodeId of sg.nodeIds) {
    const node = graph.nodes.get(nodeId);
    if (!node) continue;
    const size = estimateNodeSize(node.label, node.shape);
    elkNode.children!.push({
      id: nodeId,
      width: size.width,
      height: size.height,
      labels: [{ text: node.label }],
    });
  }

  for (const child of sg.children) {
    elkNode.children!.push(
      subgraphToElk(child, graph, edgesBySubgraph, subgraphPorts),
    );
  }

  for (const { index, source, target, edge } of edgesBySubgraph.get(sg.id) ??
    []) {
    const elkEdge: ElkExtendedEdge = {
      id: `e${index}`,
      sources: [source],
      targets: [target],
    };
    if (edge.label) {
      elkEdge.labels = [createElkEdgeLabel(edge.label)];
    }
    elkNode.edges!.push(elkEdge);
  }

  for (const port of ports) {
    const id = `e${port.edgeIndex}_internal`;
    elkNode.edges!.push(
      port.direction === "incoming"
        ? { id, sources: [port.portId], targets: [port.internalNodeId] }
        : { id, sources: [port.internalNodeId], targets: [port.portId] },
    );
  }

  return elkNode;
}

function mermaidToElk(
  graph: MermaidGraph,
  backEdges: Set<number>,
): ElkGraphNode {
  const subgraphNodeIds = new Set<string>();
  const subgraphIds = new Set<string>();
  for (const sg of graph.subgraphs) {
    collectSubgraphNodeIds(sg, subgraphNodeIds, subgraphIds);
  }

  const nodeToSubgraph = buildNodeToSubgraphMap(graph.subgraphs);
  const edgesBySubgraph = new Map<
    string | null,
    Array<{ index: number; source: string; target: string; edge: MermaidEdge }>
  >();
  edgesBySubgraph.set(null, []);

  const crossHierarchyEdges: Array<{
    index: number;
    source: string;
    target: string;
    edge: MermaidEdge;
    sourceSubgraph: string | undefined;
    targetSubgraph: string | undefined;
  }> = [];

  graph.edges.forEach((edge, index) => {
    const reversed = backEdges.has(index);
    const source = reversed ? edge.target : edge.source;
    const target = reversed ? edge.source : edge.target;
    const sourceSubgraph = nodeToSubgraph.get(source);
    const targetSubgraph = nodeToSubgraph.get(target);

    if (sourceSubgraph && sourceSubgraph === targetSubgraph) {
      if (!edgesBySubgraph.has(sourceSubgraph)) {
        edgesBySubgraph.set(sourceSubgraph, []);
      }
      edgesBySubgraph
        .get(sourceSubgraph)!
        .push({ index, source, target, edge });
    } else if (!sourceSubgraph && !targetSubgraph) {
      edgesBySubgraph.get(null)!.push({ index, source, target, edge });
    } else {
      crossHierarchyEdges.push({
        index,
        source,
        target,
        edge,
        sourceSubgraph,
        targetSubgraph,
      });
    }
  });

  const hasDirectionOverride = hasAnyDirectionOverride(graph.subgraphs);
  const subgraphPorts = new Map<string, SubgraphPort[]>();

  if (hasDirectionOverride) {
    for (const item of crossHierarchyEdges) {
      if (item.sourceSubgraph) {
        if (!subgraphPorts.has(item.sourceSubgraph)) {
          subgraphPorts.set(item.sourceSubgraph, []);
        }
        subgraphPorts.get(item.sourceSubgraph)!.push({
          portId: `${item.sourceSubgraph}_out_${item.index}`,
          edgeIndex: item.index,
          direction: "outgoing",
          internalNodeId: item.source,
        });
      }
      if (item.targetSubgraph) {
        if (!subgraphPorts.has(item.targetSubgraph)) {
          subgraphPorts.set(item.targetSubgraph, []);
        }
        subgraphPorts.get(item.targetSubgraph)!.push({
          portId: `${item.targetSubgraph}_in_${item.index}`,
          edgeIndex: item.index,
          direction: "incoming",
          internalNodeId: item.target,
        });
      }
    }
  }

  const elkGraph: ElkGraphNode = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": directionToElk(graph.direction),
      "elk.spacing.nodeNode": "20",
      "elk.layered.spacing.nodeNodeBetweenLayers": "28",
      "elk.spacing.edgeEdge": "10",
      "elk.spacing.edgeLabel": "8",
      "elk.spacing.labelLabel": "12",
      "elk.spacing.labelNode": "8",
      "elk.layered.spacing.edgeEdgeBetweenLayers": "10",
      "elk.layered.spacing.edgeNodeBetweenLayers": "10",
      "elk.padding": `[top=${CANVAS_PAD},left=${CANVAS_PAD},bottom=${CANVAS_PAD},right=${CANVAS_PAD}]`,
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.layered.cycleBreaking.strategy": "DEPTH_FIRST",
      "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
      "elk.layered.nodePlacement.bk.fixedAlignment": "BALANCED",
      "elk.layered.compaction.postCompaction.strategy":
        "LEFT_RIGHT_CONSTRAINT_LOCKING",
      "elk.contentAlignment": "H_CENTER V_CENTER",
      "elk.layered.thoroughness": "3",
      "elk.layered.wrapping.strategy": "OFF",
      "elk.hierarchyHandling": hasDirectionOverride
        ? "SEPARATE"
        : "INCLUDE_CHILDREN",
    },
    children: [],
    edges: [],
  };

  for (const [id, node] of graph.nodes) {
    if (subgraphNodeIds.has(id) || subgraphIds.has(id)) continue;
    const size = estimateNodeSize(node.label, node.shape);
    elkGraph.children!.push({
      id,
      width: size.width,
      height: size.height,
      labels: [{ text: node.label }],
    });
  }

  for (const sg of graph.subgraphs) {
    elkGraph.children!.push(
      subgraphToElk(sg, graph, edgesBySubgraph, subgraphPorts),
    );
  }

  for (const { index, source, target, edge } of edgesBySubgraph.get(null)!) {
    const elkEdge: ElkExtendedEdge = {
      id: `e${index}`,
      sources: [source],
      targets: [target],
    };
    if (edge.label) {
      elkEdge.labels = [createElkEdgeLabel(edge.label)];
    }
    elkGraph.edges!.push(elkEdge);
  }

  for (const item of crossHierarchyEdges) {
    const elkEdge: ElkExtendedEdge = {
      id: `e${item.index}`,
      sources:
        hasDirectionOverride && item.sourceSubgraph
          ? [`${item.sourceSubgraph}_out_${item.index}`]
          : [item.source],
      targets:
        hasDirectionOverride && item.targetSubgraph
          ? [`${item.targetSubgraph}_in_${item.index}`]
          : [item.target],
    };
    if (item.edge.label) {
      elkEdge.labels = [createElkEdgeLabel(item.edge.label)];
    }
    elkGraph.edges!.push(elkEdge);
  }

  return elkGraph;
}

function findSubgraph(
  subgraphs: MermaidSubgraph[],
  id: string,
): MermaidSubgraph | undefined {
  for (const sg of subgraphs) {
    if (sg.id === id) return sg;
    const found = findSubgraph(sg.children, id);
    if (found) return found;
  }
  return undefined;
}

function collectAllSubgraphIds(sg: MermaidSubgraph, out: Set<string>): void {
  out.add(sg.id);
  for (const child of sg.children) collectAllSubgraphIds(child, out);
}

function resolveNodeStyle(
  nodeId: string,
  graph: MermaidGraph,
): Record<string, string> | undefined {
  const className = graph.classAssignments.get(nodeId);
  const classStyle = className ? graph.classDefs.get(className) : undefined;
  const nodeStyle = graph.nodeStyles.get(nodeId);
  if (!classStyle && !nodeStyle) return undefined;
  return { ...classStyle, ...nodeStyle };
}

function resolveEdgeStyle(
  edgeIndex: number,
  graph: MermaidGraph,
): Record<string, string> | undefined {
  const defaultStyle = graph.linkStyles.get("default");
  const indexStyle = graph.linkStyles.get(edgeIndex);
  if (!defaultStyle && !indexStyle) return undefined;
  return { ...defaultStyle, ...indexStyle };
}

function extractNodesAndGroups(
  elkNode: ElkNode,
  graph: MermaidGraph,
  subgraphIds: Set<string>,
  nodes: PositionedNode[],
  groups: PositionedGroup[],
  offsetX: number,
  offsetY: number,
): void {
  if (!elkNode.children) return;
  for (const child of elkNode.children) {
    const x = (child.x ?? 0) + offsetX;
    const y = (child.y ?? 0) + offsetY;
    let width = child.width ?? 0;
    const height = child.height ?? 0;

    if (subgraphIds.has(child.id)) {
      const childGroups: PositionedGroup[] = [];
      extractNodesAndGroups(
        child,
        graph,
        subgraphIds,
        nodes,
        childGroups,
        x,
        y,
      );
      const sg = findSubgraph(graph.subgraphs, child.id);
      const label = sg?.label ?? "";
      if (label) {
        const minHeaderWidth =
          measureMultilineText(
            label,
            FONT_SIZES.groupHeader,
            FONT_WEIGHTS.groupHeader,
          ).width + 24;
        width = Math.max(width, minHeaderWidth);
      }
      groups.push({
        id: child.id,
        label,
        x,
        y,
        width,
        height,
        children: childGroups,
      });
    } else {
      const node = graph.nodes.get(child.id);
      if (node) {
        nodes.push({
          id: child.id,
          label: node.label,
          shape: node.shape,
          x,
          y,
          width,
          height,
          inlineStyle: resolveNodeStyle(child.id, graph),
        });
      }
      if (child.children && child.children.length > 0) {
        extractNodesAndGroups(child, graph, subgraphIds, nodes, groups, x, y);
      }
    }
  }
}

function flattenGroupBounds(
  groups: PositionedGroup[],
): Array<{ x: number; y: number; right: number; bottom: number }> {
  const bounds: Array<{ x: number; y: number; right: number; bottom: number }> =
    [];
  for (const g of groups) {
    bounds.push({
      x: g.x,
      y: g.y,
      right: g.x + g.width,
      bottom: g.y + g.height,
    });
    bounds.push(...flattenGroupBounds(g.children));
  }
  return bounds;
}

function collectEdgeSegments(
  elkNode: ElkNode,
  segments: Map<
    number,
    { external?: EdgeSegment; incoming?: EdgeSegment; outgoing?: EdgeSegment }
  >,
  offsetX: number,
  offsetY: number,
): void {
  if (elkNode.edges) {
    for (const elkEdge of elkNode.edges) {
      const isInternal = elkEdge.id.endsWith("_internal");
      const edgeIndex = parseInt(elkEdge.id.substring(1), 10);
      if (Number.isNaN(edgeIndex)) continue;

      const points: Point[] = [];
      if (elkEdge.sections && elkEdge.sections.length > 0) {
        const section = elkEdge.sections[0]!;
        points.push({
          x: section.startPoint.x + offsetX,
          y: section.startPoint.y + offsetY,
        });
        for (const bp of section.bendPoints ?? []) {
          points.push({ x: bp.x + offsetX, y: bp.y + offsetY });
        }
        points.push({
          x: section.endPoint.x + offsetX,
          y: section.endPoint.y + offsetY,
        });
      }

      let labelPosition: Point | undefined;
      const firstLabel = elkEdge.labels?.[0];
      if (firstLabel && firstLabel.x != null && firstLabel.y != null) {
        labelPosition = {
          x: firstLabel.x + (firstLabel.width ?? 0) / 2 + offsetX,
          y: firstLabel.y + (firstLabel.height ?? 0) / 2 + offsetY,
        };
      }

      if (!segments.has(edgeIndex)) segments.set(edgeIndex, {});
      const entry = segments.get(edgeIndex)!;
      if (isInternal) {
        const source = elkEdge.sources?.[0] ?? "";
        const target = elkEdge.targets?.[0] ?? "";
        if (source.includes("_in_") || source.includes("_out_")) {
          entry.incoming = { points, labelPosition };
        } else if (target.includes("_in_") || target.includes("_out_")) {
          entry.outgoing = { points, labelPosition };
        }
      } else {
        entry.external = { points, labelPosition };
      }
    }
  }

  for (const child of elkNode.children ?? []) {
    collectEdgeSegments(
      child,
      segments,
      offsetX + (child.x ?? 0),
      offsetY + (child.y ?? 0),
    );
  }
}

function edgeMidpoint(points: Point[]): Point {
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1) return points[0]!;

  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += Math.hypot(
      points[i]!.x - points[i - 1]!.x,
      points[i]!.y - points[i - 1]!.y,
    );
  }
  let remaining = total / 2;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i]!.x - points[i - 1]!.x;
    const dy = points[i]!.y - points[i - 1]!.y;
    const len = Math.hypot(dx, dy);
    if (len > 0 && remaining <= len) {
      const t = remaining / len;
      return { x: points[i - 1]!.x + t * dx, y: points[i - 1]!.y + t * dy };
    }
    remaining -= len;
  }
  return points[points.length - 1]!;
}

function orthogonalizeEdgePoints(
  points: Point[],
  margins: MarginInfo | undefined,
  marginEdgeIndex: number,
): Point[] {
  if (points.length < 2) return points;
  let needsWork = false;
  for (let i = 1; i < points.length; i++) {
    if (
      Math.abs(points[i]!.x - points[i - 1]!.x) > 1 &&
      Math.abs(points[i]!.y - points[i - 1]!.y) > 1
    ) {
      needsWork = true;
      break;
    }
  }
  if (!needsWork) return points;

  const result: Point[] = [points[0]!];
  for (let i = 1; i < points.length; i++) {
    const prev = result[result.length - 1]!;
    const curr = points[i]!;
    if (Math.abs(curr.x - prev.x) > 1 && Math.abs(curr.y - prev.y) > 1) {
      if (margins) {
        const useRight = marginEdgeIndex % 2 === 0;
        const offset = Math.floor(marginEdgeIndex / 2) * 12;
        const marginX = useRight
          ? margins.rightX + offset
          : margins.leftX - offset;
        result.push({ x: marginX, y: prev.y }, { x: marginX, y: curr.y });
      } else {
        const midY = (prev.y + curr.y) / 2;
        result.push({ x: prev.x, y: midY }, { x: curr.x, y: midY });
      }
    }
    result.push(curr);
  }
  return result;
}

function simplifyOrthogonalPoints(points: Point[]): Point[] {
  const deduped: Point[] = [];
  for (const p of points) {
    const prev = deduped[deduped.length - 1];
    if (prev && Math.abs(prev.x - p.x) < 0.5 && Math.abs(prev.y - p.y) < 0.5) {
      continue;
    }
    deduped.push(p);
  }
  if (deduped.length < 3) return deduped;

  const result: Point[] = [deduped[0]!];
  for (let i = 1; i < deduped.length - 1; i++) {
    const prev = result[result.length - 1]!;
    const curr = deduped[i]!;
    const next = deduped[i + 1]!;
    const sameX =
      Math.abs(prev.x - curr.x) < 0.5 && Math.abs(curr.x - next.x) < 0.5;
    const sameY =
      Math.abs(prev.y - curr.y) < 0.5 && Math.abs(curr.y - next.y) < 0.5;
    if (sameX || sameY) continue;
    result.push(curr);
  }
  result.push(deduped[deduped.length - 1]!);
  return result;
}

function intersectHorizontalRayWithEdge(
  rayY: number,
  p1: Point,
  p2: Point,
): Point | null {
  const dy = p2.y - p1.y;
  if (Math.abs(dy) < 0.001) return null;
  const t = (rayY - p1.y) / dy;
  if (t < 0 || t > 1) return null;
  return { x: p1.x + t * (p2.x - p1.x), y: rayY };
}

function intersectVerticalRayWithEdge(
  rayX: number,
  p1: Point,
  p2: Point,
): Point | null {
  const dx = p2.x - p1.x;
  if (Math.abs(dx) < 0.001) return null;
  const t = (rayX - p1.x) / dx;
  if (t < 0 || t > 1) return null;
  return { x: rayX, y: p1.y + t * (p2.y - p1.y) };
}

function clipToDiamond(
  endpoint: Point,
  adjacent: Point,
  node: PositionedNode,
): Point {
  const cx = node.x + node.width / 2;
  const cy = node.y + node.height / 2;
  const top: Point = { x: cx, y: node.y };
  const right: Point = { x: node.x + node.width, y: cy };
  const bottom: Point = { x: cx, y: node.y + node.height };
  const left: Point = { x: node.x, y: cy };

  const dx = endpoint.x - adjacent.x;
  const dy = endpoint.y - adjacent.y;
  if (Math.abs(dx) < Math.abs(dy)) {
    const rayX = endpoint.x;
    if (dy > 0) {
      return (
        (rayX <= cx
          ? intersectVerticalRayWithEdge(rayX, left, top)
          : intersectVerticalRayWithEdge(rayX, top, right)) ?? top
      );
    }
    return (
      (rayX <= cx
        ? intersectVerticalRayWithEdge(rayX, bottom, left)
        : intersectVerticalRayWithEdge(rayX, right, bottom)) ?? bottom
    );
  }

  const rayY = endpoint.y;
  if (dx > 0) {
    return (
      (rayY <= cy
        ? intersectHorizontalRayWithEdge(rayY, top, left)
        : intersectHorizontalRayWithEdge(rayY, left, bottom)) ?? left
    );
  }
  return (
    (rayY <= cy
      ? intersectHorizontalRayWithEdge(rayY, top, right)
      : intersectHorizontalRayWithEdge(rayY, right, bottom)) ?? right
  );
}

function clipEdgeToShape(
  points: Point[],
  node: PositionedNode,
  isStart: boolean,
): Point[] {
  if (points.length < 2 || node.shape !== "diamond") return points;
  const result = [...points];
  if (isStart) {
    result[0] = clipToDiamond(points[0]!, points[1]!, node);
  } else {
    const lastIdx = points.length - 1;
    result[lastIdx] = clipToDiamond(
      points[lastIdx]!,
      points[lastIdx - 1]!,
      node,
    );
  }
  return result;
}

function shiftGroups(groups: PositionedGroup[], dx: number, dy: number): void {
  for (const g of groups) {
    g.x += dx;
    g.y += dy;
    shiftGroups(g.children, dx, dy);
  }
}

function elkToPositioned(
  elkResult: ElkNode,
  graph: MermaidGraph,
  backEdges: Set<number>,
): PositionedGraph {
  const nodes: PositionedNode[] = [];
  const edges: PositionedEdge[] = [];
  const groups: PositionedGroup[] = [];

  const subgraphIds = new Set<string>();
  for (const sg of graph.subgraphs) collectAllSubgraphIds(sg, subgraphIds);

  extractNodesAndGroups(elkResult, graph, subgraphIds, nodes, groups, 0, 0);

  const allBounds = flattenGroupBounds(groups);
  const margins: MarginInfo | undefined =
    allBounds.length > 0
      ? {
          leftX: Math.min(...allBounds.map((b) => b.x)) - 16,
          rightX: Math.max(...allBounds.map((b) => b.right)) + 16,
        }
      : undefined;

  const segments = new Map<
    number,
    { external?: EdgeSegment; incoming?: EdgeSegment; outgoing?: EdgeSegment }
  >();
  collectEdgeSegments(elkResult, segments, 0, 0);

  let marginEdgeIndex = 0;
  for (const [edgeIndex, seg] of segments) {
    const originalEdge = graph.edges[edgeIndex];
    if (!originalEdge) continue;

    const combined: Point[] = [];
    if (seg.outgoing?.points.length) combined.push(...seg.outgoing.points);
    if (seg.external?.points.length) {
      combined.push(
        ...(combined.length
          ? seg.external.points.slice(1)
          : seg.external.points),
      );
    }
    if (seg.incoming?.points.length) {
      combined.push(
        ...(combined.length
          ? seg.incoming.points.slice(1)
          : seg.incoming.points),
      );
    }

    const routed = orthogonalizeEdgePoints(combined, margins, marginEdgeIndex);
    const wasMarginRouted = routed !== combined;
    if (wasMarginRouted) marginEdgeIndex++;
    const orthogonal = simplifyOrthogonalPoints(routed);

    const points =
      backEdges.has(edgeIndex) && orthogonal.length >= 2
        ? [...orthogonal].reverse()
        : orthogonal;

    let labelPosition: Point | undefined;
    if (originalEdge.label && points.length >= 2) {
      labelPosition = wasMarginRouted
        ? edgeMidpoint(points)
        : (seg.external?.labelPosition ?? edgeMidpoint(points));
    }

    edges.push({
      source: originalEdge.source,
      target: originalEdge.target,
      label: originalEdge.label,
      style: originalEdge.style,
      hasArrowStart: originalEdge.hasArrowStart,
      hasArrowEnd: originalEdge.hasArrowEnd,
      points,
      labelPosition,
      inlineStyle: resolveEdgeStyle(edgeIndex, graph),
    });
  }

  // Reverse back-edge points BEFORE clipping so arrowheads point into target
  // and endpoints clip against each node's actual shape boundary.
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  for (const edge of edges) {
    const sourceNode = nodeMap.get(edge.source);
    const targetNode = nodeMap.get(edge.target);
    if (sourceNode)
      edge.points = clipEdgeToShape(edge.points, sourceNode, true);
    if (targetNode) {
      edge.points = clipEdgeToShape(edge.points, targetNode, false);
    }
  }

  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = 0;
  let maxY = 0;
  const include = (x1: number, y1: number, x2: number, y2: number) => {
    minX = Math.min(minX, x1);
    minY = Math.min(minY, y1);
    maxX = Math.max(maxX, x2);
    maxY = Math.max(maxY, y2);
  };

  for (const b of flattenGroupBounds(groups))
    include(b.x, b.y, b.right, b.bottom);
  for (const n of nodes) include(n.x, n.y, n.x + n.width, n.y + n.height);
  for (const edge of edges) {
    for (const p of edge.points) {
      include(
        p.x - ARROW_HEAD.width,
        p.y - ARROW_HEAD.width,
        p.x + ARROW_HEAD.width,
        p.y + ARROW_HEAD.width,
      );
    }
    if (edge.label && edge.labelPosition) {
      const m = measureMultilineText(
        edge.label,
        FONT_SIZES.edgeLabel,
        FONT_WEIGHTS.edgeLabel,
      );
      const halfW = m.width / 2 + EDGE_LABEL_PAD_X;
      const halfH = m.height / 2 + EDGE_LABEL_PAD_Y;
      include(
        edge.labelPosition.x - halfW,
        edge.labelPosition.y - halfH,
        edge.labelPosition.x + halfW,
        edge.labelPosition.y + halfH,
      );
    }
  }

  if (!Number.isFinite(minX)) {
    return { width: 0, height: 0, nodes, edges, groups };
  }

  const shiftX = minX < CANVAS_PAD ? CANVAS_PAD - minX : 0;
  const shiftY = minY < CANVAS_PAD ? CANVAS_PAD - minY : 0;
  if (shiftX || shiftY) {
    shiftGroups(groups, shiftX, shiftY);
    for (const n of nodes) {
      n.x += shiftX;
      n.y += shiftY;
    }
    for (const edge of edges) {
      edge.points = edge.points.map((p) => ({
        x: p.x + shiftX,
        y: p.y + shiftY,
      }));
      if (edge.labelPosition) {
        edge.labelPosition = {
          x: edge.labelPosition.x + shiftX,
          y: edge.labelPosition.y + shiftY,
        };
      }
    }
    maxX += shiftX;
    maxY += shiftY;
  }

  return {
    width: Math.ceil(maxX + CANVAS_PAD),
    height: Math.ceil(maxY + CANVAS_PAD),
    nodes,
    edges,
    groups,
  };
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function markerSuffix(color: string): string {
  return color.replace(/[^a-zA-Z0-9]/g, (ch) => ch.charCodeAt(0).toString(16));
}

function arrowMarkerDefs(): string {
  const w = ARROW_HEAD.width;
  const h = ARROW_HEAD.height;
  const refX = w - 1;
  const arrowStyle =
    'fill="var(--_arrow)" stroke="var(--_arrow)" stroke-width="0.75" stroke-linejoin="round"';
  return (
    `  <marker id="arrowhead" markerWidth="${w}" markerHeight="${h}" refX="${refX}" refY="${h / 2}" orient="auto">\n` +
    `    <polygon points="0 0, ${w} ${h / 2}, 0 ${h}" ${arrowStyle} />\n` +
    `  </marker>\n` +
    `  <marker id="arrowhead-start" markerWidth="${w}" markerHeight="${h}" refX="1" refY="${h / 2}" orient="auto-start-reverse">\n` +
    `    <polygon points="${w} 0, 0 ${h / 2}, ${w} ${h}" ${arrowStyle} />\n` +
    `  </marker>`
  );
}

function arrowMarkerDefsForColor(color: string): string {
  const w = ARROW_HEAD.width;
  const h = ARROW_HEAD.height;
  const refX = w - 1;
  const escaped = escapeAttr(color);
  const arrowStyle = `fill="${escaped}" stroke="${escaped}" stroke-width="0.75" stroke-linejoin="round"`;
  const suffix = markerSuffix(color);
  return (
    `  <marker id="arrowhead-${suffix}" markerWidth="${w}" markerHeight="${h}" refX="${refX}" refY="${h / 2}" orient="auto">\n` +
    `    <polygon points="0 0, ${w} ${h / 2}, 0 ${h}" ${arrowStyle} />\n` +
    `  </marker>\n` +
    `  <marker id="arrowhead-start-${suffix}" markerWidth="${w}" markerHeight="${h}" refX="1" refY="${h / 2}" orient="auto-start-reverse">\n` +
    `    <polygon points="${w} 0, 0 ${h / 2}, ${w} ${h}" ${arrowStyle} />\n` +
    `  </marker>`
  );
}

function renderLineContent(line: string): string {
  if (!HAS_FORMAT_TAGS.test(line)) return escapeXml(line);

  const segments: Array<{
    text: string;
    bold: boolean;
    italic: boolean;
    underline: boolean;
    strikethrough: boolean;
  }> = [];
  let bold = false;
  let italic = false;
  let underline = false;
  let strikethrough = false;
  let lastIndex = 0;
  FORMAT_TAG_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = FORMAT_TAG_REGEX.exec(line)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        text: line.slice(lastIndex, match.index),
        bold,
        italic,
        underline,
        strikethrough,
      });
    }
    lastIndex = match.index + match[0].length;
    const isClosing = Boolean(match[1]);
    if (match[2]) bold = !isClosing;
    else if (match[3]) italic = !isClosing;
    else if (match[4]) underline = !isClosing;
    else if (match[5]) strikethrough = !isClosing;
  }
  if (lastIndex < line.length) {
    segments.push({
      text: line.slice(lastIndex),
      bold,
      italic,
      underline,
      strikethrough,
    });
  }

  return segments
    .map((seg) => {
      const escaped = escapeXml(seg.text);
      if (!seg.bold && !seg.italic && !seg.underline && !seg.strikethrough) {
        return escaped;
      }
      const attrs: string[] = [];
      if (seg.bold) attrs.push('font-weight="bold"');
      if (seg.italic) attrs.push('font-style="italic"');
      const deco: string[] = [];
      if (seg.underline) deco.push("underline");
      if (seg.strikethrough) deco.push("line-through");
      if (deco.length) attrs.push(`text-decoration="${deco.join(" ")}"`);
      return `<tspan ${attrs.join(" ")}>${escaped}</tspan>`;
    })
    .join("");
}

function renderMultilineText(
  text: string,
  cx: number,
  cy: number,
  fontSize: number,
  attrs: string,
): string {
  const lines = text.split("\n");
  if (lines.length === 1) {
    return `<text x="${cx}" y="${cy}" ${attrs} dy="${fontSize * 0.35}">${renderLineContent(text)}</text>`;
  }
  const lineHeight = fontSize * LINE_HEIGHT_RATIO;
  const firstDy = -((lines.length - 1) / 2) * lineHeight + fontSize * 0.35;
  const tspans = lines
    .map((line, i) => {
      const dy = i === 0 ? firstDy : lineHeight;
      return `<tspan x="${cx}" dy="${dy}">${renderLineContent(line)}</tspan>`;
    })
    .join("");
  return `<text x="${cx}" y="${cy}" ${attrs}>${tspans}</text>`;
}

function renderGroup(group: PositionedGroup): string {
  const parts = [
    `<g class="subgraph" data-id="${escapeAttr(group.id)}" data-label="${escapeAttr(group.label)}">`,
    `  <rect x="${group.x}" y="${group.y}" width="${group.width}" height="${group.height}" rx="0" ry="0" fill="var(--_group-fill)" stroke="var(--_node-stroke)" stroke-width="${STROKE_WIDTHS.outerBox}" />`,
    `  <rect x="${group.x}" y="${group.y}" width="${group.width}" height="${GROUP_HEADER_HEIGHT}" rx="0" ry="0" fill="var(--_group-hdr)" stroke="var(--_node-stroke)" stroke-width="${STROKE_WIDTHS.outerBox}" />`,
    `  ${renderMultilineText(
      group.label,
      group.x + 12,
      group.y + GROUP_HEADER_HEIGHT / 2,
      FONT_SIZES.groupHeader,
      `font-size="${FONT_SIZES.groupHeader}" font-weight="${FONT_WEIGHTS.groupHeader}" fill="var(--_text-sec)"`,
    )}`,
  ];
  for (const child of group.children) parts.push(renderGroup(child));
  parts.push("</g>");
  return parts.join("\n");
}

function renderEdge(edge: PositionedEdge): string {
  if (edge.points.length < 2) return "";
  const pathData = edge.points.map((p) => `${p.x},${p.y}`).join(" ");
  const dashArray = edge.style === "dotted" ? ' stroke-dasharray="4 4"' : "";
  const baseWidth =
    edge.style === "thick"
      ? STROKE_WIDTHS.connector * 2
      : STROKE_WIDTHS.connector;
  const strokeColor = escapeAttr(edge.inlineStyle?.stroke ?? "var(--_line)");
  const strokeWidth = escapeAttr(
    edge.inlineStyle?.["stroke-width"] ?? String(baseWidth),
  );
  const suffix = edge.inlineStyle?.stroke
    ? `-${markerSuffix(edge.inlineStyle.stroke)}`
    : "";
  let markers = "";
  if (edge.hasArrowEnd) markers += ` marker-end="url(#arrowhead${suffix})"`;
  if (edge.hasArrowStart) {
    markers += ` marker-start="url(#arrowhead-start${suffix})"`;
  }
  const attrs = [
    'class="edge"',
    `data-from="${escapeAttr(edge.source)}"`,
    `data-to="${escapeAttr(edge.target)}"`,
    `data-style="${edge.style}"`,
    `data-arrow-start="${edge.hasArrowStart}"`,
    `data-arrow-end="${edge.hasArrowEnd}"`,
  ];
  if (edge.label) attrs.push(`data-label="${escapeAttr(edge.label)}"`);
  return `<polyline ${attrs.join(" ")} points="${pathData}" fill="none" stroke="${strokeColor}" stroke-width="${strokeWidth}"${dashArray}${markers} />`;
}

function renderEdgeLabel(edge: PositionedEdge): string {
  const mid = edge.labelPosition ?? edgeMidpoint(edge.points);
  const label = edge.label!;
  const metrics = measureMultilineText(
    label,
    FONT_SIZES.edgeLabel,
    FONT_WEIGHTS.edgeLabel,
  );
  const bgWidth = metrics.width + EDGE_LABEL_PAD_X * 2;
  const bgHeight = metrics.height + EDGE_LABEL_PAD_Y * 2;
  const rect = `<rect x="${mid.x - bgWidth / 2}" y="${mid.y - bgHeight / 2}" width="${bgWidth}" height="${bgHeight}" rx="2" ry="2" fill="var(--bg)" stroke="var(--_inner-stroke)" stroke-width="1" />`;
  const text = renderMultilineText(
    label,
    mid.x,
    mid.y,
    FONT_SIZES.edgeLabel,
    `text-anchor="middle" font-size="${FONT_SIZES.edgeLabel}" font-weight="${FONT_WEIGHTS.edgeLabel}" fill="var(--_text-sec)"`,
  );
  return (
    `<g class="edge-label" data-from="${escapeAttr(edge.source)}" data-to="${escapeAttr(edge.target)}" data-label="${escapeAttr(label)}">\n` +
    `  ${rect}\n` +
    `  ${text}\n` +
    `</g>`
  );
}

function renderNodeShape(node: PositionedNode): string {
  const { x, y, width: w, height: h, shape, inlineStyle } = node;
  const fill = escapeAttr(inlineStyle?.fill ?? "var(--_node-fill)");
  const stroke = escapeAttr(inlineStyle?.stroke ?? "var(--_node-stroke)");
  const sw = escapeAttr(
    inlineStyle?.["stroke-width"] ?? String(STROKE_WIDTHS.innerBox),
  );
  const cx = x + w / 2;
  const cy = y + h / 2;

  switch (shape) {
    case "diamond":
      return `<polygon points="${cx},${y} ${x + w},${cy} ${cx},${y + h} ${x},${cy}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`;
    case "rounded":
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" ry="6" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`;
    case "stadium":
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" ry="${h / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`;
    case "circle":
      return `<circle cx="${cx}" cy="${cy}" r="${Math.min(w, h) / 2}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`;
    case "doublecircle": {
      const r = Math.min(w, h) / 2;
      return (
        `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />\n` +
        `<circle cx="${cx}" cy="${cy}" r="${r - 5}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`
      );
    }
    case "subroutine":
      return (
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="0" ry="0" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />\n` +
        `<line x1="${x + 8}" y1="${y}" x2="${x + 8}" y2="${y + h}" stroke="${stroke}" stroke-width="${sw}" />\n` +
        `<line x1="${x + w - 8}" y1="${y}" x2="${x + w - 8}" y2="${y + h}" stroke="${stroke}" stroke-width="${sw}" />`
      );
    case "hexagon": {
      const inset = h / 4;
      return `<polygon points="${x + inset},${y} ${x + w - inset},${y} ${x + w},${cy} ${x + w - inset},${y + h} ${x + inset},${y + h} ${x},${cy}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`;
    }
    case "cylinder": {
      const ry = 7;
      const bodyTop = y + ry;
      const bodyH = h - 2 * ry;
      return (
        `<rect x="${x}" y="${bodyTop}" width="${w}" height="${bodyH}" fill="${fill}" stroke="none" />\n` +
        `<line x1="${x}" y1="${bodyTop}" x2="${x}" y2="${bodyTop + bodyH}" stroke="${stroke}" stroke-width="${sw}" />\n` +
        `<line x1="${x + w}" y1="${bodyTop}" x2="${x + w}" y2="${bodyTop + bodyH}" stroke="${stroke}" stroke-width="${sw}" />\n` +
        `<ellipse cx="${cx}" cy="${y + h - ry}" rx="${w / 2}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />\n` +
        `<ellipse cx="${cx}" cy="${bodyTop}" rx="${w / 2}" ry="${ry}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`
      );
    }
    case "asymmetric":
      return `<polygon points="${x + 12},${y} ${x + w},${y} ${x + w},${y + h} ${x + 12},${y + h} ${x},${cy}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`;
    case "trapezoid": {
      const inset = w * 0.15;
      return `<polygon points="${x + inset},${y} ${x + w - inset},${y} ${x + w},${y + h} ${x},${y + h}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`;
    }
    case "trapezoid-alt": {
      const inset = w * 0.15;
      return `<polygon points="${x},${y} ${x + w},${y} ${x + w - inset},${y + h} ${x + inset},${y + h}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`;
    }
    case "state-start":
      return `<circle cx="${cx}" cy="${cy}" r="${Math.min(w, h) / 2 - 2}" fill="var(--_text)" stroke="none" />`;
    case "state-end": {
      const outerR = Math.min(w, h) / 2 - 2;
      return (
        `<circle cx="${cx}" cy="${cy}" r="${outerR}" fill="none" stroke="var(--_text)" stroke-width="${STROKE_WIDTHS.innerBox * 2}" />\n` +
        `<circle cx="${cx}" cy="${cy}" r="${outerR - 4}" fill="var(--_text)" stroke="none" />`
      );
    }
    case "rectangle":
    default:
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="0" ry="0" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />`;
  }
}

function renderNode(node: PositionedNode): string {
  const shape = renderNodeShape(node);
  const label =
    (node.shape === "state-start" || node.shape === "state-end") && !node.label
      ? ""
      : renderMultilineText(
          node.label,
          node.x + node.width / 2,
          node.y + node.height / 2,
          FONT_SIZES.nodeLabel,
          `text-anchor="middle" font-size="${FONT_SIZES.nodeLabel}" font-weight="${FONT_WEIGHTS.nodeLabel}" fill="${escapeAttr(node.inlineStyle?.color ?? "var(--_text)")}"`,
        );

  const parts = [
    `<g class="node" data-id="${escapeAttr(node.id)}" data-label="${escapeAttr(node.label)}" data-shape="${node.shape}">`,
    `  ${shape.replace(/\n/g, "\n  ")}`,
  ];
  if (label) parts.push(`  ${label.replace(/\n/g, "\n  ")}`);
  parts.push("</g>");
  return parts.join("\n");
}

function renderSvg(graph: PositionedGraph): string {
  const customStrokeColors = new Set<string>();
  for (const edge of graph.edges) {
    if (edge.inlineStyle?.stroke) {
      customStrokeColors.add(edge.inlineStyle.stroke);
    }
  }

  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${graph.width} ${graph.height}" width="${graph.width}" height="${graph.height}">`,
    "<defs>",
    arrowMarkerDefs(),
    ...[...customStrokeColors].map(arrowMarkerDefsForColor),
    "</defs>",
  ];

  for (const group of graph.groups) parts.push(renderGroup(group));
  for (const edge of graph.edges) {
    const rendered = renderEdge(edge);
    if (rendered) parts.push(rendered);
  }
  for (const edge of graph.edges) {
    if (edge.label) parts.push(renderEdgeLabel(edge));
  }
  for (const node of graph.nodes) parts.push(renderNode(node));
  parts.push("</svg>");
  return parts.join("\n");
}

export function renderFlowchartSvg(source: string): string {
  const graph = parseMermaid(source);
  const backEdges = findDfsBackEdges(graph);
  const elkGraph = mermaidToElk(graph, backEdges);
  const elkResult = elkLayoutSync(elkGraph);
  const positioned = elkToPositioned(elkResult, graph, backEdges);
  return renderSvg(positioned);
}
