---
name: myskills
description: Use when blog work needs reusable editing, review, or figure skills from the private PokIsemaine/myskills repository.
---

# 共享 skill 路由

定位并读取匹配的共享 skill，随后把控制权交还当前任务；不复制私有 skill 到公开博客仓库。研究直接使用本地 workflow [research](../../workflow/research/SKILL.md)，无需经过本路由或准备私有 checkout。

## 输入、输出与边界

- 输入：所需能力、当前任务与授权范围、可用 checkout 位置；正文或图表任务还包括适用规则、具体目标、依据和检查方式。
- 输出：核验过的 checkout、匹配 skill 的路径及已读取状态，或具体依赖缺口与可执行退路。
- 只解决能力发现与加载，不扩大成完整研究、安装或发布任务。共享方法仍受当前博客写作、证据和发布约定约束。

## 定位与加载

正文或图表任务在调用共享 skill、绘图或生成工具前，先按[写作与制图前使用](../../README.md#生成前的验收目标)核对已有目标；缺项时读取对应规则并补入原有 flow、设计卡或编辑说明。静态图也按用途读取通用与类型规则，无需调用交互 skill。将目标、证据、禁止/建议强度、当前阶段和授权边界随原任务传递，返回后由原任务按同一目标核验；不把规则留到共享 skill 生成后才读，也不为路由另加确认步骤。

1. 依次检查 `$MYSKILLS_HOME`、仓库根目录的 `../myskills`、`~/myskills`。
2. 用 `git -C <checkout> remote get-url origin` 核对远端确实为 `PokIsemaine/myskills`，不只匹配目录名；不匹配时跳过并说明。
3. 按下表定位 `skills/<name>/SKILL.md`，确认文件存在后读取，按该 skill 的适用边界继续；只加载本任务需要的能力。

同名全局 skill 不代表同一实现；交接时报告实际读取的路径，不因名称相同就跳过 origin 和内容核验。可直接读取已核验路径，不必为此覆盖全局 skill 链接。工具未安装、未启动和已查询但无结果分别报告，计划中的来源或并行分工不算实际覆盖。

需要可复现交接时，在现有记录中补上 checkout revision 和所读文件的修改／未跟踪状态；有本地修改时不能把 HEAD 当作已加载内容的版本，必要时保留所读文件的摘要或任务内快照。短任务只需内部注明本地修改，无需新增报告或确认步骤；面向读者仅交代影响结果复现的版本限制。

| 需要                     | 共享 skill               |
| ------------------------ | ------------------------ |
| 不改变作者声音的逐句编辑 | `no-ai-slop`             |
| 按意图与证据审查修改     | `review-intention`       |
| 论文结构图               | `figgenie-paper-diagram` |
| 系统论文栅格图           | `system-paper-image2`    |
| 独立 HTML 文章           | `beautiful-article`      |
| HTML 形式回答            | `answer-me-with-html`    |

## 依赖缺失时

- **[Human-in-the-Loop] 获取依赖授权（条件性）：** 助手先核对已有授权与 checkout，确需新增获取授权时先交具体仓库与外部目标路径，用户仅决定是否获取；收到授权后按下列步骤获取和加载，已有授权直接执行。
- **[Human-in-the-Loop] 私有访问恢复（条件性）：** 助手先诊断实际访问错误，能在已有授权内修复则自行处理；确需人的权限操作时，由权限持有人仅完成最小登录/访问授予，助手核验访问、origin 与 skill 路径后恢复加载。

私有 skill 不复制到公开仓库；依赖缺失时仍按下列退路完成可独立工作，不为可选 skill 停住整个任务。遵循[共用减负约定](../../README.md#human-in-the-loop-的标记与减负)。

- **无 checkout：** 已授权获取依赖且有私有仓库访问权限时，在博客仓库外执行 `gh repo clone PokIsemaine/myskills <外部目标目录>`，再核对 origin。否则说明缺失，使用当前可用工具完成可独立执行的部分；用户明确要求必须使用该 skill 时交付阻塞信息，不假装已加载。
- **缺少具体 skill：** 报告缺失路径，选择适用的已安装能力或现有工具；不在公开仓库重建私有内容，也不自动覆盖已有环境。
- **需要安装：** 只有 checkout 已准备好且任务包含安装时，才运行 `scripts/install-myskills-skills.sh <name>`。该脚本只建立链接，不能 clone；可先用 `--dry-run`，安装后用 `--check` 验证。

## 完成条件

目标路径存在、origin 已核验且内容已读取，才能报告加载完成。找不到或不能访问时，明确哪些能力未加载、原任务还能执行什么，以及恢复所需的具体依赖。
