# 写作与实验模板

文章写作、绘图与实验交付模板统一放在本目录。写作流程由 [blog-writing skill](../.agents/skills/workflow/blog-writing/SKILL.md) 规定，绘图流程由 [figure-making skill](../.agents/skills/workflow/figure-making/SKILL.md) 规定，实验交付使用 [reproducible-experiment skill](../.agents/skills/workflow/reproducible-experiment/SKILL.md)，验收标准见 [review-rules](../review-rules/)。

| 阶段     | 模板                                                      | 用途                                                 |
| -------- | --------------------------------------------------------- | ---------------------------------------------------- |
| 讨论     | [讨论记录](discussion-log-template.md)                    | 记录问题、假设、来源、反例和备选方向                 |
| Flow     | [论证型 flow](article-flow-template.md)                   | 收敛 `argument` 的主结论与证据链                     |
| Flow     | [实践分析型 flow](article-flow-template-practice.md)      | 收敛 `practice` 的产物、决策链、评测与边界           |
| 专项     | [系统设计写作](system-design-writing-template.md)         | 补充设计推导、系统演进、关键选择与图示安排           |
| 正文     | [正文写作](body-writing-template.md)                      | 将已确认的 flow 转为正文并做反向提纲检查             |
| 人工参与 | [介入点记录](human-in-the-loop-template.md)               | 触发、准备、人的最小输入、恢复与减负；仅补入已有记录 |
| Review   | [审查结果](review-result-template.md)                     | 本地报告、PR review comment 和 CI 摘要共用           |
| 实验     | [实验仓库交付](experiment-repo-template.md)               | 外部仓库的复现说明、结果索引与验证记录               |
| 实验     | [实验章节](experiment-section-template.md)                | 按主张选证据；问题、方法、观察、解释与判断           |
| 选题     | [知识缺口 issue](knowledge-gap-issue-template.md)         | 独立选题草稿；创建时仍需具备任务授权                 |
| 图形     | [图形设计卡](figure-design-template.md)                   | 意图、类型、来源路径、工具、交互设计与核验交接       |
| 编辑     | [表达消融结果](expression-ablation-result-template.md)    | 保真对照、保留版本与未采用项                         |
| 实验     | [表达实验计划](content-expression-experiment-template.md) | 外部仓库的条件、数据与独立评价协议                   |

讨论和 flow 模板按需复制到 `content/blog/<stable-slug>/discussion.md` 或 `flow.md`。Flow 经用户确认后，再创建中文正文。实验章节模板用于正文，实验仓库交付模板用于外部实验或产物仓库。
