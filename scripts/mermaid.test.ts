import { test } from "node:test";
import assert from "node:assert/strict";
import { compile } from "@mdx-js/mdx";
import { remarkStructure } from "fumadocs-core/mdx-plugins/remark-structure";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MermaidDiagram } from "../src/components/blog/mermaid-diagram";
import { normalizeFlowchartSyntax, renderMermaidSvg } from "../src/lib/mermaid";
import { parseMermaidMeta, remarkMermaid } from "../src/lib/remark-mermaid";

type Rect = { x: number; y: number; width: number; height: number };

function extractNodeRects(svg: string): Map<string, Rect> {
  const map = new Map<string, Rect>();
  const pattern =
    /<g class="node" data-id="([^"]+)"[^>]*>[\s\S]*?<(?:rect|polygon)\b([^>]+)\/>/g;
  for (const match of svg.matchAll(pattern)) {
    const id = match[1];
    const attrs = match[2];
    const x = /x="([\d.eE+-]+)"/.exec(attrs);
    const y = /y="([\d.eE+-]+)"/.exec(attrs);
    const width = /width="([\d.eE+-]+)"/.exec(attrs);
    const height = /height="([\d.eE+-]+)"/.exec(attrs);
    if (x && y && width && height) {
      map.set(id, {
        x: Number(x[1]),
        y: Number(y[1]),
        width: Number(width[1]),
        height: Number(height[1]),
      });
      continue;
    }
    const points = /points="([^"]+)"/.exec(attrs);
    if (points) {
      const coords = points[1]
        .trim()
        .split(/\s+/)
        .map((pair) => pair.split(",").map(Number));
      const xs = coords.map((p) => p[0]);
      const ys = coords.map((p) => p[1]);
      const minX = Math.min(...xs);
      const minY = Math.min(...ys);
      map.set(id, {
        x: minX,
        y: minY,
        width: Math.max(...xs) - minX,
        height: Math.max(...ys) - minY,
      });
    }
  }
  return map;
}

function extractEdgeLabelRects(svg: string): Array<Rect & { label: string }> {
  const rects: Array<Rect & { label: string }> = [];
  const pattern =
    /<g class="edge-label"[^>]*data-label="([^"]+)"[^>]*>\s*<rect x="([\d.eE+-]+)" y="([\d.eE+-]+)" width="([\d.eE+-]+)" height="([\d.eE+-]+)"/g;
  for (const match of svg.matchAll(pattern)) {
    rects.push({
      label: match[1],
      x: Number(match[2]),
      y: Number(match[3]),
      width: Number(match[4]),
      height: Number(match[5]),
    });
  }
  return rects;
}

type EdgePath = {
  from: string;
  to: string;
  label?: string;
  d: string;
  coords: Array<[number, number]>;
  bends: number;
  verts: number;
  hasRoundedCorners: boolean;
};

type EdgeLabelEntry = Rect & {
  from: string;
  to: string;
  label: string;
  cx: number;
  cy: number;
  tspans: string[];
};

function extractEdgeLabelEntries(svg: string): EdgeLabelEntry[] {
  const entries: EdgeLabelEntry[] = [];
  const pattern =
    /<g class="edge-label" data-from="([^"]+)" data-to="([^"]+)" data-label="([^"]+)">\s*<rect x="([\d.eE+-]+)" y="([\d.eE+-]+)" width="([\d.eE+-]+)" height="([\d.eE+-]+)"[\s\S]*?<text[^>]*>([\s\S]*?)<\/text>\s*<\/g>/g;
  for (const match of svg.matchAll(pattern)) {
    const x = Number(match[4]);
    const y = Number(match[5]);
    const width = Number(match[6]);
    const height = Number(match[7]);
    const tspans = [
      ...match[8].matchAll(/<tspan[^>]*>([\s\S]*?)<\/tspan>/g),
    ].map((t) => t[1]);
    entries.push({
      from: match[1],
      to: match[2],
      label: match[3],
      x,
      y,
      width,
      height,
      cx: x + width / 2,
      cy: y + height / 2,
      tspans,
    });
  }
  return entries;
}

function reconstructOrthogonalPoints(d: string): Array<[number, number]> {
  const tokens = d.match(/[MLQ]|[-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?/g) ?? [];
  const pts: Array<[number, number]> = [];
  let i = 0;
  while (i < tokens.length) {
    const cmd = tokens[i++];
    if (cmd === "M") {
      pts.push([Number(tokens[i++]), Number(tokens[i++])]);
    } else if (cmd === "L") {
      const x = Number(tokens[i++]);
      const y = Number(tokens[i++]);
      if (tokens[i] === "Q") {
        i++;
        const cx = Number(tokens[i++]);
        const cy = Number(tokens[i++]);
        i += 2;
        pts.push([cx, cy]);
      } else {
        pts.push([x, y]);
      }
    }
  }
  return pts;
}

function pointToEdgeDistance(px: number, py: number, edge: EdgePath): number {
  const pts = reconstructOrthogonalPoints(edge.d);
  let best = Number.POSITIVE_INFINITY;
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i - 1];
    const [x2, y2] = pts[i];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    const t =
      lenSq === 0
        ? 0
        : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    best = Math.min(best, Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy)));
  }
  return best;
}

function segmentOverlapsRect(
  p1: [number, number],
  p2: [number, number],
  r: Rect,
): boolean {
  const minX = Math.min(p1[0], p2[0]);
  const maxX = Math.max(p1[0], p2[0]);
  const minY = Math.min(p1[1], p2[1]);
  const maxY = Math.max(p1[1], p2[1]);
  return (
    maxX > r.x + 0.5 &&
    minX < r.x + r.width - 0.5 &&
    maxY > r.y + 0.5 &&
    minY < r.y + r.height - 0.5
  );
}

function extractEdgePaths(svg: string): EdgePath[] {
  const edges: EdgePath[] = [];
  for (const match of svg.matchAll(/<path\s+class="edge"\s+([^>]+)\/>/g)) {
    const attrs = match[1];
    const from = /data-from="([^"]*)"/.exec(attrs)?.[1] ?? "";
    const to = /data-to="([^"]*)"/.exec(attrs)?.[1] ?? "";
    const label = /data-label="([^"]*)"/.exec(attrs)?.[1];
    const d = /\bd="([^"]+)"/.exec(attrs)?.[1] ?? "";
    const nums = (d.match(/[-+]?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?/g) ?? []).map(
      Number,
    );
    const coords: Array<[number, number]> = [];
    for (let i = 0; i + 1 < nums.length; i += 2) {
      coords.push([nums[i], nums[i + 1]]);
    }
    const bends = Math.max(0, (d.match(/\bL\b/g)?.length ?? 0) - 1);
    edges.push({
      from,
      to,
      label,
      d,
      coords,
      bends,
      verts: bends + 2,
      hasRoundedCorners: /\bQ\b/.test(d),
    });
  }
  return edges;
}

function assertNoNegativeCoordinates(svg: string): void {
  for (const rectMatch of svg.matchAll(
    /<g class="(?:subgraph|edge-label|node)"[^>]*>[\s\S]*?<rect\b[^>]*\bx="([\d.eE+-]+)"[^>]*\by="([\d.eE+-]+)"/g,
  )) {
    assert.ok(
      Number(rectMatch[1]) >= 0 && Number(rectMatch[2]) >= 0,
      `negative rect coordinate: (${rectMatch[1]}, ${rectMatch[2]})`,
    );
  }
  for (const edge of extractEdgePaths(svg)) {
    for (const [x, y] of edge.coords) {
      assert.ok(
        x >= 0 && y >= 0,
        `negative edge coordinate on ${edge.from}->${edge.to}: (${x}, ${y})`,
      );
    }
  }
}

function assertNoLabelCollisions(svg: string): void {
  const labels = extractEdgeLabelRects(svg);
  const nodes = [...extractNodeRects(svg).entries()];
  for (let i = 0; i < labels.length; i++) {
    for (let j = i + 1; j < labels.length; j++) {
      assert.equal(
        rectsOverlap(labels[i], labels[j]),
        false,
        `edge labels overlap: ${labels[i].label} vs ${labels[j].label}`,
      );
    }
    for (const [nodeId, nodeRect] of nodes) {
      assert.equal(
        rectsOverlap(labels[i], nodeRect),
        false,
        `edge label overlaps node: ${labels[i].label} vs ${nodeId}`,
      );
    }
  }
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  );
}

test("renders flowchart LR and TB with CJK labels and subgraphs to clean inline SVG", () => {
  const lr = renderMermaidSvg(
    `flowchart LR
      A[提交作业] --> B{调度器}
      B -->|资源充足| C[分配 GPU 节点]
      B -->|队列等待| D[等待队列]
    `,
    { idPrefix: "test-lr" },
  );
  assert.match(lr, /^<svg\b/);
  assert.match(lr, /<\/svg>$/);
  assert.ok(lr.includes("提交作业"));
  assert.ok(lr.includes("分配 GPU 节点"));
  assert.doesNotMatch(lr, /fonts\.googleapis\.com|@import/i);
  assert.doesNotMatch(
    lr.replaceAll('xmlns="http://www.w3.org/2000/svg"', ""),
    /https?:\/\//i,
  );
  assert.doesNotMatch(lr, /<style>/i);
  assert.doesNotMatch(lr, /^<svg\b[^>]*\sstyle="/);
  assert.match(lr, /id="test-lr-arrowhead"/);
  assert.match(lr, /url\(#test-lr-arrowhead\)/);

  const tb = renderMermaidSvg(
    `flowchart TB
      subgraph queue["等待队列 (Queue)"]
        direction LR
        A(["作业提交: 8 GPU"]) --> B[("队列存储")]
      end
      B --> C{"资源充足?"}
      C -->|是| D["Gang 调度器"]
      C -.->|否| E[["抢占/回填评估"]]
      classDef key fill:#e6f4ee,stroke:#146b52
      class D key
    `,
    { idPrefix: "test-tb" },
  );
  assert.ok(tb.includes("等待队列 (Queue)"));
  assert.ok(tb.includes("Gang 调度器"));
  assert.ok(tb.includes("#e6f4ee"));
  assert.match(tb, /id="test-tb-arrowhead"/);
});

test("normalizes text-embedded flowchart arrows without dropping nodes or labels", () => {
  const embedded = `flowchart LR
    Cache["Cache 快照<br/>(Session)"] --> Enq["1. enqueue<br/>入队过滤"]
    Enq --> Alloc["2. allocate<br/>主分配循环"]
    Alloc -.可选配置.-> PR["preempt / reclaim<br/>抢占与回收"]
    Alloc --> BF["3. backfill<br/>无请求任务回填"]
    BF --> Bind["Binding<br/>写入 API Server"]`;

  const pipeForm = embedded.replace("-.可选配置.->", "-.->|可选配置|");

  const svgEmbedded = renderMermaidSvg(embedded, { idPrefix: "eq" });
  const svgPipe = renderMermaidSvg(pipeForm, { idPrefix: "eq" });
  assert.ok(svgEmbedded.includes("可选配置"));
  assert.ok(svgEmbedded.includes("preempt / reclaim"));
  assert.equal(svgEmbedded, svgPipe);

  const variants = normalizeFlowchartSyntax(`flowchart LR
    node-a["-.不被改写.->"] -. 可选配置 .-> B["目标"]
    B <-.双向.-> C
    C -.虚线.- D
    D --实线--> E
    E <--双向实线--> F
    F --无箭头--- G
    G ==粗线==> H
    H <==双向粗线==> I
    I ==无箭头粗线=== J --链式--> K`);

  assert.match(variants, /node-a\["-\.不被改写\.->"\]/);
  assert.match(variants, /-\.->\|可选配置\|/);
  assert.match(variants, /<-\.->\|双向\|/);
  assert.match(variants, /-\.-\|虚线\|/);
  assert.match(variants, /-->\|实线\|/);
  assert.match(variants, /<-->\|双向实线\|/);
  assert.match(variants, /---\|无箭头\|/);
  assert.match(variants, /==>\|粗线\|/);
  assert.match(variants, /<==>\|双向粗线\|/);
  assert.match(variants, /===\|无箭头粗线\|/);
  assert.match(variants, /-->\|链式\|/);

  const renderedVariants = renderMermaidSvg(variants, { idPrefix: "var" });
  for (const label of ["可选配置", "双向", "虚线", "实线", "粗线", "链式"]) {
    assert.ok(renderedVariants.includes(label), `missing label ${label}`);
  }
});

test("supports other diagram types and preserves xychart styles without remote imports", () => {
  const seq = renderMermaidSvg(
    `sequenceDiagram
      Client->>Scheduler: 提交作业
      Scheduler-->>Client: 已入队
    `,
    { idPrefix: "test-seq" },
  );
  assert.ok(seq.includes("Scheduler"));
  assert.doesNotMatch(seq, /fonts\.googleapis\.com|@import/i);

  const chart = renderMermaidSvg(
    `xychart-beta
      title "Throughput"
      x-axis [1, 2, 3]
      bar [10, 20, 30]
    `,
    { idPrefix: "test-xy" },
  );
  assert.ok(chart.includes(".xychart-grid"));
  assert.doesNotMatch(chart, /fonts\.googleapis\.com|@import/i);
});

test("reports clear file and line errors for invalid, empty, or unsupported Mermaid blocks", () => {
  assert.throws(
    () => renderMermaidSvg("   \n  ", { location: "demo/zh.mdx:10" }),
    /demo\/zh\.mdx:10: Mermaid code block is empty/,
  );

  assert.throws(
    () =>
      renderMermaidSvg("not valid mermaid at all", {
        location: "demo/zh.mdx:12",
      }),
    /demo\/zh\.mdx:12: Mermaid render failed: Invalid mermaid header/,
  );

  assert.throws(
    () =>
      renderMermaidSvg("flowchart LR\n  subgraph G1\n    A --> B\n", {
        location: "demo/zh.mdx:20",
      }),
    /demo\/zh\.mdx:20: unbalanced subgraph\/end block/,
  );

  assert.throws(
    () =>
      renderMermaidSvg("flowchart LR\n  A -->\n", {
        location: "demo/zh.mdx:25",
      }),
    /demo\/zh\.mdx:25: incomplete edge missing target node/,
  );

  assert.throws(
    () =>
      renderMermaidSvg("flowchart LR\n  %% only a comment\n", {
        location: "demo/zh.mdx:30",
      }),
    /demo\/zh\.mdx:30: Mermaid diagram rendered an empty SVG/,
  );

  assert.throws(
    () =>
      renderMermaidSvg("flowchart LR\n  A --> B\n  end\n", {
        location: "demo/zh.mdx:35",
      }),
    /demo\/zh\.mdx:35: unexpected "end" without matching "subgraph"/,
  );

  for (const badLine of [
    "A ---> B",
    "A --o B",
    "A -> B",
    "A ~~~ B",
    "A -- B",
  ]) {
    assert.throws(
      () =>
        renderMermaidSvg(`flowchart LR\n  ${badLine}\n`, {
          location: "demo/zh.mdx:40",
        }),
      /demo\/zh\.mdx:40: unsupported or invalid flowchart syntax/,
      badLine,
    );
  }

  assert.throws(
    () =>
      renderMermaidSvg("flowchart LR\n  A -.a|b.-> B\n", {
        location: "demo/zh.mdx:45",
      }),
    /demo\/zh\.mdx:45: edge label cannot contain "\|"/,
  );
});

test("preserves main reading direction for cyclic flowcharts", () => {
  const fig1 = renderMermaidSvg(
    `flowchart LR
      Q["调度队列<br/>activeQ / backoffQ / unschedulableEntities"] --> PF["PreFilter & Filter"]
      PF -->|无可行节点| PostF["PostFilter / 抢占"] --> Q
      PF -->|有可行节点| Score["PreScore & Score / NormalizeScore"]
      Score --> Res["Reserve / Permit"]
      Res -->|approve| Bind["PreBind → Bind → PostBind"]
      Res -->|deny| Q`,
    { idPrefix: "cyc1" },
  );
  const n1 = extractNodeRects(fig1);
  assert.ok(n1.get("Q")!.x < n1.get("PF")!.x);
  assert.ok(n1.get("PF")!.x < n1.get("Score")!.x);
  assert.ok(n1.get("PF")!.x < n1.get("PostF")!.x);
  assert.ok(n1.get("Score")!.x < n1.get("Res")!.x);
  assert.ok(n1.get("Res")!.x < n1.get("Bind")!.x);
  assert.match(fig1, /data-from="PostF" data-to="Q"[^>]*marker-end=/);
  assert.match(fig1, /data-from="Res" data-to="Q"[^>]*marker-end=/);

  const fig4 = renderMermaidSvg(
    `flowchart TB
      PickQ["选 Queue（QueueOrder）<br/>proportion / capacity"] --> PickJ["选 Job（JobOrder）<br/>priority / drf / fairshare"]
      PickJ --> OpenStmt["为该 Job 开启 Statement（临时账本）"]
      OpenStmt --> PickT["选 Task（TaskOrder）<br/>priority"]
      PickT --> Filter["节点过滤（Predicate）<br/>predicates（含可选 DRA）/ deviceshare"]
      Filter -->|有可行节点| Score["节点打分（NodeOrder）<br/>nodeorder / binpack / network-topology-aware"]
      Filter -->|无可行节点| Check{"JobReady 校验<br/>gang / 配额 / HyperNode 拓扑"}
      Score --> StmtAlloc["stmt.Allocate() 记入临时账本"]
      StmtAlloc -->|Job 内还有未分配 Task| PickT
      StmtAlloc -->|Task 尝试完毕| Check
      Check -->|满足| Commit["stmt.Commit() 确认分配"]
      Check -->|不满足| Discard["stmt.Discard() 整组回滚"]`,
    { idPrefix: "cyc4" },
  );
  const n4 = extractNodeRects(fig4);
  const order4 = [
    "PickQ",
    "PickJ",
    "OpenStmt",
    "PickT",
    "Filter",
    "Score",
    "StmtAlloc",
    "Check",
    "Commit",
  ];
  for (let i = 1; i < order4.length; i++) {
    assert.ok(
      n4.get(order4[i - 1])!.y < n4.get(order4[i])!.y,
      `expected ${order4[i - 1]} above ${order4[i]}`,
    );
  }
  assert.ok(n4.get("Check")!.y < n4.get("Discard")!.y);
  assert.match(fig4, /data-from="StmtAlloc" data-to="PickT"[^>]*marker-end=/);

  const fig5 = renderMermaidSvg(
    `flowchart LR
      A["提交 Job<br/>(suspend=true)"] --> B["Kueue 准入检查<br/>Workload / ClusterQueue"]
      B -->|配额不足| A
      B -->|Admitted 取消 suspend| C["Job Controller<br/>创建 Pod"]
      C --> D["kube-scheduler<br/>选节点 / Binding"]
      D --> E["完成 / 释放 Quota"]`,
    { idPrefix: "cyc5" },
  );
  const n5 = extractNodeRects(fig5);
  assert.ok(n5.get("A")!.x < n5.get("B")!.x);
  assert.ok(n5.get("B")!.x < n5.get("C")!.x);
  assert.ok(n5.get("C")!.x < n5.get("D")!.x);
  assert.ok(n5.get("D")!.x < n5.get("E")!.x);
  assert.match(fig5, /data-from="B" data-to="A"[^>]*marker-end=/);
});

test("avoids edge-label overlaps and subgraph bottom wrap-around for multi-edge subgraphs", () => {
  const svg = renderMermaidSvg(
    `flowchart TB
      User["用户 / 作业提交"] -->|提交 VolcanoJob| API["API Server<br/>(VolcanoJob / PodGroup / Queue / Pod)"]

      subgraph Volcano 控制面
        VA["volcano-admission<br/>(Webhook 校验 / 默认值注入)"]
        VC["volcano-controller-manager<br/>(Job / PodGroup / Queue Controller)"]
        VS["volcano-scheduler<br/>(Session / Action / Plugin)"]
      end

      API <-->|Mutating / Validating Webhook| VA
      API -->|watch| VC
      VC -->|创建 PodGroup；非 Pending 后创建 Pod| API
      API -->|watch| VS
      VS -->|推进 PodGroup 状态 / 写入 Binding| API
      API -->|watch| KL["kubelet / 容器运行时"]`,
    { idPrefix: "sg" },
  );

  const labels = extractEdgeLabelRects(svg);
  assert.equal(labels.length, 7);
  for (let i = 0; i < labels.length; i++) {
    for (let j = i + 1; j < labels.length; j++) {
      assert.equal(
        rectsOverlap(labels[i], labels[j]),
        false,
        `edge labels overlap: ${labels[i].label} vs ${labels[j].label}`,
      );
    }
  }

  const sgMatch =
    /<g class="subgraph"[^>]*>\s*<rect x="[\d.eE+-]+" y="([\d.eE+-]+)" width="[\d.eE+-]+" height="([\d.eE+-]+)"/.exec(
      svg,
    );
  assert.ok(sgMatch);
  const sgBottom = Number(sgMatch[1]) + Number(sgMatch[2]);
  const edges = extractEdgePaths(svg);
  assert.equal(edges.length, 7);
  for (const edge of edges) {
    const maxY = Math.max(...edge.coords.map(([, y]) => y));
    assert.ok(
      maxY <= sgBottom + 1,
      `edge wrapped below subgraph bottom (${maxY} > ${sgBottom})`,
    );
  }
});

test("keeps single-chain flowchart trunks straight with no rounded bends or negative coordinates", () => {
  const svg = renderMermaidSvg(
    `flowchart LR
      A[输入] --> B[解析] --> C[布局] --> D[渲染]`,
    { idPrefix: "chain" },
  );
  assertNoNegativeCoordinates(svg);
  const edges = extractEdgePaths(svg);
  assert.equal(edges.length, 3);
  for (const edge of edges) {
    assert.equal(
      edge.bends,
      0,
      `expected straight edge ${edge.from}->${edge.to}`,
    );
    assert.equal(edge.hasRoundedCorners, false);
    assert.equal(edge.coords[0][1], edge.coords[1][1]);
  }
});

test("aligns main trunks and rounds branch/back-edge bends without overlaps", () => {
  const fig2 = renderMermaidSvg(
    `flowchart LR
      Q["待调度队列<br/>(单个 Pod)"] --> F["过滤节点<br/>(Filter)"]
      F -->|有可行节点| S["节点打分<br/>(Score)"]
      S --> B["绑定节点<br/>(Bind)"]
      F -->|无可行节点| P["单节点抢占<br/>(PostFilter)"]
      P --> Q`,
    { idPrefix: "align-fig2" },
  );
  assertNoNegativeCoordinates(fig2);
  assertNoLabelCollisions(fig2);
  const e2 = extractEdgePaths(fig2);
  assert.equal(e2.length, 5);
  assert.ok(
    Math.max(...e2.map((e) => e.verts)) <= 4,
    `expected fig2 maxVerts <= 4, got ${Math.max(...e2.map((e) => e.verts))}`,
  );
  assert.ok(
    e2.reduce((s, e) => s + e.bends, 0) <= 6,
    `expected fig2 totalBends <= 6, got ${e2.reduce((s, e) => s + e.bends, 0)}`,
  );
  const l2 = extractEdgeLabelEntries(fig2);
  assert.equal(l2.length, 2);
  for (const lbl of l2) {
    const edge = e2.find(
      (e) => e.from === lbl.from && e.to === lbl.to && e.label === lbl.label,
    );
    assert.ok(edge, `missing edge for label ${lbl.label}`);
    assert.ok(
      pointToEdgeDistance(lbl.cx, lbl.cy, edge) < 1,
      `expected fig2 label "${lbl.label}" snapped onto its edge`,
    );
  }
  for (const [from, to] of [
    ["Q", "F"],
    ["S", "B"],
  ]) {
    const edge = e2.find((e) => e.from === from && e.to === to);
    assert.ok(edge, `missing edge ${from}->${to}`);
    assert.equal(edge.bends, 0, `expected ${from}->${to} to be straight`);
  }
  assert.ok(e2.some((e) => e.bends > 0 && e.hasRoundedCorners));

  const fig4 = renderMermaidSvg(
    `flowchart LR
      Cache["Cache 快照<br/>(Session)"] --> Enq["1. enqueue<br/>入队过滤（默认）"]
      Enq --> Alloc["2. allocate<br/>主分配循环（默认）"]
      Alloc -->|整组提交| Bind["Binding<br/>写入 API Server"]
      Alloc --> BF["3. backfill<br/>无请求任务回填（默认）"]
      BF --> Bind
      Alloc -.->|非默认| PR["preempt / reclaim<br/>抢占与回收"]
      PR -.->|驱逐等待释放| Cache`,
    { idPrefix: "align-fig4" },
  );
  assertNoNegativeCoordinates(fig4);
  assertNoLabelCollisions(fig4);
  const e4 = extractEdgePaths(fig4);
  assert.equal(e4.length, 7);
  assert.ok(Math.max(...e4.map((e) => e.verts)) <= 4);
  const l4 = extractEdgeLabelEntries(fig4);
  assert.equal(l4.length, 3);
  for (const lbl of l4) {
    const edge = e4.find(
      (e) => e.from === lbl.from && e.to === lbl.to && e.label === lbl.label,
    );
    assert.ok(edge, `missing edge for label ${lbl.label}`);
    assert.ok(
      pointToEdgeDistance(lbl.cx, lbl.cy, edge) < 1,
      `expected fig4 label "${lbl.label}" snapped onto its edge`,
    );
  }
  for (const [from, to] of [
    ["Cache", "Enq"],
    ["Enq", "Alloc"],
    ["Alloc", "Bind"],
  ]) {
    const edge = e4.find((e) => e.from === from && e.to === to);
    assert.ok(edge, `missing edge ${from}->${to}`);
    assert.equal(edge.bends, 0, `expected ${from}->${to} to be straight`);
  }
  assert.ok(e4.some((e) => e.bends > 0 && e.hasRoundedCorners));
});

test("soft-wraps long single-line edge labels and snaps multi-edge subgraph labels onto their edges", () => {
  const fig3 = renderMermaidSvg(
    `flowchart TB
      User["用户 / 作业提交"] -->|提交 VolcanoJob| API["API Server<br/>(VolcanoJob / PodGroup / Queue / Pod)"]

      subgraph Volcano 控制面
        VA["volcano-admission<br/>(Webhook 校验 / 默认值注入)"]
        VC["volcano-controller-manager<br/>(Job / PodGroup / Queue Controller)"]
        VS["volcano-scheduler<br/>(Session / Action / Plugin)"]
      end

      API <-->|Webhook 校验/注入| VA
      API -->|watch| VC
      VC -->|创建 PodGroup 与 Pod| API
      API -->|watch| VS
      VS -->|推进状态 / 写 Binding| API
      API -->|watch| KL["kubelet / 容器运行时"]`,
    { idPrefix: "wrap-fig3" },
  );
  assertNoNegativeCoordinates(fig3);
  assertNoLabelCollisions(fig3);
  const edges3 = extractEdgePaths(fig3);
  const labels3 = extractEdgeLabelEntries(fig3);
  assert.equal(edges3.length, 7);
  assert.equal(labels3.length, 7);

  for (const rawLabel of [
    "Webhook 校验/注入",
    "创建 PodGroup 与 Pod",
    "推进状态 / 写 Binding",
  ]) {
    const entry = labels3.find((l) => l.label === rawLabel);
    assert.ok(entry, `missing wrapped label ${rawLabel}`);
    assert.ok(
      entry.tspans.length >= 2,
      `expected "${rawLabel}" to wrap across >= 2 tspans`,
    );
    for (const token of ["Webhook", "PodGroup", "Binding"]) {
      if (rawLabel.includes(token)) {
        assert.ok(
          entry.tspans.some((line) => line.includes(token)),
          `expected "${token}" not to be split inside "${rawLabel}": ${JSON.stringify(entry.tspans)}`,
        );
      }
    }
  }

  for (const shortLabel of ["提交 VolcanoJob", "watch"]) {
    const entry = labels3.find((l) => l.label === shortLabel);
    assert.ok(entry);
    assert.equal(
      entry.tspans.length,
      0,
      `expected "${shortLabel}" single-line`,
    );
  }

  for (const lbl of labels3) {
    const ownEdge = edges3.find(
      (e) => e.from === lbl.from && e.to === lbl.to && e.label === lbl.label,
    );
    assert.ok(ownEdge, `missing edge for ${lbl.label}`);
    assert.ok(
      pointToEdgeDistance(lbl.cx, lbl.cy, ownEdge) < 1,
      `expected "${lbl.label}" snapped onto its own edge`,
    );
    for (const other of edges3) {
      if (other === ownEdge) continue;
      const pts = reconstructOrthogonalPoints(other.d);
      for (let k = 1; k < pts.length; k++) {
        assert.equal(
          segmentOverlapsRect(pts[k - 1], pts[k], lbl),
          false,
          `label "${lbl.label}" crosses edge ${other.from}->${other.to}`,
        );
      }
    }
  }

  const sgLong = renderMermaidSvg(
    `flowchart TB
      A["API Server"] -->|创建 PodGroup；非 Pending 后创建 Pod| B["Controller"]
      B -->|第一行<br/>第二行| C["Scheduler"]`,
    { idPrefix: "wrap-sg" },
  );
  const sgLabels = extractEdgeLabelEntries(sgLong);
  const semiWrapped = sgLabels.find(
    (l) => l.label === "创建 PodGroup；非 Pending 后创建 Pod",
  );
  assert.ok(semiWrapped);
  assert.equal(semiWrapped.tspans.length, 2);
  assert.match(semiWrapped.tspans[0], /；$/);
  const explicitBreak = sgLabels.find((l) => l.label === "第一行\n第二行");
  assert.ok(explicitBreak);
  assert.deepEqual(explicitBreak.tspans, ["第一行", "第二行"]);
});

test("applies cohesive rounded corners and visual hierarchy strokes", () => {
  const svg = renderMermaidSvg(
    `flowchart TB
      subgraph G["控制面"]
        A[节点 A] --> B[节点 B]
      end`,
    { idPrefix: "style" },
  );
  assert.match(
    svg,
    /<g class="subgraph"[^>]*>\s*<rect x="[\d.eE+-]+" y="[\d.eE+-]+" width="[\d.eE+-]+" height="[\d.eE+-]+" rx="6" ry="6" fill="var\(--_group-fill\)" stroke="var\(--_inner-stroke\)"/,
  );
  assert.match(
    svg,
    /<path d="M [\d.]+ [\d.]+ H [\d.]+ Q [\d.]+ [\d.]+ [\d.]+ [\d.]+ V [\d.]+ H [\d.]+ V [\d.]+ Q [\d.]+ [\d.]+ [\d.]+ [\d.]+ Z" fill="var\(--_group-hdr\)" stroke="var\(--_inner-stroke\)"/,
  );
  assert.match(
    svg,
    /<g class="node" data-id="A"[^>]*>\s*<rect [^>]*rx="3" ry="3"/,
  );
  assert.match(svg, /<path class="edge"[^>]*stroke-width="1\.25"/);
});

test("reduces bends on multi-subgraph cross-layer bidirectional edges with CJK labels", () => {
  const fig1 = renderMermaidSvg(
    `flowchart TB
      subgraph L1["业务语义"]
        Plat["训练 / 推理平台<br/>(Kubeflow / Ray / 网关)"]
      end

      subgraph L2["K8s 控制面（本文聚焦）"]
        API["API Server<br/>(状态中心)"]
        JC["Job Controller<br/>(监听 Job / 创建 Pod)"]
        KS["kube-scheduler<br/>(选节点 / 写 Binding)"]
      end

      subgraph L3["K8s 数据面（节点侧）"]
        KL["kubelet"]
        DP["Device Plugin / 驱动<br/>(发现卡 / MIG 切分 / 分配参数)"]
        Pod["容器运行时 & 业务 Pod<br/>(挂载 GPU / NCCL 通信)"]
      end

      Plat -->|提交 Job| API
      API -->|watch Job| JC
      JC -->|创建 Pod| API
      API -->|watch Pod| KS
      KS -->|写入 Binding| API
      DP -->|注册卡与分配参数| KL
      KL -->|上报节点 GPU 容量| API
      API -->|watch 本节点 Pod| KL
      KL -->|拉起容器并挂载 GPU| Pod`,
    { idPrefix: "multi-sg" },
  );
  assertNoNegativeCoordinates(fig1);
  assertNoLabelCollisions(fig1);
  assert.equal(extractEdgeLabelRects(fig1).length, 9);
  const edges = extractEdgePaths(fig1);
  assert.equal(edges.length, 9);
  const totalBends = edges.reduce((sum, e) => sum + e.bends, 0);
  assert.ok(totalBends <= 20, `expected totalBends <= 20, got ${totalBends}`);
  for (const [from, to] of [
    ["API", "KL"],
    ["KL", "API"],
  ]) {
    const edge = edges.find((e) => e.from === from && e.to === to);
    assert.ok(edge, `missing edge ${from}->${to}`);
    assert.ok(
      edge.verts <= 6,
      `expected ${from}->${to} verts <= 6, got ${edge.verts}`,
    );
  }
  for (const [from, to] of [
    ["Plat", "API"],
    ["KL", "Pod"],
  ]) {
    const edge = edges.find((e) => e.from === from && e.to === to);
    assert.ok(edge, `missing edge ${from}->${to}`);
    assert.equal(edge.bends, 0, `expected ${from}->${to} to be straight`);
  }
});

test("keeps top-to-bottom diamond and loop workflow ordered with aligned trunk edges", () => {
  const fig5 = renderMermaidSvg(
    `flowchart TB
      S1["1. 队列配额（QueueOrder）<br/>proportion / capacity"] --> S2["2. 作业排序（JobOrder / TaskOrder）<br/>priority / drf / fairshare"]
      S2 --> S3["3. 过滤与设备（Predicate）<br/>predicates / deviceshare"]
      S3 -->|有可行节点| S4["4. 打分与拓扑（NodeOrder）<br/>binpack / network-topology-aware"]
      S3 -->|无可行节点| S5{"5. 组级约束（JobReady）<br/>gang / 配额 / HyperNode 拓扑"}
      S4 --> Temp["记入临时试分配账本"]
      Temp -->|Job 内还有未分配 Task| S3
      Temp -->|全部 Task 尝试完毕| S5
      S5 -->|满足| Commit["统一提交并写入 Binding"]
      S5 -->|不满足| Discard["整组回滚（释放临时占位）"]`,
    { idPrefix: "tb-loop" },
  );
  assertNoNegativeCoordinates(fig5);
  assertNoLabelCollisions(fig5);
  const nodes = extractNodeRects(fig5);
  for (const [above, below] of [
    ["S1", "S2"],
    ["S2", "S3"],
    ["S3", "S4"],
    ["S4", "Temp"],
    ["Temp", "S5"],
    ["S5", "Commit"],
    ["S5", "Discard"],
  ]) {
    assert.ok(
      nodes.get(above)!.y < nodes.get(below)!.y,
      `expected ${above} above ${below}`,
    );
  }
  const edges = extractEdgePaths(fig5);
  assert.equal(edges.length, 9);
  assert.ok(Math.max(...edges.map((e) => e.verts)) <= 6);
  for (const [from, to] of [
    ["S1", "S2"],
    ["S2", "S3"],
    ["S3", "S5"],
    ["Temp", "S5"],
    ["S5", "Commit"],
  ]) {
    const edge = edges.find((e) => e.from === from && e.to === to);
    assert.ok(edge, `missing edge ${from}->${to}`);
    assert.equal(edge.bends, 0, `expected ${from}->${to} to be straight`);
  }
});

test("handles nested subgraphs, self-loops, and subgraph direction overrides cleanly", () => {
  const nested = renderMermaidSvg(
    `flowchart TB
      subgraph outer["外层集群"]
        subgraph inner1["控制面"]
          A[API] --> B[Scheduler]
        end
        subgraph inner2["工作节点"]
          C[Kubelet] --> D[Pod]
        end
      end
      B -->|Binding| C
      C -->|上报状态| A`,
    { idPrefix: "nested" },
  );
  assertNoNegativeCoordinates(nested);
  const nestedEdges = extractEdgePaths(nested);
  assert.equal(nestedEdges.length, 4);
  for (const edge of nestedEdges) {
    assert.match(edge.d, /^M\s/);
  }

  const selfLoop = renderMermaidSvg(
    `flowchart LR
      A[开始] --> B[处理]
      B -->|重试| B
      B -->|成功| C[完成]
      B -->|失败| D[告警]
      D -->|恢复| A`,
    { idPrefix: "selfloop" },
  );
  assertNoNegativeCoordinates(selfLoop);
  const selfEdges = extractEdgePaths(selfLoop);
  assert.equal(selfEdges.length, 5);
  assert.ok(selfEdges.some((e) => e.from === "B" && e.to === "B"));
  for (const edge of selfEdges) {
    assert.match(edge.d, /^M\s/);
  }

  const dirOverride = renderMermaidSvg(
    `flowchart TB
      subgraph queue["等待队列 (Queue)"]
        direction LR
        A(["作业提交: 8 GPU"]) --> B[("队列存储")]
      end
      B --> C{"资源充足?"}
      C -->|是| D["Gang 调度器"]
      C -.->|否| E[["抢占/回填评估"]]`,
    { idPrefix: "dirov" },
  );
  assertNoNegativeCoordinates(dirOverride);
  const dirEdges = extractEdgePaths(dirOverride);
  assert.equal(dirEdges.length, 4);
  for (const edge of dirEdges) {
    assert.match(edge.d, /^M\s/);
  }
});

test("parseMermaidMeta parses optional title and caption and ignores unknown keys", () => {
  assert.deepEqual(parseMermaidMeta(undefined), {});
  assert.deepEqual(parseMermaidMeta(""), {});
  assert.deepEqual(
    parseMermaidMeta(
      'title="调度\\"主流程\\"" caption=\'仅展示默认路径\' ignore=foo',
    ),
    {
      title: '调度"主流程"',
      caption: "仅展示默认路径",
    },
  );
  assert.deepEqual(parseMermaidMeta("title=SimpleCaption foo=bar"), {
    title: "SimpleCaption",
  });
  assert.deepEqual(parseMermaidMeta('title="   " caption=""'), {});
});

test("MermaidDiagram renders semantic figure markup when meta is provided and stays backward compatible", () => {
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 200" width="900" height="200"><rect x="0" y="0" width="10" height="10" /></svg>';

  const full = renderToStaticMarkup(
    createElement(MermaidDiagram, {
      svg,
      title: "调度架构",
      caption: "仅示例 VolcanoJob 路径。",
    }),
  );
  assert.match(full, /^<figure class="mermaid-diagram">/);
  assert.match(full, /--mermaid-width:900px/);
  assert.match(full, /role="img"/);
  assert.match(full, /aria-label="调度架构"/);
  assert.match(full, /<figcaption>仅示例 VolcanoJob 路径。<\/figcaption>/);

  const captionOnly = renderToStaticMarkup(
    createElement(MermaidDiagram, { svg, caption: "图注同时作为可访问名称。" }),
  );
  assert.match(captionOnly, /^<figure class="mermaid-diagram">/);
  assert.match(captionOnly, /aria-label="图注同时作为可访问名称。"/);
  assert.match(
    captionOnly,
    /<figcaption>图注同时作为可访问名称。<\/figcaption>/,
  );

  const titleOnly = renderToStaticMarkup(
    createElement(MermaidDiagram, { svg, title: "仅标题" }),
  );
  assert.match(titleOnly, /^<figure class="mermaid-diagram">/);
  assert.match(titleOnly, /aria-label="仅标题"/);
  assert.doesNotMatch(titleOnly, /<figcaption>/);

  const bare = renderToStaticMarkup(createElement(MermaidDiagram, { svg }));
  assert.match(bare, /^<div class="mermaid-diagram">/);
  assert.match(bare, /--mermaid-width:900px/);
  assert.doesNotMatch(bare, /<figure|role="img"|<figcaption>/);
});

test("remarkMermaid converts mermaid fences with optional meta, keeps unique IDs, and leaves other code blocks intact", async () => {
  const mdx = `## Demo

\`\`\`mermaid title="主流程" caption="从输入到输出"
flowchart LR
  A[Start] --> B[End]
\`\`\`

\`\`\`ts
const x: number = 1;
\`\`\`

\`\`\`mermaid
flowchart TB
  C[Top] --> D[Bottom]
\`\`\`
`;

  const file = await compile(
    { path: "content/blog/sample/zh.mdx", value: mdx },
    {
      remarkPlugins: [
        remarkMermaid,
        [remarkStructure, { exportAs: "structuredData" }],
      ],
    },
  );
  const code = String(file);
  assert.equal((code.match(/MermaidDiagram/g) ?? []).length >= 2, true);
  assert.match(code, /title:\s*"主流程"/);
  assert.match(code, /caption:\s*"从输入到输出"/);
  assert.match(code, /const x: number = 1;/);
  assert.match(code, /language-ts/);
  assert.doesNotMatch(code, /language-mermaid/);

  const ids = [...code.matchAll(/id=\\"([^"]+-arrowhead)\\"/g)].map(
    (m) => m[1],
  );
  assert.equal(ids.length, 2);
  assert.notEqual(ids[0], ids[1]);

  const structured = file.data.structuredData as {
    contents: Array<{ content: string }>;
  };
  const allSearchText = structured.contents
    .map((item) => item.content)
    .join(" ");
  assert.doesNotMatch(allSearchText, /<svg|MermaidDiagram|arrowhead/);
});
