# Mermaid 图表审计

<!-- review-rule: RR-FIG-MERMAID -->

适用于包含 ` ```mermaid ` / `~~~mermaid` 代码块或 `<MermaidDiagram />` 的文章，在[通用图片](image.md)和对应语义类型规则之上叠加 Mermaid 结构与复杂度审计。量化指标由 `scripts/figure-metrics.ts` 计算并随 `REVIEW_FACTS.files[].mermaidDiagrams` 提供。

## 严格禁止

- <!-- check: 001 --> **严格禁止**：不得在 Mermaid 图中虚构正文无依据的组件、调用关系、因果箭头或数字，也不得为压缩图面而省略改变语义的分支、回边或边界。

## 建议

- <!-- check: 002 --> **建议**：对照 `REVIEW_FACTS` 中的量化指标（节点数、边数、图密度、环路复杂度、子图嵌套深度、最大扇出、最长标签字符数）判断可读性；超出参考阈值（如节点 > 18、边 > 24、嵌套 > 2、扇出 > 6 或标签 > 48 字）时说明具体瓶颈，并给出拆分为总览图 + 局部图或压缩标签的改法。不把软阈值机械当作拒绝条件。
- <!-- check: 003 --> **建议**：按表达任务选图型——流程/控制流用 `flowchart`，时序交互用 `sequenceDiagram`，生命周期状态迁移用 `stateDiagram-v2`，数据/类关系用 `erDiagram` 或 `classDiagram`；避免把一切都硬塞进 `flowchart`。
- <!-- check: 004 --> **建议**：保持主方向一致（避免同一图内混用 `LR` 与 `TB`/`TD` 子图方向），使用有语义的节点 ID 与简短标签，长说明移到图注或正文。
- <!-- check: 005 --> **建议**：在图内用 `%% title: ...` 与 `%% caption: ...` 注释行声明元数据（fence meta `` title="..." caption="..." `` 仍可用，但 Orca 无法预览）：`title` 写简短图主题（不带 `图 N：` 前缀），用作无障碍名称与放大弹窗标题；`caption` 写 `图 N：…` 说明图回答的问题、主路径/虚线含义及简化范围。不要再在 Mermaid YAML frontmatter 中重复声明第二个 `title:`。自定义 `style`/`classDef` 只用于表达明确语义分组，避免无意义装饰配色。
- <!-- check: 006 --> **建议**：静态源码审计只能检查结构、语义和复杂度指标；文字截断、箭头方向、标签重叠及浅/深色和 390px 窄屏可读性须基于实际渲染结果核验，未查看渲染时标为待核验，不凭源码断言视觉缺陷。
