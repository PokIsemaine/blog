---
name: content-expression-ablation
description: Use when stable text needs expression ablation, compression, or comparison without changing facts, evidence, scope, or its argument/practice spine. For controlled method or reader experiments use content-expression-experiment.
---

# 表达保真消融

围绕一段稳定文本，去掉表达负担并核对含义；不同时改主张、补证据或重排文章论证。

## 输入、输出与边界

- 输入：原文与位置、待比较变体（若有）、目标读者、编辑目标、受保护信息和允许写回的范围。受保护信息包括事实、数字、单位、引用、定义、条件、不确定性、因果关系，以及实践产物、协议与结果。
- 输出：最小 diff 或保留版本、每个候选的保真检查、未采用与耦合改动、未验证范围。
- 适用于压缩、删空话、判断必要句；不承担新文写作、事实研究、翻译或完整对照实验。实验转交 [content-expression-experiment](../../workflow/content-expression-experiment/SKILL.md)。
- 分析请求只交付建议；任务已授权编辑时写回指定范围。文章讨论阶段将解释与建议留在 discussion；不跨越 [blog-writing](../../workflow/blog-writing/SKILL.md) 的正文确认节点。

## 做法

1. **读规则并固定基线。** 生成变体前先读本次适用的[句子规则](../../../../review-rules/04-sentence/general.md)、[术语](../../../../review-rules/06-other/terminology.md)与[证据](../../../../review-rules/06-other/evidence.md)要求；涉及段落组织或承接时补读段落通用规则。按[生成前的验收目标](../../README.md#生成前的验收目标)保留原文 `A0`，把受保护信息、要减轻的表达负担及检查方式记入已有编辑说明；小改几行即可，不另建表或重新确认 flow。主线不明确且不同读法会导致不同修改时先澄清。
2. **选择负担。** 一次处理一个主要维度：重复、句法、术语、衔接、修饰或主体不明。必要重复、条件和定义不因看起来冗长就删除。
3. **生成或接收最小变体。** 已提供变体时直接对照，不另改一版。记录位置、动作、不能丢的信息与 `A1` 等变体。不可避免地改变多个维度时标记耦合，不归因于单一操作。
4. **逐项核对。** 按写前目标对照原文检查事实、主线关系、范围与强度、术语和指代、语体及句法。按所选规则的实际强度判断，不把个人偏好当作错误；列出目标尚未满足或无法验证的部分。
5. **重组再检。** 任何受保护信息失真就回退该变体；通过的删改组合后重新核对上下文。先选认知负担更低的版本，再考虑字数，不为了短而让读者补条件。
6. **交付或写回。** 使用[消融结果模板](../../../../example/expression-ablation-result-template.md)。获授权写回后保留元数据、状态和语言，按写作流程执行对应格式与内容检查。

## 完成条件

**[Human-in-the-Loop] 消除影响编辑的主线歧义（条件性）。** 仅当现有上下文无法消除歧义、不同解释会改变主张或编辑范围时触发。助手先给出两种读法、对应最小改动及推荐，作者只需指定本次含义或范围，再恢复编辑；无歧义的已授权段落继续。事实核对与保真检查由助手完成，局部表达改动不重复确认 flow；实质主线变化交回 [blog-writing 的变更节点](../../workflow/blog-writing/SKILL.md#human-in-the-loop-作者介入点)。

原文与变体可对照，保留的编辑均通过保真检查，组合版本无悬空指代或主线变化，失败/耦合操作与限制已说明。没有独立读者测试时只报告文本检查结果，不声称实证证明更易读；需要测量时返回实验 workflow。

例：“在本文测试的两个负载下，动态批处理在不违反尾延迟约束时提高吞吐量。”前面的“需要指出的是”可以测试删除，但“两个负载”与“尾延迟约束”是受保护范围和条件。
