---
name: myskills
description: Use when blog work needs reusable research, retrieval, editing, review, or figure skills from the private PokIsemaine/myskills repository.
---

# 共享 skill 路由

定位并读取匹配的共享 skill，随后把控制权交还当前任务；不复制私有 skill 到公开博客仓库。

## 输入、输出与边界

- 输入：所需能力、当前任务与授权范围、可用 checkout 位置。
- 输出：核验过的 checkout、匹配 skill 的路径及已读取状态，或具体依赖缺口与可执行退路。
- 只解决能力发现与加载，不扩大成完整研究、安装或发布任务。共享方法仍受当前博客写作、证据和发布约定约束。

## 定位与加载

1. 依次检查 `$MYSKILLS_HOME`、仓库根目录的 `../myskills`、`~/myskills`。
2. 用 `git -C <checkout> remote get-url origin` 核对远端确实为 `PokIsemaine/myskills`，不只匹配目录名；不匹配时跳过并说明。
3. 按下表定位 `skills/<name>/SKILL.md`，确认文件存在后读取，按该 skill 的适用边界继续；只加载本任务需要的能力。

| 需要                     | 共享 skill               |
| ------------------------ | ------------------------ |
| 研究与来源核验           | `research`               |
| 多来源检索               | `multi-search`           |
| 不改变作者声音的逐句编辑 | `no-ai-slop`             |
| 按意图与证据审查修改     | `review-intention`       |
| 论文结构图               | `figgenie-paper-diagram` |
| 系统论文栅格图           | `system-paper-image2`    |
| 独立 HTML 文章           | `beautiful-article`      |
| HTML 形式回答            | `answer-me-with-html`    |

## 依赖缺失时

- **无 checkout：** 已授权获取依赖且有私有仓库访问权限时，在博客仓库外执行 `gh repo clone PokIsemaine/myskills <外部目标目录>`，再核对 origin。否则说明缺失，使用当前可用工具完成可独立执行的部分；用户明确要求必须使用该 skill 时交付阻塞信息，不假装已加载。
- **缺少具体 skill：** 报告缺失路径，选择适用的已安装能力或现有工具；不在公开仓库重建私有内容，也不自动覆盖已有环境。
- **需要安装：** 只有 checkout 已准备好且任务包含安装时，才运行 `scripts/install-myskills-skills.sh <name>`。该脚本只建立链接，不能 clone；可先用 `--dry-run`，安装后用 `--check` 验证。

## 完成条件

目标路径存在、origin 已核验且内容已读取，才能报告加载完成。找不到或不能访问时，明确哪些能力未加载、原任务还能执行什么，以及恢复所需的具体依赖。
