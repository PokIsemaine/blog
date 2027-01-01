# 分层 Review 规则

按“文章核心 → 章节 → 段落 → 句子 → 表格与图片”的层级审查，既检查内容、职责与取舍，也检查结构、表达和衔接。证据、引用、术语与实验交付要求在对应主张出现时核对，不等到最后才检查。

| 层级        | 目录                                                         | 检查对象                                     | 审查依据                                             |
| ----------- | ------------------------------------------------------------ | -------------------------------------------- | ---------------------------------------------------- |
| 1. 文章核心 | [01-article](01-article/)                                    | 读者、场景、贡献、主线与边界                 | 正文中的主张、产物、证据及适用范围                   |
| 2. 章节     | [02-section](02-section/)                                    | 章节职责、材料取舍、前提与顺序，以及特定章节 | 哪章回答哪个问题、缺哪项前提；问题与实验章节另查专项 |
| 3. 段落     | [03-paragraph](03-paragraph/)                                | 单段意图、材料关系与相邻段推进               | 哪些句子服务同一目的、哪些前提或关系缺失             |
| 4. 句子     | [04-sentence](04-sentence/)                                  | 句意、句法负担、用词及相邻句关系             | 具体主语、条件、指代、推理；公式符号另查专项         |
| 5. 表格     | [05-presentation/tables](05-presentation/tables/README.md)   | 通用排版及实验、分类、方案比较               | 表头、行列、单元格、表注和可追溯数据                 |
| 6. 图片     | [05-presentation/figures](05-presentation/figures/README.md) | 通用展示及架构、方法、实验、交互图           | 边界、组件、连线、坐标、图注与实际成图               |
| 7. 其他     | [06-other](06-other/)                                        | 证据、统计、来源、术语与确定性条件           | 对应主张的来源/结果与脚本检查记录                    |

“文章核心的一段话”是 reviewer 对文章的概括，不是要求正文压成一段，也不是替作者补造贡献。`argument` 概括主结论，`practice` 概括核心产物/做法及其评测结果，`tutorial` 概括方法、适用场景与边界。章节和段落的意图表用于核对结构，不要求正文使用固定章节名。

上层主线或章节顺序有问题时，先定位结构问题。对同一个缺口只报告一条最直接规则，不要同时把它写成章节、段落和句子问题。独立存在的局部错误仍应指出，不能因为主线未收敛就跳过事实核对。

## 写作与制图前使用

这些规则也用于写作、制图前的目标准备。生成前按当前对象读取适用规则，具体步骤与交接方式见 [skill 共用约定：生成前的验收目标](../.agents/skills/README.md#生成前的验收目标)。方法留在 skill，模板留在 `example/`，本目录维护验收标准及强度；写前准备不新增内容禁令或确认节点。

## 约束强度

层级说明审查什么，强度说明发现问题后如何处理。每份规则明确区分以下两种强度，不按整份文件一刀切，也不新增一套强度目录。图片和表格采用“类型 → 组成要素 → 严格禁止／建议”，在每个要素下分别标明强度；其他规则保留“严格禁止”和“建议”两个小节。

| 强度     | 含义                                                                                   | 处理方式                                         |
| -------- | -------------------------------------------------------------------------------------- | ------------------------------------------------ |
| 严格禁止 | 事实与逻辑失真、无依据的主张、违反明确内容或交付契约，以及 reviewer 自身不得采取的行为 | 有直接证据时指出具体禁止项，要求修正或提供反证   |
| 建议     | 常见的结构、表达、展示和审查方法，可按读者与场景取舍                                   | 说明收益和代价，由作者选择；不因未采纳而认定违规 |

不得将建议中的“优先”“尽量”解释成强制要求。仅提供组织或语体建议的规则会明确注明本条没有独立的内容禁止项；图表要素只有建议时只列建议，不为凑格式制造禁令。禁止项中的适用条件和例外同样有效，例如普通实践观察不强制消融、必要术语可以保留、已有充分论证不要求堆引用。

发现禁止项时先核对原文证据；无法确认的情况说明待核验，不直接认定作者违规。按 [review 结果模板](../example/review-result-template.md) 在 Markdown 中分别报告严格禁止项、建议和待核验事项，给出规则、准确位置、依据和修改方式。

**验收结论单独读取。** 已确认且未解决的严格禁止项给 `Review-Status: reject`；审查完成且只有建议时可给 `accept`；关键证据未核验、审查未完成时给 `incomplete`。没有审查对象由脚本给 `skipped`。CI 只解析这一行，不把 reject 改写为 accept。合并门禁取决于分支规则；Reviewer 自身的禁令不能当作文章缺陷报告。

引用审查沿“具体主张／图表 → 正文引用 → 来源条目 → 原文”核对，见[引用与来源边界](06-other/citation.md)。结构校验通过、链接可访问和原文支持主张是不同结论；关键来源未能核验时列出范围与限制，不编造核验结果。

## 各层规则

- **文章核心**：[通用要求](01-article/general.md)集中主线、身份、场景与选题价值；[论证型](01-article/argument.md)、[实践型](01-article/practice.md)按文章类型叠加；[摘要与 TLDR](01-article/summary.md)独立核对。Reviewer 的核心概括格式见[结果模板](../example/review-result-template.md)。
- **章节**：[通用要求](02-section/general.md)集中职责、取舍、前提、顺序与开篇；[问题部分](02-section/problem.md)、[实验章节](02-section/experiments/)（正文与证据、材料与运行入口、消融变体）、[小标题](02-section/headings.md)分别处理专项条件。
- **段落**：[通用要求](03-paragraph/general.md)集中单段意图、材料选择、段内组织与段间推进；[分点与编号](03-paragraph/lists.md)处理列表形式和关系保真。
- **句子**：[通用要求](04-sentence/general.md)集中句意、句法、语体与句间关系；[公式与符号](04-sentence/notation.md)单独核对数学表达。
- **表格展示**：先看[类型与组成要素](05-presentation/tables/README.md)，再应用通用要求和对应类型规则。
- **图片展示**：先看[类型与组成要素](05-presentation/figures/README.md)，再应用通用要求、对应类型及交互／[Mermaid 审计](05-presentation/figures/mermaid.md)等附加规则。
- **其他**：[证据](06-other/evidence.md)、[统计与定量报告](06-other/statistics.md)、[引用](06-other/citation.md)、[术语](06-other/terminology.md)、[消融](06-other/ablation.md)、[奥卡姆剃刀](06-other/occams-razor.md)、[审查长度](06-other/article-length.md)、[PR 关联](06-other/pr-issue-link.md)。

## 固定编码与统计单位

规则组使用语义编码，具体检查项使用数字后缀。例如：

```md
<!-- review-rule: RR-SEC-GENERAL -->

## 严格禁止

- <!-- check: 001 --> 不得以套模板为由编造案例或证据。

## 建议

- <!-- check: 002 --> 指出每章回答的问题及依赖的前提。
```

完整检查项编码为 `RR-SEC-GENERAL.001`、`RR-SEC-GENERAL.002`。`RR` 是统一前缀，`SEC` 是分类，`GENERAL` 是有含义的规则组名；**点号后只用三位数字**，不再增加语义后缀。一个文件维护一个组，多个检查项共用该文件的背景和适用边界。报告按完整检查项编码给结论，组不能代替子项。

| 分类码 | 分类           | 组编码示例                                                                                                                   |
| ------ | -------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| ART    | 文章核心       | RR-ART-GENERAL、RR-ART-ARGUMENT、RR-ART-PRACTICE、RR-ART-SUMMARY                                                             |
| SEC    | 章节           | RR-SEC-GENERAL、RR-SEC-PROBLEM、RR-SEC-EXPERIMENTS、RR-SEC-EXPERIMENT-MATERIALS、RR-SEC-EXPERIMENT-ABLATION、RR-SEC-HEADINGS |
| PAR    | 段落           | RR-PAR-GENERAL、RR-PAR-LISTS                                                                                                 |
| SEN    | 句子           | RR-SEN-GENERAL、RR-SEN-NOTATION                                                                                              |
| TBL    | 表格           | RR-TBL-GENERAL、RR-TBL-EXPERIMENT、RR-TBL-TAXONOMY、RR-TBL-COMPARISON                                                        |
| FIG    | 图片           | RR-FIG-GENERAL、RR-FIG-ARCHITECTURE、RR-FIG-METHOD、RR-FIG-EXPERIMENT-PLOT、RR-FIG-INTERACTIVE                               |
| OTH    | 证据与其他要求 | RR-OTH-EVIDENCE、RR-OTH-STATISTICS、RR-OTH-CITATION、RR-OTH-ARTICLE-LENGTH 等                                                |

文件内检查项编号显式写在源文件，不按当前位置动态生成。新增项分配未使用的编号；移动、改名或调整顺序保留身份，不重排、不复用已退役编号。组职责改变、合并或拆分需记录迁移关系。强度从最近的“严格禁止／建议”标题或本项行内标记取得；建议项不能记为未通过。缺失组、重复组／检查项、非法编号、无强度或强度小节中未编号的条款会阻止加载。README、来源、设计依据与说明不计数。

检查项针对可独立给出结论的内容或确定性交付要求；判定边界、修正步骤和 reviewer 的工作方法不另凑通过数。Reviewer 约束以说明保留，报告格式见模板。每个检查项的父级适用条件与例外仍有效，不能因拆出编号就升级为无条件要求。

含显式条件、需要结合正文判断是否触发的项目，可声明 `<!-- check: 008; conditional -->`。模型只能在说明未触发的具体条件并覆盖全部候选文章后记不适用；缺失必需信息不是不适用。通用检查不可随意排除。列表、标题、图表专项和公式规则仍先按结构、媒介和用途判断。

## 通用与专项的组织

文章、章节、段落、句子的 `general.md` 集中该层级共同要求；类型或适用条件独立时另建文件，不按一句建议拆文件。文章分论证、实践与摘要，章节分问题、实验和小标题，段落分分点与编号，句子分公式符号；图表先看通用要求再叠加对应类型。实验章节按正文与证据、材料与运行入口、消融变体拆成三个规则组，脚本按组和内部小节决定适用范围；普通实践评测不因此强制消融或四类实验。

旧的文件级数字编码统一迁移如下；旧码退役，不再计数或重新使用：

| 旧编码                         | 当前组／去向                                                                                                           |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| RR-ART-001                     | 结果模板的文章核心概括与报告约束，不计入文章内容验收                                                                   |
| RR-ART-002                     | RR-ART-GENERAL 的选题价值及 RR-ART-ARGUMENT、RR-ART-PRACTICE                                                           |
| RR-ART-003、004、005           | RR-ART-GENERAL 的主线、标题与身份、场景与范围                                                                          |
| RR-ART-006、007                | RR-ART-SUMMARY、RR-ART-PRACTICE                                                                                        |
| RR-SEC-001、002、004           | RR-SEC-GENERAL                                                                                                         |
| RR-SEC-003                     | RR-SEC-PROBLEM                                                                                                         |
| RR-SEC-005、006                | RR-SEC-EXPERIMENTS                                                                                                     |
| RR-PAR-001、002                | RR-PAR-GENERAL                                                                                                         |
| RR-SEN-001、RR-TXT-001、002    | RR-SEN-GENERAL                                                                                                         |
| RR-TXT-003                     | RR-SEN-NOTATION                                                                                                        |
| RR-TBL-001、002、003、004      | RR-TBL-GENERAL、EXPERIMENT、TAXONOMY、COMPARISON，按原文件职责对应                                                     |
| RR-FIG-001、002、003、004、005 | RR-FIG-GENERAL、ARCHITECTURE、METHOD、EXPERIMENT-PLOT、INTERACTIVE，按原文件职责对应                                   |
| RR-OTH-001、002、003、004      | RR-OTH-EVIDENCE、CITATION、TERMINOLOGY、ABLATION，按原文件职责对应                                                     |
| RR-OTH-005、006、007、008      | RR-SEC-EXPERIMENT-ABLATION、RR-SEC-EXPERIMENT-MATERIALS、RR-OTH-ARTICLE-LENGTH、RR-OTH-PR-ISSUE-LINK，按原文件职责对应 |

历史文件级结果不能视为已审查所有新检查项；需要按新清单重新核对。组迁移不自动将旧结论复制到每个叶子。

## 实验章节迁移

`RR-OTH-REPRODUCIBLE-EXPERIMENT` 与 `RR-OTH-REPRODUCIBLE-ABLATION` 已并入实验章节目录；旧组码退役，不再计数或复用。原 `RR-SEC-EXPERIMENTS.001-009` 随文件移入 `experiments/general.md`，编号不变；其中 `.007` 由严格禁止调整为建议。

| 旧编码                             | 当前编码                                                   |
| ---------------------------------- | ---------------------------------------------------------- |
| RR-OTH-REPRODUCIBLE-EXPERIMENT.001 | RR-SEC-EXPERIMENT-MATERIALS.001                            |
| RR-OTH-REPRODUCIBLE-EXPERIMENT.002 | RR-SEC-EXPERIMENT-MATERIALS.002                            |
| RR-OTH-REPRODUCIBLE-EXPERIMENT.003 | RR-SEC-EXPERIMENT-MATERIALS.003                            |
| RR-OTH-REPRODUCIBLE-EXPERIMENT.004 | RR-SEC-EXPERIMENT-MATERIALS.004                            |
| RR-OTH-REPRODUCIBLE-EXPERIMENT.005 | RR-SEC-EXPERIMENT-MATERIALS.005                            |
| RR-OTH-REPRODUCIBLE-EXPERIMENT.006 | RR-SEC-EXPERIMENT-MATERIALS.006                            |
| RR-OTH-REPRODUCIBLE-EXPERIMENT.007 | RR-SEC-EXPERIMENT-MATERIALS.007                            |
| RR-OTH-REPRODUCIBLE-EXPERIMENT.008 | RR-SEC-EXPERIMENTS.004，合并进“正文与工程细节”的仓库明细项 |
| RR-OTH-REPRODUCIBLE-ABLATION.001   | RR-SEC-EXPERIMENT-ABLATION.001                             |
| RR-OTH-REPRODUCIBLE-ABLATION.003   | RR-SEC-EXPERIMENT-ABLATION.002                             |

## 条目如何避免空泛

每项要让 reviewer 指出对象、条件和核对依据。只有“更清晰”“更自然”“更聚焦”“误导”等评价词不足以认定问题；继续定位到主张、对象、条件、排序依据或语义关系，并给具体修改方式。通用原则可作有取舍的建议，不新增数量门槛或升级为禁令。已有解释、必要术语、不相关配置和允许省略的实验不能被机械补齐。

同一缺口选择最直接的适用项报告，避免在多个层级重复记问题。多个图表和语言稿仍须分别定位。同一项在一个报告中只计一次；所有适用对象核对完成才可通过或建议，至少一个已确认且未解决的禁止项记未通过，其他覆盖缺口同时说明。没有已确认禁止项而未完成必要检查时记待核验或未审查。

| 指标       | 含义                                               |
| ---------- | -------------------------------------------------- |
| 总 rule 数 | 清单内完整检查项编码数量，含脚本项；不按文件数统计 |
| 已 review  | 通过 + 建议 + 未通过的检查项数                     |
| 通过       | 全部适用对象检查完成，没有未解决禁止项或待报告建议 |
| 建议       | 全部适用检查完成，有具体建议，无未解决禁止项       |
| 未通过     | 适用禁止项有直接证据且未解决；建议强度不能记未通过 |
| 待核验     | 已开始但关键证据或渲染尚未核验，无已确认禁止项     |
| 未审查     | 适用但尚未执行                                     |
| 不适用     | 当前对象／阶段未触发适用条件，有具体原因           |

已 review = 通过 + 建议 + 未通过；总数 = 已 review + 待核验 + 未审查 + 不适用。分类和合计都由逐检查项明细计算，模型不另估总数。问题个数、图表数、语言数与规则组数不重复计入。提前拒绝、缺凭据和无文章跳过仍列出清单，未执行不能填通过；清单加载失败时计数未知。统计暴露覆盖，不能用高通过率覆盖禁令，也不证明语义判断正确。

## 加载与反馈

Reviewer 递归发现规则目录下名称符合 `[a-zA-Z0-9_-]+.md` 的文件，按完整相对路径排序。编号目录决定层级顺序；`README.md` 是索引，不作为规则加载。规则引用给出完整检查项编码和准确位置；报告组标题链接到规则文件，行内说明具体依据。

规则是否适用由 `REVIEW_FACTS` 决定。表格和图片的细分规则只在存在相应媒介时进入审查，再按实际用途选类型、按组成要素核对；混合图按子图、混合表按字段选择，交互是叠加要求。索引不注入模型，类型选择说明保留在通用规则中。反馈给出“类型／要素”和具体位置；纯概念文章不需要制造数据表或实验图。`practice` 的普通 before/after 观察不强制消融或受控实验顺序。

Review 结果、本地 `ai-review.md`、PR review comment 和 CI 摘要共用 [Markdown 模板](../example/review-result-template.md)。先给分类统计与逐检查项明细，再给文章核心、结构与表达检查及问题详情；严格禁止项与建议分开，缺证据列为待核验。报告生成器根据固定编码的明细行汇总统计，并核对编码、状态、适用对象覆盖和脚本结果；缺失/重复/未知/非法或未覆盖全部适用文章的行修复重试一次，仍不合法则 incomplete。模型判断语义仍由模型负责。CI checker 继续只核对唯一一行 `Review-Status` 是否为 `accept`；代码块、引用块和注释里的状态示例不算。审查长度和 PR 关联仍由脚本先检查。

适用的模型检查项按五个正交维度拆给独立审计 agent 并行执行（结构与核心 `structure`、实验证据与引用 `evidence`、句子与术语 `expression`、图表与 Mermaid 量化指标 `presentation`、奥卡姆剃刀 `occam`）；单维度超过 20 条时再细分。各批使用相同完整正文，只注入并评分本维度规则，每批独立校验并至多修复一次，汇总前验证所有适用项恰好覆盖一次；脚本项和确定不适用项由脚本补回。任一批不完整不能接受，已发现的禁止项保留。并行分工不缩减内容范围。
