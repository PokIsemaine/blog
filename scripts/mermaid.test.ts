import { test } from "node:test";
import assert from "node:assert/strict";
import { compile } from "@mdx-js/mdx";
import { remarkStructure } from "fumadocs-core/mdx-plugins/remark-structure";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  buildMermaidConfig,
  estimateMermaidHeight,
  extractSvgWidth,
  MermaidDiagram,
} from "../src/components/blog/mermaid-diagram";
import { validateMermaidSource } from "../src/lib/mermaid";
import { parseMermaidMeta, remarkMermaid } from "../src/lib/remark-mermaid";

test("validateMermaidSource accepts valid flowcharts including official syntax variants", () => {
  const complex = `flowchart TB
    subgraph queue["等待队列 (Queue)"]
      direction LR
      A(["作业提交: 8 GPU"]) --> B[("队列存储")]
    end
    B <-->|双向同步| C{"资源充足?"}
    C -->|是| D["Gang 调度器<br/>(默认路径)"]
    C -.->|否| E[["抢占/回填评估"]]
    D ---> E
    E --o F[观察者]
    F ~~~ G[隐式对齐]
    A -. 可选配置 .-> G
    classDef key fill:#e6f4ee,stroke:#146b52
    class D key`;
  assert.equal(validateMermaidSource(complex), complex);

  const withFrontmatter = `---
title: 示例
config:
  theme: base
---
flowchart LR
  A[输入] --> B[输出]`;
  assert.equal(validateMermaidSource(withFrontmatter), withFrontmatter);

  const withSingleDirective = `%%{init: {'flowchart': {'curve': 'basis'}}}%%
flowchart LR
  A --> B`;
  assert.equal(validateMermaidSource(withSingleDirective), withSingleDirective);

  const withMultiLineDirective = `%%{
  init: {
    "theme": "base"
  }
}%%
flowchart LR
  A --> B`;
  assert.equal(
    validateMermaidSource(withMultiLineDirective),
    withMultiLineDirective,
  );

  const withMultiLineQuote = `flowchart LR
  A["第一行
end
A -->
第二行"] --> B[完成]`;
  assert.equal(validateMermaidSource(withMultiLineQuote), withMultiLineQuote);

  assert.equal(
    validateMermaidSource("flowchart LR\r\n  A --> B\r\n"),
    "flowchart LR\n  A --> B",
  );
});

test("validateMermaidSource accepts other official Mermaid diagram types", () => {
  const samples = [
    `sequenceDiagram
      Client->>Scheduler: 提交作业
      Scheduler-->>Client: 已入队`,
    `classDiagram
      class Scheduler {
        +schedule()
      }`,
    `stateDiagram-v2
      [*] --> Pending
      Pending --> Running`,
    `erDiagram
      JOB ||--o{ POD : spawns`,
    `gantt
      title 调度阶段
      section 执行
      任务 A :a1, 2026-01-01, 2d`,
    `pie title 分布
      "A" : 40
      "B" : 60`,
    `xychart-beta
      title "Throughput"
      x-axis [1, 2, 3]
      bar [10, 20, 30]`,
    `gitGraph
      commit
      branch feat`,
    "info",
  ];

  for (const sample of samples) {
    assert.equal(validateMermaidSource(sample), sample);
  }
});

test("validateMermaidSource reports clear file and line errors for invalid blocks", () => {
  assert.throws(
    () => validateMermaidSource("   \n  ", { location: "demo/zh.mdx:10" }),
    /demo\/zh\.mdx:10: Mermaid code block is empty/,
  );

  assert.throws(
    () =>
      validateMermaidSource("%% only a comment\n", {
        location: "demo/zh.mdx:11",
      }),
    /demo\/zh\.mdx:11: Mermaid code block has no diagram content/,
  );

  assert.throws(
    () =>
      validateMermaidSource("not valid mermaid at all", {
        location: "demo/zh.mdx:12",
      }),
    /demo\/zh\.mdx:12: unrecognized Mermaid diagram header/,
  );

  assert.throws(
    () =>
      validateMermaidSource("flowchart LR\n  %% only a comment\n", {
        location: "demo/zh.mdx:15",
      }),
    /demo\/zh\.mdx:15: Mermaid diagram has no body content/,
  );

  assert.throws(
    () =>
      validateMermaidSource("---\ntitle: unclosed\nflowchart LR\n  A --> B", {
        location: "demo/zh.mdx:18",
      }),
    /demo\/zh\.mdx:18: unclosed Mermaid YAML frontmatter/,
  );

  assert.throws(
    () =>
      validateMermaidSource("%%{\ninit: {}\nflowchart LR\n  A --> B", {
        location: "demo/zh.mdx:19",
      }),
    /demo\/zh\.mdx:19: unclosed Mermaid directive/,
  );

  assert.throws(
    () =>
      validateMermaidSource("flowchart LR\n  subgraph G1\n    A --> B\n", {
        location: "demo/zh.mdx:20",
      }),
    /demo\/zh\.mdx:20: unbalanced subgraph\/end block \(1 unclosed\)/,
  );

  assert.throws(
    () =>
      validateMermaidSource("flowchart LR\n  A --> B\n  end\n", {
        location: "demo/zh.mdx:25",
      }),
    /demo\/zh\.mdx:25: unexpected "end" without matching "subgraph" \(line 3\)/,
  );

  for (const badLine of [
    "A -->",
    "A-->",
    "A -->|label|",
    "A -.->",
    "A ==>",
    "A ---",
    "A --o",
    "A ~~~",
  ]) {
    assert.throws(
      () =>
        validateMermaidSource(`flowchart LR\n  ${badLine}\n`, {
          location: "demo/zh.mdx:30",
        }),
      /demo\/zh\.mdx:30: incomplete edge missing target node/,
      badLine,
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

test("extractSvgWidth handles negative viewBox origins, commas, and width fallback", () => {
  assert.equal(
    extractSvgWidth('<svg viewBox="-8 -8 842.5 320" width="100%"></svg>'),
    842.5,
  );
  assert.equal(extractSvgWidth('<svg viewBox="0, 0, 640, 240"></svg>'), 640);
  assert.equal(extractSvgWidth('<svg width="512px"></svg>'), 512);
  assert.equal(extractSvgWidth('<svg width="100%"></svg>'), undefined);
});

test("buildMermaidConfig enforces strict security, dagre smooth curves, and light/dark palettes", () => {
  const light = buildMermaidConfig(false);
  const dark = buildMermaidConfig(true);

  for (const config of [light, dark]) {
    assert.equal(config.startOnLoad, false);
    assert.equal(config.securityLevel, "strict");
    assert.equal(config.theme, "base");
    assert.equal(config.flowchart?.curve, "basis");
    assert.equal(config.flowchart?.htmlLabels, true);
  }

  assert.equal(light.themeVariables?.darkMode, false);
  assert.equal(dark.themeVariables?.darkMode, true);
  assert.notEqual(
    light.themeVariables?.primaryColor,
    dark.themeVariables?.primaryColor,
  );
  assert.notEqual(
    light.themeVariables?.edgeLabelBackground,
    dark.themeVariables?.edgeLabelBackground,
  );
});

test("MermaidDiagram SSR emits semantic figure, placeholder, and noscript code fallback", () => {
  const code = "flowchart LR\n  A[Start] --> B[End]";

  const full = renderToStaticMarkup(
    createElement(MermaidDiagram, {
      code,
      title: "调度架构",
      caption: "仅示例 VolcanoJob 路径。",
    }),
  );
  assert.match(full, /^<figure class="mermaid-diagram">/);
  assert.match(full, /class="mermaid-diagram__placeholder"/);
  assert.match(full, /style="min-height:\d+px"/);
  assert.match(full, /aria-busy="true"/);
  assert.match(full, /role="img"/);
  assert.match(full, /aria-label="调度架构"/);
  assert.match(
    full,
    /<noscript><pre class="mermaid-diagram__fallback"><code>flowchart LR\n  A\[Start\] --&gt; B\[End\]<\/code><\/pre><\/noscript>/,
  );
  assert.match(full, /<figcaption>仅示例 VolcanoJob 路径。<\/figcaption>/);

  const captionOnly = renderToStaticMarkup(
    createElement(MermaidDiagram, {
      code,
      caption: "图注同时作为可访问名称。",
    }),
  );
  assert.match(captionOnly, /^<figure class="mermaid-diagram">/);
  assert.match(captionOnly, /aria-label="图注同时作为可访问名称。"/);
  assert.match(
    captionOnly,
    /<figcaption>图注同时作为可访问名称。<\/figcaption>/,
  );

  const titleOnly = renderToStaticMarkup(
    createElement(MermaidDiagram, { code, title: "仅标题" }),
  );
  assert.match(titleOnly, /^<figure class="mermaid-diagram">/);
  assert.match(titleOnly, /aria-label="仅标题"/);
  assert.doesNotMatch(titleOnly, /<figcaption>/);

  const bare = renderToStaticMarkup(createElement(MermaidDiagram, { code }));
  assert.match(bare, /^<div class="mermaid-diagram">/);
  assert.match(bare, /class="mermaid-diagram__placeholder"/);
  assert.doesNotMatch(bare, /<figure|role="img"|<figcaption>/);
});

test("estimateMermaidHeight returns bounded deterministic heights by diagram shape", () => {
  const shortLr = estimateMermaidHeight("flowchart LR\n  A --> B");
  const tallTb = estimateMermaidHeight(
    `flowchart TB\n${Array.from({ length: 14 }, (_, i) => `  N${i} --> N${i + 1}`).join("\n")}`,
  );
  assert.ok(shortLr >= 180 && shortLr <= 560);
  assert.ok(tallTb > shortLr);
  assert.ok(tallTb <= 560);
});

test("remarkMermaid outputs MermaidDiagram code props, keeps other blocks intact, and excludes source from search", async () => {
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
  const compiled = String(file);
  assert.equal((compiled.match(/MermaidDiagram/g) ?? []).length >= 2, true);
  assert.match(compiled, /code:\s*"flowchart LR\\n  A\[Start\] --> B\[End\]"/);
  assert.match(compiled, /title:\s*"主流程"/);
  assert.match(compiled, /caption:\s*"从输入到输出"/);
  assert.match(compiled, /const x: number = 1;/);
  assert.match(compiled, /language-ts/);
  assert.doesNotMatch(compiled, /language-mermaid/);

  const structured = file.data.structuredData as {
    contents: Array<{ content: string }>;
  };
  const allSearchText = structured.contents
    .map((item) => item.content)
    .join(" ");
  assert.doesNotMatch(
    allSearchText,
    /<svg|MermaidDiagram|flowchart|Start|End|Top|Bottom|-->/,
  );

  await assert.rejects(
    () =>
      compile(
        {
          path: "content/blog/bad/zh.mdx",
          value: "```mermaid\nflowchart LR\n  A -->\n```\n",
        },
        { remarkPlugins: [remarkMermaid] },
      ),
    /content\/blog\/bad\/zh\.mdx:1: incomplete edge missing target node/,
  );
});
