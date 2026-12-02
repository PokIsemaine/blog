# 分层 Review 规则

按“文章核心 → 章节 flow → 段落 flow → 段内句间 flow → 具体展示”的顺序审查。第六层的证据、引用、术语和复现要求贯穿前五层，在对应主张出现时核对。

| 层级             | 目录                                                    | 要回答的问题                                     | 审查时先形成的判断                                   |
| ---------------- | ------------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------- |
| 1. 文章核心      | [01-article](01-article/)                               | 文章为谁解决什么问题，新增什么，证据支持到哪里？ | 一段话概括读者、场景、主线、贡献、证据和边界         |
| 2. 章节 flow     | [02-section-flow](02-section-flow/)                     | 每章介绍什么，为什么放在这里？                   | 逐章说明任务、前置认识、信息增量及对主线的作用       |
| 3. 段落 flow     | [03-paragraph-flow](03-paragraph-flow/)                 | 每段介绍什么，段与段如何推进？                   | 逐段写一句意图，检查它们能否连成章节论证             |
| 4. 段内句间 flow | [04-sentence-flow](04-sentence-flow/)                   | 后一句如何接住前一句，读者需要补哪一步？         | 识别因果、例证、转折、递进、限定和指代               |
| 5.1 句子展示     | [05-presentation/sentences](05-presentation/sentences/) | 一句话怎样表达才准确、直接、易懂？               | 检查主干、修饰、语态、句长和公式说明                 |
| 5.2 表格展示     | [05-presentation/tables](05-presentation/tables/)       | 表格服务什么比较或查阅任务？                     | 先区分实验数据表和非数据表，再检查字段、布局和可比性 |
| 5.3 图片展示     | [05-presentation/figures](05-presentation/figures/)     | 图要解释结构、方法，还是实验结果？               | 先区分架构图、方法图和实验数据图，再检查对应表达     |
| 6. 其他          | [06-other](06-other/)                                   | 来源、证据、术语、复现与审查条件是否成立？       | 核对引用支撑关系、版本、实验归因和访问边界           |

“文章核心的一段话”是 reviewer 对文章的概括，不是要求正文压成一段，也不是替作者补造贡献。`argument` 概括主结论，`practice` 概括核心产物/做法及其评测结果。章节和段落的意图表用于核对结构，不要求正文使用固定章节名。

上层主线或章节顺序有问题时，先定位结构问题。对同一个缺口只报告一条最直接规则，不要同时把它写成章节、段落和句子问题。独立存在的局部错误仍应指出，不能因为主线未收敛就跳过事实核对。

## 约束强度

层级说明审查什么，强度说明发现问题后如何处理。每份规则分别列出以下两部分，不按整份文件一刀切，也不新增一套目录：

| 强度     | 含义                                                                                   | 处理方式                                         |
| -------- | -------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 严格禁止 | 事实与逻辑失真、无依据的主张、违反明确内容或交付契约，以及 reviewer 自身不得采取的行为 | 有直接证据时指出具体禁止项，要求修正或提供反证   |
| 建议     | 常见的结构、表达、展示和审查方法，可按读者与场景取舍                                   | 说明收益和代价，由作者选择；不因未采纳而认定违规 |

不得将建议中的“优先”“尽量”解释成强制要求。仅提供组织或语体建议的规则会明确注明本条没有独立的内容禁止项，不为凑格式制造禁令。禁止项中的适用条件和例外同样有效，例如普通实践观察不强制消融、必要术语可以保留、已有充分论证不要求堆引用。

发现禁止项时先核对原文证据；无法确认的情况说明待核验，不直接认定作者违规。按 [review 结果模板](../example/review-result-template.md) 在 Markdown 中分别报告严格禁止项、建议和待核验事项，给出规则、准确位置、依据和修改方式。

**验收结论单独读取。** 已确认且未解决的严格禁止项给 `Review-Status: reject`；审查完成且只有建议时可给 `accept`；关键证据未核验、审查未完成时给 `incomplete`。没有审查对象由脚本给 `skipped`。CI 只解析这一行，不要求正文是 JSON，也不把 reject 改写为 accept。合并门禁取决于分支规则；Reviewer 自身的禁令不能当作文章缺陷报告。

## 各层规则

- **文章核心**：[核心概括](01-article/article-core.md)、[原创贡献](01-article/original-contribution.md)、[单一主线](01-article/single-conclusion.md)、[标题与 slug](01-article/title-slug-alignment.md)、[场景与 workload](01-article/workload-specificity.md)、[TLDR](01-article/summary.md)、[实践交付](01-article/practice-report.md)。
- **章节 flow**：[章节任务与顺序](02-section-flow/section-flow.md)、[开篇](02-section-flow/opening.md)、[问题部分](02-section-flow/problem-section.md)、[整体思路](02-section-flow/high-level-idea.md)、[实验顺序](02-section-flow/experiment-order.md)、[实验详略](02-section-flow/experiment-description.md)。
- **段落 flow**：[段落推进](03-paragraph-flow/paragraph-flow.md)、[单段意图](03-paragraph-flow/paragraph-intent.md)。
- **段内句间 flow**：[句间关系](04-sentence-flow/sentence-flow.md)。
- **句子展示**：[直接表达](05-presentation/sentences/direct-writing.md)、[学术表达](05-presentation/sentences/academic-expression.md)、[公式与符号](05-presentation/sentences/notation.md)。
- **表格展示**：[通用表格](05-presentation/tables/table.md)、[实验数据表](05-presentation/tables/experiment-table.md)、[非数据表](05-presentation/tables/non-data-table.md)。
- **图片展示**：[通用图片](05-presentation/figures/image.md)、[架构图](05-presentation/figures/architecture-diagram.md)、[方法图](05-presentation/figures/method-diagram.md)、[实验数据图](05-presentation/figures/experiment-plot.md)。
- **其他**：[证据](06-other/evidence.md)、[引用](06-other/citation.md)、[术语](06-other/terminology.md)、[消融](06-other/ablation.md)、[消融复现](06-other/reproducible-ablation.md)、[实验复现](06-other/reproducible-experiment.md)、[审查长度](06-other/article-length.md)、[PR 关联](06-other/pr-issue-link.md)。

## 加载与反馈

Reviewer 递归发现规则目录下名称符合 `[a-zA-Z0-9_-]+.md` 的文件，按完整相对路径排序。编号目录决定层级顺序；`README.md` 是索引，不作为规则加载。规则引用使用完整仓库相对路径。

规则是否适用由 `REVIEW_FACTS` 决定。表格和图片的细分规则只在存在相应媒介时进入审查，再按实际用途选择；纯概念文章不需要制造数据表或实验图。`practice` 的普通 before/after 观察不强制消融或受控实验顺序。

Review 结果、本地 `ai-review.md`、PR review comment 和 CI 摘要共用 [Markdown 模板](../example/review-result-template.md)。文章核心写一段话，flow 检查覆盖章节、段落和句间关系；严格禁止项与建议分开，缺证据的内容列为待核验。CI 只核对唯一一行 `Review-Status` 是否为 `accept`，不校验正文排版；代码块、引用块和注释里的状态示例不算。审查长度和 PR 关联仍由脚本先检查。
