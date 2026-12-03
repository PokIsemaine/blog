---
name: interactive-experiment-figure
description: Use when a technical article needs to decide whether parameter exploration justifies an interactive figure, and to design or validate that figure. Do not use for decorative animation or ordinary static charts.
---

# 交互实验图设计与核验

完成一个图形子任务：先判断交互是否提供信息增量，再交付可实现、可核对的设计或已有实现的核验结果。

## 输入、输出与边界

- 输入：读者问题、文章主线、可用数据或模型、基线与范围、计划使用的位置；核验现有实现时还需要组件及可访问预览。
- 输出：形式选择及理由；需要交互时交付设计卡、模型/数据来源、控件与静态降级方案；已实现时另交验证记录。
- 静态比较、固定过程用静态图、分步图或短动画即可；只有需要测试参数、阈值或反事实时引入交互。不生成新的实验结论，也不默认实现或发布组件。

## 做法

开始设计前，先按[写作与制图前使用](../../README.md#生成前的验收目标)读取通用图片与对应内容类型规则，决定采用交互时再叠加交互规则。把读者问题、具体目标、证据与检查方式写入已有设计说明或设计卡；区分禁止项与采用的建议，再执行以下步骤。

1. **选形式。** 写清读者要回答的问题。静态形式足够时，随替代方案交付适用规则、验收目标及后续检查方式后结束，不为满足 skill 名称制造交互；不填写无关的交互模型和控件。
2. **填写设计卡。** 使用 [example/figure-design-template.md](../../../../example/figure-design-template.md)，关联输入、结果、基线、假设与证据；区分实测、解析模型和模拟。
3. **定义模型与控件。** 先确定可复核的数据表或状态函数，再定义参数、预设、默认状态和重置；只有真实时间序列才设计播放/暂停、单步与时间轴。优先让一个主变量承担比较，其他变量用固定值或命名预设。
4. **核对实现。** 任务包含实现时再写组件，向实现工具传递设计目标与证据，分别检查模型边界与渲染。按写前目标核对浅/深色、窄屏、键盘、减少动态效果、静态摘要和单位；没有实现或无法访问预览时标明未执行，不编造视觉发现。
5. **交接正文。** 提供图前的比较任务、图注条件和图后结论，交由写作流程按当前阶段采用。讨论阶段只登记设计，不直接改 MDX；已有任务授权实现或写回时沿用授权。

## 完成条件与规则

形式选择有理由；设计中的变量、结果与证据对应；已实现部分附实际检查结果与缺口。仅设计完成不能报实现或浏览器验证完成，模型计算正确也不能证明实测性能。

验收强度由[交互图规则](../../../../review-rules/05-presentation/figures/interactive-figure.md)、[通用图片](../../../../review-rules/05-presentation/figures/image.md)与[实验图](../../../../review-rules/05-presentation/figures/experiment-plot.md)定义。嵌套层数、阶段数和时长不在本 skill 另设硬阈值。缺少数据或模型时交付待补项；需要通用绘图能力时通过 [myskills](../myskills/SKILL.md) 路由。
