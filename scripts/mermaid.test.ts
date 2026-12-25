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
  for (const edgeMatch of svg.matchAll(
    /<polyline class="edge"[^>]*points="([^"]+)"/g,
  )) {
    const maxY = Math.max(
      ...edgeMatch[1]
        .trim()
        .split(/\s+/)
        .map((pair) => Number(pair.split(",")[1])),
    );
    assert.ok(
      maxY <= sgBottom + 1,
      `edge wrapped below subgraph bottom (${maxY} > ${sgBottom})`,
    );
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
