---
name: content-expression-experiment
description: Use when designing or running controlled comparisons of expression edits, editing methods, or reader effects. Do not use for ordinary text compression without an experimental question.
---

# 内容表达实验

协调一次受控表达实验，调用原子删改任务生成候选；计划、文本保真检查和读者效果是不同交付。

## 输入、输出与边界

- 输入：研究问题、文本来源与许可、目标读者、条件与指标、可用标注/读者资源、模型和预算授权。
- 输出：任务只要求设计时交付可执行计划与缺口；要求运行时另交固定数据/方法版本、原始输出、评估结果及限制。
- 不自动调用付费模型、招募读者、修改生产文章或更新 skill。沿用已有授权；实际执行超出授权的资源分支前交付具体方案并取得所缺授权。

## 阶段与分支

1. **冻结问题与协议。** 区分“某类表达能否删”与“某方法更会删改”，以及固定候选判定和端到端生成。用[实验计划模板](../../../../example/content-expression-experiment-template.md)写明主指标、护栏、对照与失败条件；方法细节按需读[实验协议](references/experiment-protocol.md)。
2. **准备数据与独立评价。** 按来源文章切分 dev/test，锁定 test；保留困难负例与独立人工标签，金标准不给被评估方法。规模取决于问题和资源，参考协议中的数字是设计起点，不是统一验收门槛。
3. **生成或判定。** 对象删改调用原子 [content-expression-ablation](../../atomic/content-expression-ablation/SKILL.md)，接收原文、候选、保真记录和耦合标记。方法比较中仅在完整方法条件调用它，通用和去检验条件保留自己的处理；不让相同 skill 污染对照。需要共享检索或审阅能力时调用原子 [myskills](../../atomic/myskills/SKILL.md)。
4. **操纵检查与评价。** 核对实际删改、压缩率、信息保留与错误；耦合改动单列。读者效果分支采用独立盲评与理解任务；没有读者数据时只报告文本层结果。不得把原子 skill 的自检当实验金标准。
5. **归档与交付。** 报告全部条件、分层结果和不确定性，按协议预设判定；检查 test 是否被用于调参。只设计到此即交付计划；实际运行则调用 [reproducible-experiment](../reproducible-experiment/SKILL.md) 固定版本、归档与验证路径。拟更新 skill 时先交付证据与具体改动，仅在任务授权范围内实施。

## 确认节点与完成条件

已有任务可确定的协议直接执行；缺少会改变比较、预算或资源范围的信息时，先交付计划与待确认项，不以等待时间代替授权。设计任务在协议与缺口明确时完成；运行任务在版本、原始证据、独立评价、复现边界与未执行项齐备时完成。不用压缩率单独证明方法更好，也不把未运行计划写成实测结果。
