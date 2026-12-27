import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  analyzeMermaidDiagram,
  extractArticleMermaidMetrics,
  inspectArticleFigureMetrics,
  inspectStaticImageMetrics,
} from "./figure-metrics";

test("analyzeMermaidDiagram computes flowchart complexity metrics and threshold warnings", () => {
  const simple = analyzeMermaidDiagram(
    `flowchart LR
  A[输入] --> B[处理] --> C[输出]`,
    { title: "流程", caption: "简单三步流程" },
    10,
  );
  assert.equal(simple.diagramType, "flowchart");
  assert.equal(simple.direction, "LR");
  assert.equal(simple.nodeCount, 3);
  assert.equal(simple.edgeCount, 2);
  assert.equal(simple.maxNestingDepth, 0);
  assert.equal(simple.hasMixedDirection, false);
  assert.deepEqual(simple.warnings, []);

  const complex = analyzeMermaidDiagram(
    `flowchart TB
  subgraph L1["Outer"]
    direction LR
    subgraph L2["Mid"]
      subgraph L3["Inner"]
        A["${"很".repeat(52)}"] --> B & C & D & E & F & G & H
      end
    end
  end`,
    {},
    20,
  );
  assert.equal(complex.maxNestingDepth, 3);
  assert.equal(complex.maxFanOut, 7);
  assert.equal(complex.hasMixedDirection, true);
  assert.ok(complex.warnings.some((w) => w.includes("maxNestingDepth=3")));
  assert.ok(complex.warnings.some((w) => w.includes("maxFanOut=7")));
  assert.ok(complex.warnings.some((w) => w.includes("maxLabelChars=")));
  assert.ok(
    complex.warnings.some((w) => w.includes("mixed layout directions")),
  );
  assert.ok(
    complex.warnings.some((w) => w.includes("missing both title and caption")),
  );
});

test("analyzeMermaidDiagram supports sequenceDiagram and stateDiagram-v2", () => {
  const seq = analyzeMermaidDiagram(
    `sequenceDiagram
  participant C as Client
  participant S as Server
  C->>S: Request
  alt cache hit
    S-->>C: Cached
  end`,
    { title: "时序" },
  );
  assert.equal(seq.diagramType, "sequencediagram");
  assert.equal(seq.nodeCount, 2);
  assert.equal(seq.edgeCount, 2);
  assert.equal(seq.maxNestingDepth, 1);

  const state = analyzeMermaidDiagram(
    `stateDiagram-v2
  [*] --> Idle
  Idle --> Running : start
  Running --> [*] : stop`,
    { title: "状态" },
  );
  assert.equal(state.diagramType, "statediagram-v2");
  assert.equal(state.nodeCount, 2);
  assert.equal(state.edgeCount, 3);
});

test("extractArticleMermaidMetrics handles fences and MermaidDiagram JSX", () => {
  const source = `---
title: Demo
---

\`\`\`mermaid title="图一"
flowchart LR
  A --> B
\`\`\`

<MermaidDiagram code="flowchart TB\n  X --> Y" caption="图二" />
`;
  const metrics = extractArticleMermaidMetrics(source);
  assert.equal(metrics.length, 2);
  assert.equal(metrics[0].hasTitle, true);
  assert.equal(metrics[1].hasCaption, true);
});

test("inspectStaticImageMetrics reports SVG and raster image metrics", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "figure-metrics-"));
  t.after(() => rm(dir, { recursive: true, force: true }));

  const svgPath = join(dir, "tiny.svg");
  await writeFile(
    svgPath,
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="200" viewBox="0 0 800 200">
  <rect x="0" y="0" width="100" height="50" />
  <text x="10" y="20" font-size="9">Small label</text>
</svg>`,
  );
  const svgMetrics = await inspectStaticImageMetrics(svgPath, "/tiny.svg");
  assert.equal(svgMetrics.type, "svg");
  assert.equal(svgMetrics.width, 800);
  assert.equal(svgMetrics.height, 200);
  assert.equal(svgMetrics.aspectRatio, 4);
  assert.equal(svgMetrics.svgTextCount, 1);
  assert.equal(svgMetrics.minFontSizePx, 9);
  assert.ok(svgMetrics.warnings.some((w) => w.includes("aspectRatio=4")));
  assert.ok(svgMetrics.warnings.some((w) => w.includes("minFontSizePx=9")));

  // 1x1 PNG buffer decoded by image-size.
  const pngPath = join(dir, "pixel.png");
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  );
  await writeFile(pngPath, png);
  const pngMetrics = await inspectStaticImageMetrics(pngPath, "/pixel.png");
  assert.equal(pngMetrics.type, "png");
  assert.equal(pngMetrics.width, 1);
  assert.equal(pngMetrics.height, 1);
  assert.ok(pngMetrics.warnings.some((w) => w.includes("width=1")));

  const combined = await inspectArticleFigureMetrics(
    `![SVG](/tiny.svg)\n\n\`\`\`mermaid\nflowchart LR\n  A --> B\n\`\`\``,
    "content/blog/demo/article-zh.mdx",
    dir,
  );
  assert.equal(combined.mermaidDiagrams.length, 1);
  assert.equal(combined.staticImages.length, 1);
  assert.ok(combined.warnings.length >= 2);
});
