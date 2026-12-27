---
name: brainstorming
description: Use when a new topic, article angle, skill, or design is still vague and needs 2-3 candidate directions before discussion or implementation, including triggers such as "brainstorm", "头脑风暴", "先想几个方向". Not for a settled direction that only needs execution.
---

# 方案发散

把模糊想法收敛成少量可比较的方向；不写正文、不实现、不替代现有 `discussion.md` 大纲确认。

## 输入、输出与边界

- 输入：想法或问题、读者或使用者的任务、已知约束与资料、已有文章／issue／skill。
- 输出：2–3 个有差异的方向（对象、读者任务、主张或产物、证据需求、成本与风险）、一个推荐及理由、仍缺的关键信息。
- 不新增确认门；方向确认沿用调用方已有的 `discussion.md` 大纲确认或任务确认。

## 做法

1. **先看现状。** 读仓库、已有文章／issue、相关 skill 与约束；能自己查的不问作者。
2. **一次一问。** 只问会改变方向的问题：读者任务、成功标准、不能接受的成本或范围。一次一条消息；作者要求时可合并彼此独立的问题。
3. **给差异，不给同义词。** 2–3 个方向必须在对象、证据或产物上不同；写清各自取舍，不凑数。
4. **推荐一个。** 按读者价值、信息增量、证据可得性、成本排序，给出理由和会改变推荐的条件。
5. **交回调用方。** 方向确认沿用现有 `discussion.md` 大纲或任务确认；确认后再进入讨论或实现。
6. **识别“太简单不用想”。** 一句话想法也要给出最短方向对比；但已有明确主线时直接执行，不重开头脑风暴。

## [Human-in-the-Loop] 方向选择

- **触发：** 有 2–3 个方向且取舍影响后续工作。
- **助手先完成：** 现状核对、方向卡、推荐与理由、缺口。
- **作者最小输入：** 选一个方向，或指出要改的约束。
- **恢复条件：** 选定后交给现有 flow 或任务确认，不新增一轮确认。
- **减少参与：** 能查的约束自己查；方向卡一页说完；不要求作者先写完整方案。

## 完成条件

方向数量与差异明确；推荐有理由和失效条件；缺口具体；调用方知道下一步进入哪个现有阶段。

## 来源

方法改写自 superpowers 的 `brainstorming` skill（MIT，5.1.0）：https://github.com/obra/superpowers
