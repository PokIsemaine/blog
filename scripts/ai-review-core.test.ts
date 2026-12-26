import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ARTICLE_LENGTH_RULE,
  ARTICLE_MAX_REVIEW_CHARACTERS,
  EXPERIMENT_ABLATION_RULE,
  EXPERIMENT_GENERAL_RULE,
  EXPERIMENT_MATERIALS_RULE,
  articleCoverageIssues,
  inspectReviewFile,
  reviewFactsForPrompt,
  ruleApplicability,
  experimentReviewSections,
} from "./ai-review-core";

const articleFile = "content/blog/example/zh.mdx";
test("deterministic facts expose the exact TLDR count and inapplicable rules", () => {
  const source = [
    "---",
    "title: Test",
    "---",
    "",
    "<TLDR>",
    "字".repeat(115),
    "</TLDR>",
    "",
    "一段纯文字说明。",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.tldr.length, 1);
  assert.equal(facts.tldr[0].units, 115);
  assert.equal(facts.tldr[0].maximum, 120);
  assert.equal(facts.hasImages, false);
  assert.equal(facts.hasTables, false);
  assert.equal(facts.hasExperimentSignals, false);
});

test("heading and list rules only apply when those structures are present", () => {
  const plain = inspectReviewFile(articleFile, "一段纯文字说明。");
  assert.equal(plain.hasHeadings, false);
  assert.equal(plain.hasLists, false);
  assert.equal(
    ruleApplicability("review-rules/02-section/headings.md", plain),
    false,
  );
  assert.equal(
    ruleApplicability("review-rules/03-paragraph/lists.md", plain),
    false,
  );

  const structured = inspectReviewFile(
    articleFile,
    [
      "## 小节",
      "",
      "说明。",
      "",
      "- 第一项",
      "- 第二项",
      "",
      "1. 第一步",
      "2. 第二步",
    ].join("\n"),
  );
  assert.equal(structured.hasHeadings, true);
  assert.equal(structured.hasLists, true);
  assert.equal(
    ruleApplicability("review-rules/02-section/headings.md", structured),
    true,
  );
  assert.equal(
    ruleApplicability("review-rules/03-paragraph/lists.md", structured),
    true,
  );
});

test("decision-only articles do not force image or ablation rules", () => {
  const source = [
    "本文没有做跨平台测试，结论是决策建议，不是性能基准。",
    "| 方案 | 成本 |",
    "| --- | --- |",
    "| A | 10 |",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.hasImages, false);
  assert.equal(facts.hasTables, true);
  assert.equal(facts.declaresNoExperiment, true);
  assert.equal(
    ruleApplicability("review-rules/05-presentation/figures/image.md", facts),
    false,
  );
  assert.equal(
    ruleApplicability("review-rules/05-presentation/tables/table.md", facts),
    true,
  );
  assert.equal(
    ruleApplicability("review-rules/02-section/problem.md", facts),
    true,
  );
  assert.equal(
    ruleApplicability("review-rules/06-other/ablation.md", facts),
    false,
  );
  assert.equal(
    ruleApplicability("review-rules/06-other/statistics.md", facts),
    false,
  );
  assert.equal(ruleApplicability(EXPERIMENT_GENERAL_RULE, facts), false);
  assert.equal(ruleApplicability(EXPERIMENT_MATERIALS_RULE, facts), false);
  assert.equal(experimentReviewSections(facts).includes("证据顺序"), false);
  assert.equal(
    ruleApplicability("review-rules/04-sentence/notation.md", facts),
    true,
  );
  assert.equal(
    ruleApplicability("review-rules/01-article/general.md", facts),
    true,
  );
});

test("statistics rules apply to reported data and practice evaluations", () => {
  const argumentData = inspectReviewFile(
    articleFile,
    "实验显示吞吐提升 20%，p95 延迟降低 15%，样本量为 30 次独立运行。",
  );
  const practiceData = inspectReviewFile(
    "content/blog/example/zh.mdx",
    "---\ntype: practice\n---\n\n成本从 10 降到 8，绝对值为每月 800 元。",
  );
  assert.equal(
    ruleApplicability("review-rules/06-other/statistics.md", argumentData),
    true,
  );
  assert.equal(
    ruleApplicability("review-rules/06-other/statistics.md", practiceData),
    true,
  );
});

test("presentation subtype rules require their corresponding medium", () => {
  const text = inspectReviewFile(articleFile, "一段正文。");
  const image = inspectReviewFile(articleFile, "![结构](/diagram.svg)");
  const table = inspectReviewFile(
    articleFile,
    "| 对象 | 职责 |\n| --- | --- |\n| A | 接收请求 |",
  );
  for (const name of [
    "architecture-diagram",
    "method-diagram",
    "experiment-plot",
  ]) {
    const rule = `review-rules/05-presentation/figures/${name}.md`;
    assert.equal(ruleApplicability(rule, text), false);
    assert.equal(ruleApplicability(rule, table), false);
    assert.equal(ruleApplicability(rule, image), true);
  }
  for (const name of [
    "experiment-table",
    "taxonomy-table",
    "comparison-table",
  ]) {
    const rule = `review-rules/05-presentation/tables/${name}.md`;
    assert.equal(ruleApplicability(rule, text), false);
    assert.equal(ruleApplicability(rule, image), false);
    assert.equal(ruleApplicability(rule, table), true);
  }
});

test("repository image and table wrappers enable their presentation rules", () => {
  for (const component of ["ScrollableFigure", "AnimatedImage"]) {
    const facts = inspectReviewFile(
      articleFile,
      `<${component} src="/x.svg" />`,
    );
    assert.equal(facts.hasImages, true, component);
    assert.equal(
      ruleApplicability("review-rules/05-presentation/figures/image.md", facts),
      true,
    );
    assert.equal(facts.hasInteractiveFigures, false);
  }
  for (const component of ["XetE2eTable", "XetUploadTable"]) {
    const facts = inspectReviewFile(articleFile, `<${component} lang="zh" />`);
    assert.equal(facts.hasTables, true, component);
    assert.equal(facts.hasImages, false);
  }
});

test("mermaid fences and MermaidDiagram enable figure rules without triggering interactive rules", () => {
  const cases = [
    ["backtick fence", "```mermaid\nflowchart LR\n  A --> B\n```"],
    ["tilde fence", "~~~mermaid\nflowchart TB\n  A --> B\n~~~"],
    [
      "fence with meta",
      '```mermaid title="整体架构" caption="控制面与数据面关系"\nflowchart LR\n  A --> B\n```',
    ],
    ["component", '<MermaidDiagram code="flowchart LR\n  A --> B" />'],
    [
      "component with props",
      '<MermaidDiagram code="flowchart LR\n  A --> B" title="图 1" />',
    ],
    [
      "fence inside JSX",
      "<Tab>\n\n```mermaid\nflowchart LR\n  A --> B\n```\n\n</Tab>",
    ],
  ] as const;

  for (const [label, source] of cases) {
    const facts = inspectReviewFile(articleFile, source);
    assert.equal(facts.hasMermaidFigures, true, label);
    assert.equal(facts.hasImages, true, label);
    assert.equal(facts.hasInteractiveFigures, false, label);
    for (const name of [
      "image",
      "mermaid",
      "architecture-diagram",
      "method-diagram",
      "experiment-plot",
    ]) {
      assert.equal(
        ruleApplicability(
          `review-rules/05-presentation/figures/${name}.md`,
          facts,
        ),
        true,
        `${label} -> ${name}`,
      );
    }
    assert.equal(
      ruleApplicability(
        "review-rules/05-presentation/figures/interactive-figure.md",
        facts,
      ),
      false,
      `${label} -> interactive-figure`,
    );
    const promptFacts = reviewFactsForPrompt(
      [{ file: articleFile, role: "article", facts }],
      ["review-rules/05-presentation/figures/image.md"],
      {
        contentComplete: true,
        diffComplete: true,
        omittedFiles: [],
        diffTruncatedFiles: [],
      },
    );
    assert.equal(promptFacts.files[0].hasMermaidFigures, true, label);
    assert.equal(promptFacts.files[0].mermaidDiagrams.length, 1, label);
    assert.equal(promptFacts.files[0].mermaidDiagrams[0].nodeCount, 2, label);
    assert.equal(promptFacts.files[0].mermaidDiagrams[0].edgeCount, 1, label);
  }
  const plainImage = inspectReviewFile(articleFile, "![静态图](/x.svg)");
  assert.equal(
    ruleApplicability(
      "review-rules/05-presentation/figures/mermaid.md",
      plainImage,
    ),
    false,
  );

  const nonTriggers = [
    ["ts fence", "```ts\nconst x = 1;\n```"],
    ["bash fence", "~~~bash\necho mermaid\n~~~"],
    [
      "nested inside 4-backtick md",
      "````md\n```mermaid\nflowchart LR\n  A --> B\n```\n````",
    ],
    ["mermaid-js fence", "```mermaid-js\nflowchart LR\n```"],
    ["inline mermaid", "正文里提到 `mermaid` 语法。"],
    ["inline component", "正文里提到 `<MermaidDiagram />` 组件。"],
  ] as const;

  for (const [label, source] of nonTriggers) {
    const facts = inspectReviewFile(articleFile, source);
    assert.equal(facts.hasMermaidFigures, false, label);
    assert.equal(facts.hasImages, false, label);
    assert.equal(
      ruleApplicability("review-rules/05-presentation/figures/image.md", facts),
      false,
      label,
    );
  }
});

test("only rendered interactive imports enable interactive figure rules", () => {
  const rule = "review-rules/05-presentation/figures/interactive-figure.md";
  for (const source of [
    'import Demo from "@/components/interactive/demo";\n<Demo />',
    'import { Demo as Chart } from "@/components/interactive/demo";\n<Chart />',
  ]) {
    const facts = inspectReviewFile(articleFile, source);
    assert.equal(facts.hasImages, true);
    assert.equal(facts.hasInteractiveFigures, true);
    assert.equal(ruleApplicability(rule, facts), true);
  }
  for (const source of [
    'import Demo from "@/components/interactive/demo";\n正文。',
    'import Demo from "@/components/interactive/demo";\n```mdx\n<Demo />\n```',
    'import Demo from "@/components/blog/tldr";\n<Demo />',
    "![静态图片](/diagram.svg)",
  ]) {
    const facts = inspectReviewFile(articleFile, source);
    assert.equal(facts.hasInteractiveFigures, false);
    assert.equal(ruleApplicability(rule, facts), false);
  }
});

test("title, slug, and thesis alignment applies to every MDX article", () => {
  const facts = inspectReviewFile(articleFile, "一段正文。");
  assert.equal(
    ruleApplicability("review-rules/01-article/general.md", facts),
    true,
  );
  assert.equal(
    ruleApplicability(
      "review-rules/01-article/general.md",
      inspectReviewFile("content/blog/example/model.ts", "export const x = 1;"),
    ),
    false,
  );
});

test("workload specificity applies to every MDX article", () => {
  const facts = inspectReviewFile(articleFile, "一段正文。");
  assert.equal(
    ruleApplicability("review-rules/01-article/general.md", facts),
    true,
  );
  assert.equal(
    ruleApplicability(
      "review-rules/01-article/general.md",
      inspectReviewFile("content/blog/example/model.ts", "export const x = 1;"),
    ),
    false,
  );
});

test("experiment-description checks apply to experiment-backed articles", () => {
  const source = [
    "实测固定一个公开模型文件，比较 Xet 与 Git LFS 的冷下载和范围读。",
    "结果显示小范围读更慢，大范围读开始占优。这是单次观察，不是重复基准测试。",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.hasExperimentSignals, true);
  assert.equal(facts.declaresNoExperiment, false);
  assert.equal(ruleApplicability(EXPERIMENT_GENERAL_RULE, facts), true);
  assert.equal(ruleApplicability(EXPERIMENT_MATERIALS_RULE, facts), true);

  const noMeasurement = inspectReviewFile(
    articleFile,
    "本文没有实测，只给出采用建议。",
  );
  assert.equal(noMeasurement.declaresNoExperiment, true);
  assert.equal(
    ruleApplicability(EXPERIMENT_GENERAL_RULE, noMeasurement),
    false,
  );
  assert.equal(
    ruleApplicability(EXPERIMENT_MATERIALS_RULE, noMeasurement),
    false,
  );
});

test("data-backed experimental articles enable experiment-order checks", () => {
  const source = [
    "实验显示完整方案相对 baseline 将吞吐提升 20%。",
    "消融实验去掉了缓存层，用于隔离该组件的贡献。",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.hasExperimentSignals, true);
  assert.equal(facts.hasDataClaims, true);
  assert.equal(facts.declaresNoExperiment, false);
  assert.equal(experimentReviewSections(facts).includes("证据顺序"), true);
});

test("practice articles use practice-report and evaluation rules without forcing ablation", () => {
  const source = [
    "---",
    "title: Practice",
    "type: practice",
    "---",
    "",
    "我们在 8 张 A100 的 spot 实例上部署 vLLM，冷启动耗时 4 分 12 秒，单次部署成本 3.2 美元。",
    "这次只记录一次运行，没有做对照实验。",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.articleType, "practice");
  assert.equal(
    ruleApplicability("review-rules/01-article/practice.md", facts),
    true,
  );
  assert.equal(
    ruleApplicability("review-rules/01-article/general.md", facts),
    true,
  );
  assert.equal(
    ruleApplicability("review-rules/06-other/ablation.md", facts),
    false,
  );
  assert.equal(experimentReviewSections(facts).includes("证据顺序"), false);
  assert.equal(ruleApplicability(EXPERIMENT_GENERAL_RULE, facts), true);
  assert.equal(ruleApplicability(EXPERIMENT_MATERIALS_RULE, facts), true);

  const argumentFacts = inspectReviewFile(
    articleFile,
    source.replace("type: practice", "type: argument"),
  );
  assert.equal(argumentFacts.articleType, "argument");
  assert.equal(
    ruleApplicability("review-rules/01-article/practice.md", argumentFacts),
    false,
  );
  assert.equal(
    experimentReviewSections(argumentFacts).includes("证据顺序"),
    true,
  );
});

test("practice articles without evaluation results only get practice-report", () => {
  const source = [
    "---",
    "title: Practice",
    "type: practice",
    "---",
    "",
    "本文记录一次部署计划，这次没有做实验，也没有可核验的评测结果。",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.articleType, "practice");
  assert.equal(
    ruleApplicability("review-rules/01-article/practice.md", facts),
    true,
  );
  assert.equal(ruleApplicability(EXPERIMENT_GENERAL_RULE, facts), false);
  assert.equal(ruleApplicability(EXPERIMENT_MATERIALS_RULE, facts), false);
  assert.equal(
    ruleApplicability("review-rules/06-other/ablation.md", facts),
    false,
  );
});

test("practice articles with a controlled comparison still get experiment checks", () => {
  const source = [
    "---",
    "title: Practice",
    "type: practice",
    "---",
    "",
    "我们用消融实验对比了两种缓存配置，吞吐提升 20%。",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.articleType, "practice");
  assert.equal(facts.hasControlledComparison, true);
  assert.equal(facts.hasDataClaims, true);
  assert.equal(experimentReviewSections(facts).includes("证据顺序"), true);
  assert.equal(
    ruleApplicability("review-rules/06-other/ablation.md", facts),
    true,
  );
  assert.equal(ruleApplicability(EXPERIMENT_GENERAL_RULE, facts), true);
  assert.equal(ruleApplicability(EXPERIMENT_MATERIALS_RULE, facts), true);
  assert.equal(ruleApplicability(EXPERIMENT_ABLATION_RULE, facts), true);
});

test("practice articles that explicitly skip ablation do not get experiment checks", () => {
  const source = [
    "---",
    "title: Practice",
    "type: practice",
    "---",
    "",
    "这次部署观察了冷启动耗时和单次成本；这次没有做消融实验，也没有对照组。",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.articleType, "practice");
  assert.equal(facts.hasControlledComparison, false);
  assert.equal(
    ruleApplicability("review-rules/06-other/ablation.md", facts),
    false,
  );
  assert.equal(experimentReviewSections(facts).includes("证据顺序"), false);
});

test("practice evaluation with no ablation still gets material and description rules", () => {
  const source = [
    "---",
    "title: Practice",
    "type: practice",
    "---",
    "",
    "我们在 8 张 A100 上评测 vLLM，吞吐提升 20%，单次成本 3.2 美元。本文没有做消融实验。",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.articleType, "practice");
  assert.equal(facts.declaresNoExperiment, false);
  assert.equal(facts.hasExperimentSignals, true);
  assert.equal(facts.hasControlledComparison, false);
  assert.equal(ruleApplicability(EXPERIMENT_GENERAL_RULE, facts), true);
  assert.equal(ruleApplicability(EXPERIMENT_MATERIALS_RULE, facts), true);
  assert.equal(ruleApplicability(EXPERIMENT_ABLATION_RULE, facts), false);
  assert.equal(
    ruleApplicability("review-rules/06-other/ablation.md", facts),
    false,
  );
});

test("practice evaluation with repeated runs is not forced into ablation", () => {
  const source = [
    "---",
    "title: Practice",
    "type: practice",
    "---",
    "",
    "我们在 8 张 A100 上评测 vLLM，重复运行 5 次，固定随机种子，吞吐中位数 1200 token/s。",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.articleType, "practice");
  assert.equal(facts.hasControlledComparison, false);
  assert.equal(
    ruleApplicability("review-rules/06-other/ablation.md", facts),
    false,
  );
  assert.equal(experimentReviewSections(facts).includes("证据顺序"), false);
  assert.equal(ruleApplicability(EXPERIMENT_GENERAL_RULE, facts), true);
  assert.equal(ruleApplicability(EXPERIMENT_MATERIALS_RULE, facts), true);
  assert.equal(ruleApplicability(EXPERIMENT_ABLATION_RULE, facts), false);
});

test("practice evaluation is not disabled by a statement that no controlled experiment was run", () => {
  const source = [
    "---",
    "title: Practice",
    "type: practice",
    "---",
    "",
    "本文没有做受控实验，只做了一次工程评测：在 8 张 A100 上，吞吐提升 20%。",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.articleType, "practice");
  assert.equal(facts.declaresNoExperiment, true);
  assert.equal(ruleApplicability(EXPERIMENT_GENERAL_RULE, facts), true);
  assert.equal(ruleApplicability(EXPERIMENT_MATERIALS_RULE, facts), true);
});

test("practice articles with an explicit attribution claim get controlled-experiment checks", () => {
  const source = [
    "---",
    "title: Practice",
    "type: practice",
    "---",
    "",
    "因为新的缓存配置，吞吐提升 20%。",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.articleType, "practice");
  assert.equal(facts.hasControlledComparison, false);
  assert.equal(facts.hasAttributionClaim, true);
  assert.equal(facts.hasDataClaims, true);
  assert.equal(
    ruleApplicability("review-rules/06-other/ablation.md", facts),
    true,
  );
  assert.equal(ruleApplicability(EXPERIMENT_ABLATION_RULE, facts), true);
  assert.equal(experimentReviewSections(facts).includes("证据顺序"), true);
});

test("english practice evaluation results get material and description rules", () => {
  const source = [
    "---",
    "title: Practice",
    "type: practice",
    "---",
    "",
    "We cut cold start from 5 minutes to 3 minutes on 8 A100 workers.",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.articleType, "practice");
  assert.equal(facts.hasDataClaims, true);
  assert.equal(ruleApplicability(EXPERIMENT_GENERAL_RULE, facts), true);
  assert.equal(ruleApplicability(EXPERIMENT_MATERIALS_RULE, facts), true);
  assert.equal(
    ruleApplicability("review-rules/06-other/ablation.md", facts),
    false,
  );
});

test("english practice attribution claims get controlled-experiment checks", () => {
  const source = [
    "---",
    "title: Practice",
    "type: practice",
    "---",
    "",
    "Because of the new cache configuration, throughput improved by 20%.",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.articleType, "practice");
  assert.equal(facts.hasAttributionClaim, true);
  assert.equal(facts.hasDataClaims, true);
  assert.equal(
    ruleApplicability("review-rules/06-other/ablation.md", facts),
    true,
  );
  assert.equal(experimentReviewSections(facts).includes("证据顺序"), true);
});

test("english practice change wording is treated as attribution", () => {
  const source = [
    "---",
    "title: Practice",
    "type: practice",
    "---",
    "",
    "The new cache configuration improved throughput by 20%.",
  ].join("\n");
  const facts = inspectReviewFile(articleFile, source);
  assert.equal(facts.articleType, "practice");
  assert.equal(facts.hasAttributionClaim, true);
  assert.equal(
    ruleApplicability("review-rules/06-other/ablation.md", facts),
    true,
  );
});

test("partial article coverage is blocking instead of a partial review", () => {
  const overlong = articleCoverageIssues([
    {
      file: articleFile,
      sourceCharacters: ARTICLE_MAX_REVIEW_CHARACTERS + 1,
      lineCount: 500,
      included: true,
      suppliedEndLine: 400,
    },
  ]);
  assert.equal(overlong.length, 1);
  assert.equal(overlong[0].severity, "blocking");
  assert.equal(overlong[0].rule, ARTICLE_LENGTH_RULE);
  assert.match(overlong[0].issue, /超过单篇 review 上限 18000/);

  const contextLimited = articleCoverageIssues([
    {
      file: articleFile,
      sourceCharacters: 5000,
      lineCount: 100,
      included: true,
      suppliedEndLine: 50,
    },
  ]);
  assert.equal(contextLimited.length, 1);
  assert.match(contextLimited[0].issue, /只提供了文章第 1-50 行/);
  assert.equal(contextLimited[0].severity, "blocking");
  assert.equal(
    articleCoverageIssues([
      {
        file: articleFile,
        sourceCharacters: 5000,
        lineCount: 100,
        included: true,
        suppliedEndLine: 100,
      },
    ]).length,
    0,
  );
});

test("experiment groups enable only the applicable sections", () => {
  const ordinary = inspectReviewFile(
    articleFile,
    "---\ntype: practice\n---\n这次评测记录部署耗时和成本，没有做对照实验。",
  );
  assert.deepEqual(experimentReviewSections(ordinary), [
    "正文与工程细节",
    "材料与运行入口",
  ]);
  assert.equal(ruleApplicability(EXPERIMENT_GENERAL_RULE, ordinary), true);
  assert.equal(ruleApplicability(EXPERIMENT_MATERIALS_RULE, ordinary), true);
  assert.equal(ruleApplicability(EXPERIMENT_ABLATION_RULE, ordinary), false);
  const controlled = inspectReviewFile(
    articleFile,
    "---\ntype: practice\n---\n消融实验比较缓存配置，吞吐提升20%。",
  );
  assert.deepEqual(experimentReviewSections(controlled), [
    "正文与工程细节",
    "材料与运行入口",
    "证据顺序",
    "消融变体",
  ]);
  assert.equal(ruleApplicability(EXPERIMENT_GENERAL_RULE, controlled), true);
  assert.equal(ruleApplicability(EXPERIMENT_MATERIALS_RULE, controlled), true);
  assert.equal(ruleApplicability(EXPERIMENT_ABLATION_RULE, controlled), true);
  const conceptual = inspectReviewFile(
    articleFile,
    "本文没有实测，只给出采用建议。",
  );
  assert.deepEqual(experimentReviewSections(conceptual), []);
  assert.equal(ruleApplicability(EXPERIMENT_GENERAL_RULE, conceptual), false);
  assert.equal(ruleApplicability(EXPERIMENT_MATERIALS_RULE, conceptual), false);
  assert.equal(ruleApplicability(EXPERIMENT_ABLATION_RULE, conceptual), false);
});
