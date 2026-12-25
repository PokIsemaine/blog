import { test } from "node:test";
import assert from "node:assert/strict";
import { compile } from "@mdx-js/mdx";
import { remarkStructure } from "fumadocs-core/mdx-plugins/remark-structure";
import { renderMermaidSvg } from "../src/lib/mermaid";
import { remarkMermaid } from "../src/lib/remark-mermaid";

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

test("reports clear file and line errors for invalid or empty Mermaid blocks", () => {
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
});

test("remarkMermaid converts mermaid fences, keeps unique IDs, and leaves other code blocks intact", async () => {
  const mdx = `## Demo

\`\`\`mermaid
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
