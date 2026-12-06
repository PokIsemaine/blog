# 实验数据表

<!-- review-rule: RR-TBL-EXPERIMENT -->

按[表格类型索引](README.md)选择本规则，共用排版见[通用表格](table.md)。

## 表头

- <!-- check: 001 --> **严格禁止**：单位、统计量和缺失值含义影响解读时不得省略，可在表头或表注交代。
- <!-- check: 002 --> **建议**：按比较问题安排方法与指标，避免读者猜测各列的度量和统计含义。

## 行列与分组

- <!-- check: 003 --> **严格禁止**：不得用不可比的 baseline/before-after 数字直接排名或证明收益；不同 workload、版本或统计口径应分组或明确标注，不隐藏影响判断的失败、代价和负面结果。
- <!-- check: 004; conditional --> **严格禁止**：跨任务或数据集的汇总影响比较时说明纳入范围与权重，不混同等权、按样本加权与整体合并计算。
- <!-- check: 005 --> **建议**：多条件或长表标明行的识别字段，让每行能对应具体实验。

## 数值单元格

- <!-- check: 006 --> **严格禁止**：数字对应固定结果版本，不得编造误差、显著性或容差。
- <!-- check: 007; conditional --> **严格禁止**：相对变化给出可追溯的原始值、基准与分母，区分百分比与百分点；计数比例说明有效分母，利用率等连续量比率说明计算口径。
- <!-- check: 008; conditional --> **建议**：波动影响判断时给区间或分布，不强制确定性结果补误差。

## 表注与标记

- <!-- check: 009; conditional --> **严格禁止**：使用 `±` 或区间时说明统计含义、置信水平（如适用）与波动来源；样本量/重复次数影响判断时说明计数单位，不把运行内观测冒充独立实验次数。
- <!-- check: 010; conditional --> **严格禁止**：数值最优或加粗本身不构成显著性证据。
- <!-- check: 011 --> **建议**：集中说明单位、统计口径及符号；加粗最佳值、并列值或显著性标记时交代规则，不让显示精度制造无依据的排名，也不因加粗就要求新增检验。

来源与外推按[证据](../../06-other/evidence.md)，完整计算与运行协议留在[固定版本实验材料](../../02-section/experiments/materials.md)，不复制 manifest。

## 设计依据

供参考，不新增验收条件：

- 表格中的变异统计量与百分比基础计数：[ICMJE，Results 与 Tables](https://www.icmje.org/recommendations/browse/manuscript-preparation/preparing-for-submission.html)。
- 精度、样本量与分母：[SAMPL Guidelines，第 4 页](https://www.equator-network.org/reporting-guidelines/sampl/SAMPL-Guidelines-6-27-13.pdf)。
- 波动来源及误差含义：[NeurIPS Paper Checklist，第 7 项](https://neurips.cc/public/guides/PaperChecklist)。
- 不同汇总方式的含义示例：[scikit-learn 的 micro、macro 与 weighted 定义](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.precision_recall_fscore_support.html)。
