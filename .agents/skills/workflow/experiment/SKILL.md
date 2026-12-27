---
name: experiment
description: Use when an article reports experiments, benchmarks, ablations, data analysis, or practice evaluations and needs pinned evidence, material delivery, and a verified run path. Do not use for conceptual articles with no runnable evidence.
---

# 实验设计与交付

把文章主张连接到固定版本的代码、数据和原始结果，让读者知道能重跑什么、怎样运行、如何判断成功。沿用 `blog-writing` 的讨论（`discussion.md` 大纲）与写作阶段；实验工程放外部仓库（`practice` 已有产物仓库时直接复用）。

## 输入与交付

开始前明确待验证主张、比较对象、workload、指标与已有材料；缺失项标为待验证计划。

- **运行分支交付：** 仓库/结果包 URL 或固定路径；代码 commit、数据 revision/checksum、容器 digest 或环境锁定；`README.md` / `REPRODUCE.md`（按[实验仓库模板](../../../../example/experiment-repo-template.md)）；结果索引与原始产物；含已完成与未验证范围的验证记录。
- **方案分支交付：** 在 `discussion.md` 的大纲小节或实验仓库 `EXPERIMENT_PLAN.md` 写明入口选择、运行顺序、待补条件与未验证范围；不建空仓库，不自动跑实验。

按需调用 [research](../research/SKILL.md)、[figure-making](../figure-making/SKILL.md) 或 [myskills](../../capabilities/myskills/SKILL.md)。

## 先定主张与运行顺序

- **主张与反主张：** 给每条主张 ID，写明要排除的反主张与最低可信证据。
- **must-run 与可选：** 仅保留能改变判断的实验；其余删除或移作可选。
- **执行顺序：** 默认 `sanity → baseline → main → ablation → polish`（正文仍按[证据顺序](../../../../review-rules/02-section/experiments/general.md#证据顺序)组织）。
- **阶段门与追踪：** 每阶段写成功信号、失败解释、成本上限；多运行建 run tracker。

## 流程

1. **确定证据边界和入口：** 区分预制展示、小规模检查和完整重跑；不自动创建付费资源。
2. **准备固定版本仓库：** 固定代码 commit、数据 revision/checksum、环境锁定与评测协议。
3. **运行并归档：** 保存配置、日志、指标与校验值；用结果索引关联文章数字与原始证据。
4. **干净环境验收与交付：** 按读者入口复跑；按[完整性检查](references/integrity-audit.md)核对数字（PASS/WARN/FAIL），FAIL 不入正文。正文只留决策相关设置、分析与固定链接。

## 验收边界与 [Human-in-the-Loop]

- 预制 demo 或小规模检查不能冒充完整性能证据；跨机器不承诺相同绝对指标。
- 完整性检查 WARN 时收窄措辞或标未验证；不可复现或依赖私有隐藏状态时说明缺口。
- **[Human-in-the-Loop] 资源授权：** 超出已有费用/运行范围时先交预估费用、时长与本地替代方案，由用户定预算上限；已有授权直接复用。
- **[Human-in-the-Loop] 权限操作：** 仅数据/服务不可访问时由权限持有人完成最小授权，助手重试只读核验后恢复。

## 按需查规则

- [实验材料与运行入口](../../../../review-rules/02-section/experiments/materials.md)
- [实验章节／正文与工程细节](../../../../review-rules/02-section/experiments/general.md#正文与工程细节)
- 受控比较、消融或因果归因另查：[证据顺序](../../../../review-rules/02-section/experiments/general.md#证据顺序)、[消融变体](../../../../review-rules/02-section/experiments/ablation.md)、[消融分析](../../../../review-rules/06-other/ablation.md)。
