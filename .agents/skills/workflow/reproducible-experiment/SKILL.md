---
name: reproducible-experiment
description: Use when an article reports experiments, benchmarks, ablations, data analysis, or practice evaluations and needs pinned evidence and a verified reproduction path. Do not use for conceptual articles with no runnable evidence.
---

# 可复现实验

把文章主张连接到固定版本的代码、数据和原始结果，让读者知道能重跑什么、怎样运行、如何判断成功。

这是 `blog-writing` 的证据交付补充，沿用其讨论、flow 确认和正文写作阶段。实验工程放外部仓库；`practice` 已有产物仓库或评测包时直接复用，不另建重复仓库。

## 输入与交付

开始前明确：要验证的主张、比较对象、workload、指标，以及已有的代码、数据和结果。缺失项先作为待验证计划，不写成实测结论。

交付：固定版本的实验仓库或结果包、可执行的复现入口、原始结果索引，以及实际验证记录。

任务只包含复现方案时，交付计划、入口选择和待补条件即可，不自动运行实验。需要共享研究、审阅或绘图能力时调用原子 [myskills](../../atomic/myskills/SKILL.md)，接收已加载能力或依赖缺口；本流程没有必须调用的原子 skill。

## 流程

1. **确定复现边界和入口。** 区分预制展示、小规模检查和核心结果的完整重跑。按任务选择本地命令、容器、VM 或托管 notebook；云端入口可选，使用已有任务授权，不自动创建付费资源。记录硬件、数据权限、费用和耗时限制。
2. **准备固定版本的仓库。** 保存代码、环境、数据获取方式、运行配置和评测协议；明确基线、指标与测量方法。代码固定到 commit，数据固定 revision/checksum，容器固定 digest，非容器保留环境锁定记录。需要交付文档时使用[实验仓库模板](../../../../example/experiment-repo-template.md)，按实际实验删减。
3. **运行并归档。** 分开小规模检查与完整运行的命令和成功条件；保存实际运行的配置、日志、指标和产物，用结果索引关联文章数字与原始证据。索引格式按项目选择，不强制 JSON；归档结果并记录校验值，不能只链接可变分支或本地路径。
4. **从干净环境验收并交付。** 按读者入口运行到声明的成功条件，记录实际完成范围和未验证部分。正文只保留影响判断的实验设置、分析结论与固定版本链接；完整命令、参数和环境留在实验仓库。图表及展示快照链接其原始结果与生成脚本。

## 验收边界

- 预制 demo 只证明能展示；小规模检查只证明路径可运行，不能作为完整性能或质量结果的证据。
- 性能结论要有匹配的主机、workload 和测量协议；容器不能独自固定宿主机条件，跨机器不承诺相同绝对指标或无依据的误差范围。
- 不依赖作者机器的隐藏状态或未说明的私有资源；资源受限时给出可公开的最小验证路径，并说明它不能验证什么。
- 只声称实际验证到的范围；入口能打开、静态检查通过，都不等于实验已复现。

所选分支的产物、版本、结果索引与实际验证记录齐备即完成；无法完整运行时交付已完成范围与具体缺口，不报告完整复现成功。入口或资源分支超出已有授权时，先交付具体方案，再取得所缺授权；已有授权不重复确认。

## 按需查规则

- 实验工程、版本和证据要求：[实验交付](../../../../review-rules/06-other/reproducible-experiment.md)。
- 正文与复现文档的分工：[实验描述](../../../../review-rules/02-section-flow/experiment-description.md)。
- 只有报告受控比较、消融或因果归因时，再查[实验顺序](../../../../review-rules/02-section-flow/experiment-order.md)、[消融分析](../../../../review-rules/06-other/ablation.md)和[消融复现](../../../../review-rules/06-other/reproducible-ablation.md)。
