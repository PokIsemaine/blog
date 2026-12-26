---
name: knowledge-gap-issue
description: Use when an unfamiliar concept raised during discussion needs a short explanation and a decision about inline coverage versus a standalone blog topic. Create an issue only within existing task authorization.
---

# 知识缺口归位

先解释到足以继续当前讨论，再判断概念留在当前文章还是成为独立选题。

## 输入、输出与边界

- 输入：不理解的概念、当前上下文与文章阶段、目标仓库、已有 issue 创建或正文编辑授权。
- 输出：简短解释、放置理由，以及文章内记录位置、已有文章/issue 链接、待创建草稿或已创建 issue URL 中的一项。
- “不懂”“没听过”是解释需求，不自动授权创建 issue、修改正文或启动新调研。沿用已有授权，不重复询问。

## 做法

1. **解释并判断归属。** 一句定义或短段就能补齐当前主线时留在原文章；有独立问题、设计空间、取舍和证据需求时才考虑独立选题。临时调试、单个参数与已解释的问题不单独立项。
2. **检查选题与重复。** 独立选题按[原创贡献规则](../../../../review-rules/01-article/general.md)说明预期读者、约束下的判断和计划补充的证据。只读核对当前仓库、全部状态的 issues 和 `content/blog/`；已有覆盖时给链接，不重复创建，也不顺手重开或评论。
3. **按阶段记录。** 当前文章的局部解释在讨论阶段写入 `discussion.md`，注明建议放在哪章；只有已进入且获授权的正文编辑阶段才写回 MDX。不自动改变 `discussion.md` 中已确认大纲的主线。
4. **准备独立选题。** 使用 [issue 模板](../../../../example/knowledge-gap-issue-template.md)，只写已核实来源，未有的证据标为计划。未授权创建时交付填好的草稿；授权已具备时直接创建，不再确认。
5. **创建并核验。** 使用 `gh issue create --repo <已核对仓库> --title '调研 <概念>' --body-file <临时草稿路径>`。通过唯一临时文件传递正文，读取返回 URL 并核对 issue 内容；结果不明先只读查询，不盲目重试。`gh` 缺失、未登录或无权限时保留草稿，说明尚未创建。
6. **回到原任务。** 报告解释、归属与 URL/草稿位置；完成归位不代表开始撰写新文章。

可用的只读查重入口：`gh issue list --repo <仓库> --state all --search '<关键术语> in:title,body' --json number,title,state,url`，再用 `rg -n -i '<关键术语>' content/blog` 核对文章。CLI 无法读取时说明查重未完成，保留草稿，不能把它当作“没有重复”。

## [Human-in-the-Loop] 条件性外部创建

- **[Human-in-the-Loop] 创建授权：** 仅当任务需要真正创建 issue 且尚无授权时，助手先交付已查重的完整草稿、目标仓库和创建理由，用户只需决定是否创建该草稿；收到授权后创建并回读，已有授权直接执行。只要求解释或草稿时交付即完成，不追加创建确认，原任务继续。
- **[Human-in-the-Loop] 访问恢复：** 仅权限缺失且助手无法自行恢复时，先只读诊断并给出最小登录/权限操作，由权限持有人完成；助手验证访问恢复后再执行已授权动作。保留草稿并继续原任务，不能把未查重当作无重复；任务授权不能替代服务权限。

沿用[共用减负约定](../../README.md#human-in-the-loop-的标记与减负)。

## 完成条件

概念已解释，归属理由明确；已有覆盖有可核对链接；候选选题有草稿且明确未创建，或授权创建的 issue 已回读核验。私有信息不写入公开草稿或 issue，同一知识缺口不重复立项。
