# Repository skills

本目录维护博客工作流与能力。本地 [research](workflow/research/SKILL.md) 编排研究计划、证据核验与总结；[channel-search](capabilities/channel-search/SKILL.md) 与 [source-read](capabilities/source-read/SKILL.md) 分别负责渠道发现、选定来源读取、混合内容单元和检索凭据。两者都不依赖 myskills。调研与搜索的可复制交付模板分别在[调研结果模板](../../example/research-brief-template.md)和[搜索结果模板](../../example/search-results-template.md)。其他跨项目能力通过 [myskills](capabilities/myskills/SKILL.md) 路由到私有 `PokIsemaine/myskills`，不复制其他私有内容到公开仓库。

## 统一约定

- **所有 skill：** 明确触发条件、输入、输出、任务边界和完成条件；保持单一职责，按渐进披露将细节下沉至 `references/`。`npm run validate` 强制校验行数上限（`capabilities` ≤ 60 行，`workflow` ≤ 80 行）及 frontmatter `name` 与目录一致（见 `scripts/skill-policy.ts`）。非内容改动优先复用现有依赖与成熟最佳实践（见根目录 [AGENTS.md](../../AGENTS.md#non-content-engineering-principle)）。
- **Workflow：** 编排阶段顺序、分支、确认节点与交接；写明何时调用哪个 capability skill，以及接收什么结果。没有必要的 capability 调用时不强行拆分。
- **Capability skill：** 围绕一个明确子任务返回可核对结果，可以包含多个步骤，不接管整个文章生命周期。
- **规则与模板：** 内容验收及禁止/建议强度由 [review-rules](../../review-rules/README.md) 定义；可复制模板放 [example](../../example/)，skill 说明何时采用。方法步骤和输入输出留在 skill，不重复维护另一份内容规则。
- **生成前的目标：** 写大纲（`discussion.md` 中的 `## Flow`）、正文、图表或局部编辑前，按下方[生成前的验收目标](#生成前的验收目标)把适用规则转成当前任务的具体目标、证据和检查方式；随共享 skill 或工具调用传递，交付时按同一目标复核。复用现有记录，不增加确认节点。
- **授权与依赖：** 沿用已有任务授权，不重复确认、不自行扩张。依赖缺失时说明未完成部分，提供能执行的替代路径；计划、静态核对和实际运行分别报告。
- **人的参与：** 流程中实际依赖人的决定、信息、权限操作或实验评价时，用字面 `[Human-in-the-Loop]` 标出，按下方约定逐项拆分；自动核对与工具执行不标为人的任务。

不要求每个入口照抄固定章节或重复本约定，以能找到并执行这些信息为准。按责任划分目录，不按文件长度或步骤数量分类。

## 生成前的验收目标

Review 规则也用于确定首稿目标。在生成或修改 flow、正文、图表之前，先读取适用规则，把它们转成当前任务可检查的目标，再开始写、画或调用生成工具；不要只在成稿后才查规则。已读取且未变化的规则可复用，已有 flow、证据表和设计卡只补缺项。

1. **确定对象与读者任务。** 写清这次交付什么、让读者理解或判断什么；局部修改只覆盖受影响部分及其上下文。
2. **选择规则与强度。** 用规则组与数字检查项的完整编码引用（例如 `RR-SEC-GENERAL.001`），便于写前目标与 review 明细对应；编码及计数契约见 [review-rules](../../review-rules/README.md#固定编码与统计单位)。Flow 对应文章核心和章节要求，正文再对应段落组织、句意/句法/衔接及图表要求；图表先按用途选类型，再读通用与对应类型规则，交互另叠加要求。证据与引用贯穿各阶段。保留禁止项的适用条件，将建议作为有取舍的设计选择。
3. **落实目标与检查方式。** 把规则写成当前对象应达到的具体结果，关联已有来源、数据或论证，并说明如何验证。不能只写“遵守 review”或复制规则全文。缺少影响结论的证据时先补证据、收窄或删除主张；需要实际成稿或渲染才能判断的项目，先安排检查方法。
4. **用同一组目标复核。** 目标随共享 skill 或生成工具调用传递；交付前回到这些目标，报告实际检查结果、未满足项和未验证项。静态核对、计划执行和实际渲染分别记录；生成工具自称完成不能代替核验。

目标直接记入当前 flow、正文安排、[图形设计卡](../../example/figure-design-template.md#生成前的验收目标)或编辑说明；小改用几行记录即可，不另建一套文件或重复填写已有证据。例如调度架构图可记录：“框表示逻辑组件，不把框数写成部署实例数；名称和职责对照已确认的 flow 核对。为方便辨认路径，本次采用带含义标签的箭头；成图后沿一条任务核对交接，并查看窄屏标签。”前者对应架构图的组件禁令，后者是本次采用的展示建议。

这一步是作者的准备与自检，不新增用户确认、独立审阅或 CI 门禁。沿用已有授权和 flow 确认节点；建议没有采用不自动构成违规。完整 review 仍按 [review-rules](../../review-rules/README.md) 的强度和结果模板报告，不能把写前目标已列出当作 `accept` 或首稿质量提升的实验证据。

## Human-in-the-Loop 的标记与减负

每个实际介入点使用 `[Human-in-the-Loop]` 加具体动作名；按一次可独立完成的决定或输入拆分，不把“人工 review”当成一个笼统步骤。区分作者决策、缺失信息、任务授权、服务权限操作和实验评价者/读者；实验参与者不默认是当前用户。重复入口可引用同一节点，不重复请求。

在对应 skill 的分支或节点表中明确：**触发条件、助手先完成什么、由谁提供什么最小输入、收到后恢复哪一步、怎样减少人的工作**。需要记录当前任务状态时使用[介入点模板](../../example/human-in-the-loop-template.md)，补入现有 flow 或实验计划；无适用节点时不另建记录，不把授权来源或私有信息写入公开正文。

每次修改 skill 或 flow，都检查能否依次通过以下方式减少人的参与，并在适用节点记下选择或必须保留的原因：

1. **自行核验。** 先查已有对话授权、文件、来源、工具与可访问权限；事实核对、类型选择、版本固定、格式/构建/渲染检查由助手执行，不能整体交给用户。
2. **先完成准备。** 提供具体版本、差异、证据、建议方案及仍缺的最小信息；不让人先替助手找资料或提出完整方案。
3. **缩小与合并请求。** 仅问确实影响结果且无法自行查明的点；同一时点可决定的独立问题可一次列清，但 flow、中文定稿、发布等不同前提的节点分别记录，不能把确认 flow 当作确认尚未存在的正文或发布。
4. **保留必要职责。** 已有授权和未变化的确认直接复用；无法自动化的作者决定、权限操作、独立 gold/分歧裁决及真实读者测试说明原因。不能为减少次数而默认同意、移除现有确认门或用模型自评分冒充人工结果。

只暂停依赖该输入的分支，继续已授权且可独立完成的工作；设计任务不提前触发执行阶段的人工任务，草稿交付也不自动要求外部创建授权。状态区分待输入、已满足（附确认或结果依据）、不适用；超时或沉默不算满足。此标记用于暴露和改进现有依赖，不新增确认门，也不代表人工时间已实测减少。

## Workflow skills

| Skill                                            | 输入 → 输出                                                                         | 分支与交接                                                                                         |
| ------------------------------------------------ | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| [research](workflow/research/SKILL.md)           | 研究问题、范围与预算 → `README.md` 调研 brief + `search-results.md` + `sources.md`  | 调用 `channel-search` 发现候选，再由 `source-read` 读取选中来源 → 核验综合；必要时回到检索补证     |
| [blog-writing](workflow/blog-writing/SKILL.md)   | 主题/修订任务 → 当前阶段的 flow、正文、预览或发布结果                               | 讨论 → flow 确认 → 中文确认 → 翻译/获授权发布；按需调用下列能力和实验流程                          |
| [figure-making](workflow/figure-making/SKILL.md) | 读者问题/主张/来源 → 已填写设计卡（独立文件或 flow 小节）、图形资产、图注与核验记录 | 意图 → 类型与来源路径 → 方法 → 工具动作 → 实际渲染核验；统一处理复用、重绘、原创、数据图与交互呈现 |
| [experiment](workflow/experiment/SKILL.md)       | 实验主张/结果 → 复现计划或固定证据与验证入口                                        | 按本地/容器/托管、计划/实跑分支；共享能力经 myskills 路由                                          |

## Capability skills

| Skill                                                                            | 输入 → 输出                                                         | 责任边界                                       |
| -------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ---------------------------------------------- |
| [brainstorming](capabilities/brainstorming/SKILL.md)                             | 模糊选题或设计 → 2–3 个方向卡、推荐与缺口                           | 只做方向发散；确认沿用调用方已有门             |
| [topic-intake](capabilities/topic-intake/SKILL.md)                               | 低信息/少资料 issue → 一手来源、认知诊断题与分流结论                | 不写正文；不依赖 issue 模板；不熟悉转学习      |
| [guided-learning](capabilities/guided-learning/SKILL.md)                         | 认知缺口 + 一手资料 → `discussion.md` 学习路径与掌握度退出判断      | 只带学与检验；不修改正文 `article-{zh,en}.mdx` |
| [html-explainer](capabilities/html-explainer/SKILL.md)                           | 具体问题 + 一手来源 → 本地 HTML 讲解页                              | 只辅助学习；不进正文；内置第三方 CLI（MIT）    |
| [content-expression-ablation](capabilities/content-expression-ablation/SKILL.md) | 稳定文本、受保护信息 → 保真编辑及检查                               | 只处理表达；完整实验交回 workflow              |
| [grilling](capabilities/grilling/SKILL.md)                                       | 待压测对象与已知事实 → 决策清单、未定缺口与下一步                   | 只追问；事实自己查，不替作者决策               |
| [knowledge-gap-issue](capabilities/knowledge-gap-issue/SKILL.md)                 | 陌生概念与上下文 → 解释、归位、草稿或 issue                         | 不因“不懂”自动授权外部写入；不跨讨论阶段改正文 |
| [channel-search](capabilities/channel-search/SKILL.md)                           | 研究缺口与搜索预算 → `search-results.md` 候选包、搜索凭据和覆盖说明 | 只做候选发现；不读取正文或做总体判断           |
| [source-read](capabilities/source-read/SKILL.md)                                 | 选定 URL/ID 与读取预算 → `sources.md` 来源单元、读取凭据和外链关系  | 读取文本/媒体/评论/代码；不做总体判断          |
| [myskills](capabilities/myskills/SKILL.md)                                       | 能力需求 → 已核验并读取的共享 skill 或依赖缺口                      | 定位与路由，不接管原任务或复制私有内容         |

本地 AI reviewer（`npm run ai-review`）由 `.github/ai-review.json` 配置，自动加载 `review-rules/`，不另维护一份内容规则。

## 安装共享 skill（按需）

Research 直接读取本地入口，无需安装。需要其他共享能力时，先准备位于 `$MYSKILLS_HOME`、仓库根目录的 `../myskills` 或 `~/myskills` 的 checkout，并核对 origin。安装脚本只建立链接，不负责 clone；只有任务需要安装时使用：

```sh
scripts/install-myskills-skills.sh --dry-run no-ai-slop review-intention
scripts/install-myskills-skills.sh no-ai-slop review-intention
scripts/install-myskills-skills.sh --check no-ai-slop review-intention
```

目标为 `${CODEX_HOME:-$HOME/.codex}/skills`，不写本仓库。名称冲突时先检查已有 skill，不自动加 `--force` 覆盖环境。
