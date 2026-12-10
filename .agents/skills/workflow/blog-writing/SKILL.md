---
name: blog-writing
description: Use when writing, revising, translating, or publishing article artifacts under content/blog/ in this bilingual MDX blog. Not for review-rules, skill-only, or repository-documentation changes.
---

# 博客写作

协调讨论、flow、中文稿、翻译和发布。内容验收由 [review-rules](../../../../review-rules/README.md) 定义，可复制模板在 [example/](../../../../example/)，本入口只规定阶段与交接。

## 输入、输出与边界

- 输入：用户的主题或修改目标、目标读者、现有文章与证据、已确认的 flow、当前阶段和已有授权。
- 输出：当前任务范围内的讨论记录、待确认/已确认 flow、经过校验的正文与预览，或已获授权的发布结果。
- 新文章默认中文先行、`status: draft`；中文稿确认后才翻译，发布需要明确授权。用户明确指定其他语言或顺序时沿用其要求。
- **Agent 创作边界（issue #162）：** `content/blog/<slug>/flow.md`、`zh.mdx`、`en.mdx` 由人落笔，agent 不得通过编辑工具、shell、格式化器或补丁工具创建、修改、删除、重命名或改元数据；只在 `discussion.md` 或对话中提交未应用的提案、资料、问题与 review。例外仅限当前任务显式指名文件授权，不跨文件、不跨任务沿用；细则见根目录 `AGENTS.md` 的 Agent authoring boundary。Codex 与 Claude Code 的仓库权限配置（`.codex/config.toml`、`.claude/settings.json`）会同步阻止这类落盘，绕过权限的启动方式不得用于文章任务。
- 只改表达时进入表达编辑分支；改变主线、证据链或范围时回到讨论与 flow。询问或事实核对不自动授权正文修改。
- 仅修改 review-rules、skill 或仓库文档时不进入本流程，也不创建 `content/blog` 讨论或 flow。

## 准备

读 [README](../../../../README.md) 的写作、TLDR 和组件章节，以及 review-rules 索引及其各层规则，区分禁止项与建议；再核对已有文章和当前 flow。只有修改元数据或组件时才额外查 `src/lib/schema.ts`、`src/components/blog/mdx.tsx` 和 `scripts/validate-content.ts`。

**先定验收目标，再生成。** 每次写 flow、正文或制作图表前，按[写作与制图前使用](../../README.md#生成前的验收目标)把适用规则落实成当前对象的读者任务、具体目标、依据和检查方式。Flow 阶段先处理文章核心与章节；正文阶段再补段落组织、句意/句法/衔接及图表目标；图表先选类型再读通用与类型规则，交互另叠加。局部编辑只覆盖受影响内容。目标记入已有 flow、正文安排、设计卡或编辑说明，已读且未变化的规则和已有记录直接复用，不另加用户确认。

选题仍模糊或需要比较方向时，先调用 [brainstorming](../../capabilities/brainstorming/SKILL.md)；方向已定但主线、边界或证据链有争议时调用 [grilling](../../capabilities/grilling/SKILL.md)。两者只返回方向卡或决策清单，不新增确认门；确认仍走第 3 步 flow 节点。

## 阶段与确认节点

1. **确定任务分支与文章类型。** 新选题或主线变化先按[原创贡献](../../../../review-rules/01-article/general.md)核对信息增量。`argument` 交付有证据的判断，`practice` 交付一手产物、可比评测和复用边界；细则见[实践规则](../../../../review-rules/01-article/practice.md)。仅翻译或局部编辑沿用已确认选题，不重新走选题门。
2. **讨论。** 用[讨论模板](../../../../example/discussion-log-template.md)记录问题、资料、假设、反例和备选方向。需要研究或补充外部证据时，直接加载仓库内的 [research](../research/SKILL.md)，记录已有答案和决策缺口，再选择可用来源检索；按需扩展信息源，优先 headless、免鉴权入口，并报告实际覆盖、具体失败原因与访问限制。此阶段只更新 `content/blog/<slug>/discussion.md`，只读 `zh.mdx` / `en.mdx`。证据或任务信息缺失时记录缺口，不用猜测填补。
3. **收敛 flow 并确认。[Human-in-the-Loop] 确认文章 flow。** agent 把拟 flow 作为 `discussion.md` 中的未应用提案，并按类型选[论证 flow](../../../../example/article-flow-template.md)或[实践 flow](../../../../example/article-flow-template-practice.md)。明确标题、稳定 slug、读者、主线、代表性场景/workload、证据与范围；按模板保留需要的证据映射与产物入口。确认前只交付文章核心与章节安排。作者自行把确认版写入 `flow.md` 并记录 `confirmed` 后，才展开段落与句间 flow 或正文交接表。主线、证据链或范围变化要重新确认。
4. **中文正文由作者落笔。** 作者按[正文模板](../../../../example/body-writing-template.md)把已确认的 flow 写入 `zh.mdx`，agent 至多提交完整的未应用草案提案；使用 `lang: zh`、对应 `type`、稳定 `slug` 和 `status: draft`。只使用已选核心与支持材料；次要材料留在讨论。做反向提纲核对章节、段落与句间推进。身份变更按[标题与 slug 规则](../../../../review-rules/01-article/general.md)处理。
5. **校验、预览并等待中文反馈。[Human-in-the-Loop] 中文定稿。** 按下表执行检查；运行开发服务器，以实际端口打开 `/zh/blog/<slug>/` 并核对真实渲染页面。交付文件路径、可点击预览、已完成检查、证据限制与未解决问题，以及未应用的修改提案（修订由作者落笔）。中文稿尚未确认时停在这里。
6. **翻译。** 中文稿确认且任务包含翻译时，agent 提交翻译提案、作者创建 `en.mdx`；相同 slug，`lang: en`，默认 draft。保留数字、引用、术语、范围与证据强度，标题、描述和 TLDR 按目标语言重写；中文有实质修改时同步检查译文，再校验和预览。
7. **发布。[Human-in-the-Loop] 发布授权。** 只有当前任务已明确授权发布才改对应语言的状态，执行构建与导出检查。两种语言可分别发布；发布授权不自动包含 merge。PR 按[关联规则](../../../../review-rules/06-other/pr-issue-link.md)链接 issue，核验实际发布结果后再报告成功。

系统设计主题在讨论与 flow 阶段可配合[系统设计写作模板](../../../../example/system-design-writing-template.md)，选择方案推导或真实系统演进的展开方式；它补充现有 `argument` / `practice` flow，不新增文章类型或确认节点。Flow 确认后再展开关键设计小节与图。

## [Human-in-the-Loop] 作者介入点

按[共用标记与减负约定](../../README.md#human-in-the-loop-的标记与减负)处理。下表只拆解已有节点，已有确认或授权直接复用；检查和修改由助手先完成。

| 节点与触发                                                                   | 助手先完成                                                                 | 作者最小输入                                       | 恢复条件与动作                                   | 减少参与的办法／保留原因                       |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------ | ---------------------------------------------- |
| [Human-in-the-Loop] 补充关键约束：无法从现有上下文或来源核实，且影响任务范围 | 查已有资料，列明缺口、候选与推荐取值                                       | 只补充缺失的目标、限制或取舍                       | 记录后继续对应分支；独立核验继续                 | 可查事实自行查，不把每个技术选择都交给作者     |
| [Human-in-the-Loop] 首次确认 flow：新文章核心与章节已收敛                    | 把拟 flow 提案写入 `discussion.md`，含一页核心、章节、证据、边界及待决取舍 | 接受该提案并自行写入 `flow.md`，或指出具体要改之处 | 作者落盘 `flow.md` 并标为 confirmed 后才展开正文 | 一次提交完整方案；作者决定主线，助手不代确认   |
| [Human-in-the-Loop] 变更 flow：主线、证据链或范围发生实质变化                | 提交原版与提议的差异、原因及影响及未应用修订提案                           | 是否接受本次变更并自行更新 `flow.md`               | 作者更新并确认 flow 后，正文修订仍由作者落笔     | 只问变更项；局部表达和不受影响工作沿原授权继续 |
| [Human-in-the-Loop] 中文定稿：中文稿已完成检查与预览                         | 交付具体版本、预览、检查与限制；修订只给未应用提案                         | 自行落笔修订并接受当前中文稿，或列出未解决内容     | 中文稿 settled，且任务包含翻译时才翻译           | 自动检查先完成；单纯修订不重复请求 flow 确认   |
| [Human-in-the-Loop] 发布授权：准备发布且尚无明确授权                         | 给出拟发布的文章版本、语言、状态变化、检查和已知限制                       | 是否发布指定版本与语言                             | 授权后执行发布步骤并核验实际结果                 | 已有明确授权直接用；确认中文稿不自动授权发布   |

发布与 merge 分别核对任务授权；不能用一个动作的授权代替另一个。无需当前阶段执行的动作只记录后续条件，不提前请求批准。

## 按需调用与交接

| 触发                                 | 调用                                                                                   | 接收结果                                                                                 |
| ------------------------------------ | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 选题仍模糊、需要 2–3 个方向          | [brainstorming](../../capabilities/brainstorming/SKILL.md)                             | 方向卡、推荐与缺口，交回讨论／flow                                                       |
| 方向已定但主线、边界或证据有争议     | [grilling](../../capabilities/grilling/SKILL.md)                                       | 决策清单、未定缺口与下一步                                                               |
| 需要研究或补充外部证据               | workflow [research](../research/SKILL.md)                                              | `README.md` 调研 brief、`search-results.md`、`sources.md` 路径，以及结论、覆盖与未决缺口 |
| 需要共享编辑或审阅能力               | [myskills](../../capabilities/myskills/SKILL.md)                                       | 已核验的共享 skill 路径与能力边界，或依赖缺口                                            |
| 已有稳定文本，只调整表达             | [content-expression-ablation](../../capabilities/content-expression-ablation/SKILL.md) | 保真删改、未采用项及验证限制                                                             |
| 不理解的概念需要判断放在哪里         | [knowledge-gap-issue](../../capabilities/knowledge-gap-issue/SKILL.md)                 | 简短解释、文章内放置建议、已有 issue 或获授权的新 issue                                  |
| 需要制作、复用、重绘、原创或核验图形 | workflow [figure-making](../figure-making/SKILL.md)                                    | 已填写设计卡（独立文件或 flow 小节）、来源台账、图形资产、图注与实际渲染核验             |
| 文章报告实验或实践评测               | workflow [experiment](../experiment/SKILL.md)                                          | 固定证据、运行入口、验证范围；写正文前明确这些入口                                       |

研究交付使用[调研结果模板](../../../../example/research-brief-template.md)，候选发现使用[搜索结果模板](../../../../example/search-results-template.md)。

正文图形素材在讨论中登记来源、许可与修改计划；选入正文后落地到 `public/blog-assets/<slug>/` 并使用根相对路径，绘图方法、来源路径、工具选择和实际渲染核验统一交给 [figure-making](../figure-making/SKILL.md)，再按[图片规则](../../../../review-rules/05-presentation/figures/image.md)核对。调用绘图 workflow、其他能力或工具时，把当前阶段、授权范围、适用规则与目标、证据和检查方式一并交接；接收结果后仍按这些目标核验。绘图 workflow 不改变当前讨论/正文阶段。

## 校验与完成条件

| 改动                   | 检查                                                                        |
| ---------------------- | --------------------------------------------------------------------------- |
| Markdown 计划或文档    | 对改动文件做格式检查，运行 `npm run validate`                               |
| MDX 正文               | 格式检查、`npm run validate`、`npm run build`，并核对开发预览               |
| 组件或代码，或准备发布 | 加跑 `npm run lint`、`npm test`、`npm run typecheck`、`npm run test:export` |

使用项目 Prettier 格式化本次改动文件，避免全仓格式化带出无关修改。开发预览可以包含 draft，生产导出仍排除 draft。无法启动或查看预览时交付现有结果并说明待核验，不把文件路径当作已验证网页。

当前阶段的交付物和检查齐备、未验证部分已说明即完成本阶段；等用户确认本身是有效交接，不自动推进到翻译或发布。仅做表达修改时，修改已授权的正文并复查，不重新创建整套讨论；发现主线变化则退回 flow。

交付前逐项对照写前目标，区分已检查、未满足和未验证；有差异先修正或说明缺口，再报告结果。不能以读过规则、列过目标或工具已生成代替正文和实际渲染核验。

review 必须由与作者不同的单独 agent 执行（Codex `reviewer` 自定义 agent 或 Claude `reviewer` subagent），作者 agent 的自审不计入 review、不能产生 accept；无独立 agent 时状态记 incomplete。AI review 由独立系统执行，天然满足隔离。审阅用 [review 结果模板](../../../../example/review-result-template.md)：按分类逐 RR 编码列明所有规则、适用文章和具体条目、依据与结果，汇总总数/已 review/通过/建议/未通过/待核验/未审查/不适用；不按问题或图表个数重复计数。写前目标沿用同一编码及条目便于回查。按规则强度报告结论；禁止项未解决或审查未完成不得报 accept。缺少资料、工具或共享 skill 时说明具体依赖和可执行替代方法，沿用已有授权继续可独立完成的工作，不扩大任务。
