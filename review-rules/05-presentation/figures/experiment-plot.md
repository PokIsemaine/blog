# 实验数据图

<!-- review-rule: RR-FIG-EXPERIMENT-PLOT -->

按[图片类型索引](README.md)选择本规则，共用展示见[通用图片](image.md)。

## 图型与面板

- <!-- check: 001 --> **建议**：按比较、趋势、分布或关系选图；精确数值查阅可配表，避免无目的重复展示。
- <!-- check: 002; conditional --> **建议**：直接比较同一指标的子图优先统一尺度；确需不同尺度时醒目标注，不让相似图形造成数值相当的错觉。
- <!-- check: 003 --> **建议**：画布边缘尽量贴合坐标轴标题、刻度、图例等最外侧元素，保留必要间距，减少四周多余空白，避免裁切文字。

## 坐标轴

- <!-- check: 004 --> **严格禁止**：轴的量、单位、范围及线性/对数尺度应明确；不得用无提示的尺度差异、截断、双轴或归一化制造错误比较。
- <!-- check: 005; conditional --> **建议**：用柱长表示数量时从零开始；需要放大局部差异可改用点图。折线图不必强制归零，但应清楚标明范围。

## 数据标记与曲线

- <!-- check: 006 --> **严格禁止**：不得隐藏影响判断的失败和代价，或把拟合、插值、解析模型、模拟和连线区间冒充实测。
- <!-- check: 007 --> **严格禁止**：不得把未测、超时或失败默记为零；影响判断的平滑、聚合、异常值剔除和缺失数据处理应说明。
- <!-- check: 008; conditional --> **建议**：长尾、多峰、离群值或失败子群影响结论时，补充分位数、分布图或小样本散点；配对比较可展示逐项差值或差值分布。
- <!-- check: 009; conditional --> **建议**：柱状图的柱子使用黑色细边框，使柱形边界清楚，避免描边过粗掩盖小柱。

## 误差棒与区间

- <!-- check: 010; conditional --> **严格禁止**：不得编造误差棒；使用时说明统计含义，如标准差、标准误、置信区间及水平或分位区间，以及波动来源，不混淆数据离散程度与估计不确定性。
- <!-- check: 011; conditional --> **严格禁止**：用样本量或重复次数支持统计判断时说明计数单位，不把同次运行中的请求数等观测冒充独立实验次数。
- <!-- check: 012; conditional --> **建议**：波动影响判断时给区间或分布，不强制所有图都有误差棒或全部原始点。

## 图例与标签

- <!-- check: 013 --> **建议**：交代基线、分组、关键条件、统计量及指标方向；不同 workload、版本或预算等影响可比性时分组或标明。

## 图注与来源

- <!-- check: 014 --> **严格禁止**：数据对应可追溯的结果与统计口径；相对变化说明基准与分母。
- <!-- check: 015 --> **建议**：统计定义、数据处理和比较条件可在图注或邻近正文集中说明；来源与外推按[证据](../../06-other/evidence.md)，完整计算方法和实验协议留在[固定版本实验材料](../../02-section/experiments/materials.md)。

## 设计依据

供参考，不新增验收条件：

- 误差含义与波动来源：[NeurIPS Paper Checklist，第 7 项](https://neurips.cc/public/guides/PaperChecklist)。
- 独立样本与重复测量：[Error bars in experimental biology，Rule 2](https://pmc.ncbi.nlm.nih.gov/articles/PMC2064100/)。
- 汇总量隐藏分布与配对关系：[Beyond Bar and Line Graphs，Figures 1–2](https://doi.org/10.1371/journal.pbio.1002128)。
- 坐标起点、子图尺度与数据缺口：[Government Analysis Function 绘图指南](https://analysisfunction.civilservice.gov.uk/policy-store/data-visualisation-charts/)。
- 平滑窗口改变可见波动：[Fundamentals of Data Visualization，14.1](https://clauswilke.com/dataviz/visualizing-trends.html#smoothing)。
