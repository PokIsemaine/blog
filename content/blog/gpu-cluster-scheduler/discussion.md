# 讨论：设计 GPU 集群调度器

- 关联 issue：[#104](https://github.com/PokIsemaine/blog/issues/104)
- 稳定 slug：`gpu-cluster-scheduler`
- 当前阶段：中文正文修订；`flow.md` 为 confirmed，`zh.mdx` 保持 draft
- 拟定类型：`argument`
- 最后更新：2026-12-06

## 问题、基线与证据缺口

读者是正在设计或评审 GPU 集群调度器的平台工程师和系统设计者。当前正文按“场景与问题 → 可测目标 → 八个调度过程 → 五个失效条件触发的设计阶段 → 边界”组织：先用 32 卡合成场景暴露失败，再把一个 Job 从队列走到释放，最后按真实竞争和政策需求增加机制。当前同时考察完成效率与资源有效使用，不凭空合成为加权总分；公平、优先级和团队配额由额外需求引出。评测暂缓，实现产品映射留在相应阶段。详细取舍见最新讨论记录和 flow。

开始核查前的候选答案是把“谁能插队、插多久、被抢后怎么办”变成可解释的规则。经过核查，主轴进一步改为一条分阶段的准入与回收契约：先定义可运行集合，再定义占用与回收，最后决定空档利用和可观测性。待验证的三类缺口是：

| 缺口          | 能改变结论的问题                                               | 核查后变化                                                               |
| ------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------ |
| G1 成组与放置 | gang 是否保证所有副本同时运行？有额度是否就有可用节点？        | 收窄为配置的最低成组门槛；配额、拓扑放置和应用 ready 是不同状态          |
| G2 优先与恢复 | 优先级是否等于抢占权？checkpoint 是否是所有抢占的必需项？      | 区分准入与 Pod 优先级；抢占目标、受害集合和恢复契约需要一起设计          |
| G3 空档与状态 | 公平份额和 backfill 是否天然抵消？调度账本怎样和真实集群一致？ | 公平口径随实现变化；区分跳过、保护未来窗口和弹性扩缩；可见性依赖状态对账 |

范围限定为一个 GPU 池中的批处理和分布式训练调度。正文先给问题与简单 FIFO，再由问题导出目标，并按新增运行条件或业务需求推进设计；当前正文不出现 Kueue/Volcano 等实现产品，也不展开评测。机制证据仍以 Kueue、Volcano、Slurm、Kubernetes 官方文档为主；实现与结果尚未固定。训练框架内部并行、推理扩缩容、GPU 切分隔离及 NCCL/RDMA 调优超出范围。

## 场景与 workload 边界

拟用一个明确标注的假设场景串联系统设计的每一步：两个团队共享 4 台各有 8 张同类 GPU 的节点，分属两个 rack，每个 rack 两台节点；到达模式是长任务和短任务交错提交，既有 1 或 4 卡、运行 5–20 分钟的试验，也有需要 16 卡、运行约 4 小时的固定规模训练。这些是构造负载的实际时长，不提供给调度器；长短是分析者的事后分类，卡数小不保证时长短。短任务不断补充是讨论饥饿风险的条件，不假设真实到达率。训练是否必须同 rack，中断后从头重跑还是从已有 checkpoint 恢复，作为会改变设计选择的条件分别讨论。

这些数字是解释策略的合成参数，不是生产采样、benchmark 或已执行模拟。各官方文档的 GPU/分布式 Job、跨团队借用和拓扑机制说明该问题在其支持范围内，但不能证明这组规模、时长和到达分布具有生产代表性。本文只对具备这些约束的队列做机制推理，不外推等待时间或利用率收益。

## 2026-12-04：未知时长是起点，不是后加的复杂条件

用户指出“不能假设调度器知道任务会跑多久”本来就是常态。上一轮将信息不确定性列为额外补充不准确：从 V0 起就设真实总时长、剩余时长和未来到达未知；简化的是放置与业务约束，不是赋予调度器预知能力。已有资源需求、到达顺序、已运行时间与观测状态可以使用；历史估计和用户时限声明仍可能有误，不等于真实完成时间。

V2 因此以当前资源适配和装箱为基础，不写成“已知短任务先跑”，也不把卡数少等同时长短。保护大作业机会可先讨论限制绕过、等待资源自然释放并聚合，承认其闲置成本和不能保证准确开工时间的边界。只有另有时长估计或强制运行上限时，才比较依赖这些输入的回填，并说明估计超时或强制终止的后果。

负载中的 5–20 分钟与约 4 小时是构造/分析使用的实际值，不自动暴露给策略。若模拟器有完整执行时长与到达序列，要与策略接口隔离，避免把事后信息用于在线决策。本次同步 flow 的信息前提、V0/V2 与评测边界，不增设“从已知时长升级到未知时长”的章节，不新增实验结果。

## 2026-12-05：Kueue 与 Volcano 当前设计资料补充

### Flow 收敛：五段外框包住 V0–V5

用户要求“梳理一下 flow 后给我”。此前 flow 把版本演进、实现 case 和可观测性分散在多处，虽然信息齐全，但读者需要自行拼接“目标 → 问题 → 方案 → 实现 → 评测”。现将 flow 收敛成五段外框：

1. 设计目标：固定 workload、未知时长、正确性、资源有效使用、JCT 和可观测性；
2. 问题：从完整作业 FIFO 的正常路径和失败反例出发；
3. High-level 方案：在一个表中逐步推进 V0 FIFO、V1 组级/放置、V2 碎片/队头等待、V3 配额借用、V4 优先级/抢占恢复、V5 条件性公平；
4. 具体实现 case：集中说明 Kueue 主路径、Volcano 备选、HyperNode 和 Headlamp/metrics/heatmap 的职责边界；
5. 评测：按核心端到端、消融、可扩展性、敏感性及观测完整性收束。

可观测性贯穿每个版本，但不再成为额外的产品功能章节：V0 记录任务时间线和等待原因，后续增加放置、配额、抢占、恢复和公平的解释字段。Headlamp 是 UI 排障入口，heatmap 是文章中的机制示意，Prometheus 和 GPU/应用指标分别承担聚合与真实进展测量。版本表的顺序是叙事推进，V3–V5 仍是由业务需求触发的条件分支；新版 flow 仍为 proposed，尚未展开正文。

### 研究基线与决策缺口

已有资料足以说明“总 quota 够不等于任务能启动”，但还需要核对当前版本怎样把准入、实际放置、失败重试和公平历史连接起来。本轮固定三条缺口：K1，Kueue 的 all-or-nothing 到底在哪一层保证；K2，临时容量失败、节点布局不满足和永久配置错误是否有不同状态；K3，Volcano v1.16 的新能力是否改变 Kueue/Volcano 的选择边界。官方当前页面可访问，但部分页面会重复渲染段落；以下只保留定位明确、能改变 flow 的内容。

### S39–S41：Kueue 把成组启动拆成准入、放置和安全网

| ID / 状态                | 来源与定位                                                                                                                                                                          | 改变设计的事实                                                                                                                                                                                                                                                                                                                              | 限制与采用方式                                                                                                                                                                                |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S39 verified             | [All-or-nothing Scheduling](https://kueue.sigs.k8s.io/docs/concepts/all_or_nothing/)，页面最后修改 2026-09-19；Quota-based admission、Topology Aware Scheduling、`waitForPodsReady` | 默认一次为 Workload 的全部 PodSet 预留 quota；仅有 aggregate quota 仍可能因节点碎片卡住。启用 TAS 后，Kueue 在 admission 时检查节点/拓扑域能否容纳全部 Pod，并在预留时记录域。`waitForPodsReady` 是安全网：超时后驱逐、释放 quota、退队；`blockAdmission`、`unscheduledTimeout`、`recoveryTimeout` 分别控制后续准入、未调度和运行中替换等待 | TAS 解决的是准入时可放置性，不是训练进程同时 ready；`waitForPodsReady` 是超时补救，不会阻止所有部分调度。把 V1 写成 quota → TAS → ready 超时回收的递进链，不写成单一 gang 保证                |
| S40 verified             | [Admission](https://kueue.sigs.k8s.io/docs/concepts/admission/)，页面最后修改 2026-10-29；Quota Reservation、Admission Checks、Failure Handling                                     | admission 先预留 quota（启用 TAS 时同时检查物理可用性），再等待 AdmissionChecks；临时容量失败释放 quota、退队并按策略重试，永久失败标为 Rejected、释放 quota 并将 Workload 设为 inactive                                                                                                                                                    | 这使“有 quota 但仍不能开始”成为可区分的状态机，而不是统一 Pending。AdmissionCheck 依赖外部容量/控制器时，Kueue 不替代应用恢复或训练进展核验                                                   |
| S41 verified（可选能力） | [Concurrent Admission](https://kueue.sigs.k8s.io/docs/concepts/concurrent_admission/)，页面最后修改 2026-10-30；Variants、Flavor preference and migration、Performance/Constraints  | 同一 Workload 可对多个 ResourceFlavor 并行尝试，先在可接受 flavor 启动，之后迁移到更偏好的 flavor；实现为 Parent/Variant Workloads                                                                                                                                                                                                          | 需要能容忍中断，使用额外 controller 工作；只支持 `BestEffortFIFO`、单 resourceGroup、最多 32 flavors，异构 PodSet 不适用。作为资源 flavor/弹性容量的可选分支留在讨论，不进入固定 32 卡主 case |

### S42–S45：Volcano v1.16 将状态变化、租户边界与拓扑能力拆开

| ID / 状态               | 来源与定位                                                                                                                                                                                                                  | 改变设计的事实                                                                                                                                                                                                                                                                                              | 限制与采用方式                                                                                                                                                               |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S42 verified            | [Volcano v1.16 release](https://volcano.sh/blog/Volcano-1.16.0-release)，2026-10-14；[Unschedulable Job Cache design](https://github.com/volcano-sh/volcano/blob/v1.16.0/docs/design/unschedulable-job-cache.md)            | Job 因 quota、节点 label 或资源不足而不可调度时，缓存拒绝原因；插件声明可唤醒它的事件，相关变化到来才重试。缓存仍计入 pending demand、queue accounting 与 gang 要求，支持安全回退；默认关闭，缓存会在 scheduler 重启时清空                                                                                  | 这是执行反馈的优化，不改变调度语义，也不证明吞吐收益。V4/收束可用它解释“未知状态不要每秒盲目重试”，并测重试延迟与新作业受影响时间                                            |
| S43 verified            | [Volcano v1.16 release](https://volcano.sh/blog/Volcano-1.16.0-release)，NamespaceQueue、Fairshare；[Fair Share Scheduling design](https://github.com/volcano-sh/volcano/blob/v1.16.0/docs/design/fairshare.md)             | NamespaceQueue 让管理员授权的 namespace 在自己的层级内管理 queue、quota 和 hierarchy；fairshare 按 namespace 累积 resource-seconds 并指数衰减（默认 half-life 4 小时），影响 pending 顺序，可选 enqueue gate，但不抢占已运行 Job。NamespaceQueue 初始使用 hierarchical capacity，不能与 proportion 同时启用 | 这把“配额所有权”和“历史公平”分成两个机制。V3/V5 只在业务需求出现时映射，不能把 fairshare 当成抢占或默认 JCT 优化器，也不把 release 自报的公平改善当实验结果                  |
| S44 verified            | [Standalone HyperNode Controller design](https://github.com/volcano-sh/volcano/blob/v1.16.0/docs/design/hypernode-controller-standalone.md) 与 v1.16 release 的 Expanding the HyperNode Ecosystem                           | HyperNode controller 可独立部署；已有其他 scheduler 的平台可以只使用拓扑发现和 HyperNode API，而不运行 Volcano scheduler 或其他 controller                                                                                                                                                                  | 这改变了选型二分：需要拓扑资源时不一定要全量切换 Volcano。正文可将 HyperNode 作为“复用拓扑能力”的第三种集成边界，仍需核对 API 版本、单一 reconciliation owner 和迁移停机窗口 |
| S45 partial，未进入核心 | [How volcano boosts distributed training and inference performance](https://volcano.sh/blog/how-volcano-boosts-distributed-training-and-inference-performance)；[iFlytek case](https://volcano.sh/blog/iflytek_case_study/) | 近期文章把 topology、multi-cluster、fine-grained recovery 和 dynamic partitioning 列为方向；iFlytek 自报 GPU 利用率、恢复和干扰改善                                                                                                                                                                         | 没有同 workload、版本、测量窗口和原始结果。作为当前博客检索到的工程线索和反例保留，不用数字证明 Volcano 胜过 Kueue                                                           |

### Kueue 与 Volcano 设计边界的更新

当前不应把选择写成“准入型 Kueue”对“调度型 Volcano”的简单二选一。更准确的三条路径是：

1. 只需要额度、队列和启动门槛时，用 Kueue 的 quota admission；
2. 需要组级条件直接参与节点过滤、打分和绑定时，评估 Volcano scheduler；
3. 只需要拓扑发现和层级网络资源时，复用 Volcano HyperNode API，不运行完整 Volcano scheduler。

三条路径都仍需应用 ready、checkpoint、释放确认和恢复协议。Kueue 的 TAS 已能在 admission 阶段做物理布局检查，因此“需要拓扑”本身不足以自动推出必须换 Volcano；区别在于拓扑决策发生在准入、节点调度还是独立拓扑控制器。

### 评测口径的新增要求

Kueue 的当前文档把以下阶段分开：quota reservation、AdmissionCheck、Pod scheduled、Pod ready、运行中 replacement、成功完成。Volcano v1.16 的 unschedulable cache 又增加了“拒绝原因缓存到相关事件唤醒”的控制面路径。因此评测至少需要分别记录：

- admission 申请到 quota reservation 的等待；
- reservation 到 AdmissionCheck Ready 或失败重试的时间；
- reservation 后 Pod 创建、绑定和全部必需 Pod ready；
- 运行中替换、驱逐、资源确认释放和恢复；
- 有效训练进展、成功完成和资源消耗。

`PodScheduled`、`JobStartTime` 或 scheduler 每秒循环次数都不能替代有效训练进展。Concurrent Admission 和 unschedulable cache 都会增加控制面工作，若选入实验必须在同一到达负载下报告额外对象数、重试次数和控制器资源。

### 覆盖回执与未解决问题

本轮直接读取 Kueue 当前 admission、all-or-nothing、TAS、preemption、fair sharing、admission fair sharing、concurrent admission 和 showcase 页面；showcase 页面本身主要是索引，Medium 链接未展开，不把目录当生产证据。Volcano 读取 v1.16.0 发布说明、unschedulable cache、fairshare、usage-based scheduling 和 HyperNode 设计；通过 sitemap 发现的 iFlytek、最新性能博客只作部分核验。没有运行 Kueue/Volcano 集群、模拟、GPU 训练或控制面压测，没有找到同一 workload 下的 Kueue/Volcano 独立对照。

### S46–S48：可观测性是每个版本都要交付的闭环

“可观测”不能等同于加一个 Grafana 面板，也不能只在评测章节统计平均 JCT。调度器需要让控制面回答三类不同问题：**状态是什么、为什么这样决策、实际执行是否兑现**。它们分别依赖状态指标、逐任务决策事件和节点/应用运行指标；只看其中一层会把账本、调度状态和有效训练混为一谈。

| ID / 状态                    | 来源与定位                                                                                                                                                                                                                                                                                                                                                                                               | 支持的事实                                                                                                                                                                                                                                                                                               | 对设计的影响与边界                                                                                                                                                                                                                        |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S46 verified                 | [Kueue Prometheus Metrics](https://kueue.sigs.k8s.io/docs/reference/metrics/)，当前页面的 Kueue health、ClusterQueue status、`waitForPodsReady` metrics                                                                                                                                                                                                                                                  | Kueue 已分别暴露 admission attempt、quota reservation wait、AdmissionCheck wait、admission wait、admitted-until-ready、recovery wait、execution time、pending/unadmitted workload、resource reservation/usage，以及带 reason/underlying_cause 的 eviction/preemption 计数                                | 可直接覆盖“排在准入前、已预留但检查未完成、已准入但未 ready、恢复中、已完成/被驱逐”这些状态。指标是控制面和 Workload 状态，不代表 GPU 实际忙碌或训练有效步数；feature gate 和 label 口径需随版本固定                                      |
| S47 verified（v1.16.0 源码） | [Volcano scheduler metrics](https://github.com/volcano-sh/volcano/tree/v1.16.0/pkg/scheduler/metrics)、[`metrics.go`](https://github.com/volcano-sh/volcano/blob/v1.16.0/pkg/scheduler/metrics/metrics.go)、[`queue.go`](https://github.com/volcano-sh/volcano/blob/v1.16.0/pkg/scheduler/metrics/queue.go)、[`job.go`](https://github.com/volcano-sh/volcano/blob/v1.16.0/pkg/scheduler/metrics/job.go) | 包含 session/action/plugin/task 延迟、job 从创建到最后 task assumed、schedule attempts 的 unschedulable/error、unscheduled job/task、preemption victim/eviction transaction、queue allocated/request/deserved/capacity/inqueue/share/overused、retry，以及 unschedulable-cache skip/wakeup/watchdog 指标 | 可用于定位控制面慢、队列账本变化、重复检查和抢占动作。`last task assumed` 是 scheduler 内部阶段，不等于 Pod Ready 或训练开始；队列 request/allocated 也不等于设备使用。per-job 标签适合有限诊断，不应把高基数逐任务时间线全部塞入长期指标 |
| S48 verified（职责推导）     | Kueue S39/S40/S46、Volcano S42/S47 与现有 workload/Pod/节点状态结合                                                                                                                                                                                                                                                                                                                                      | 调度器必须记录一个可回放的任务时间线：submitted → queued → quota reserved → admitted → placement/bind → ready → progress → completed/evicted/recovered；每次等待或拒绝要有 reason、observed state、decision version/config、选中/跳过的候选和资源账本版本                                                | 指标用于聚合告警和容量趋势，事件/结构化日志用于解释单个任务为何等待或被抢占，节点 DCGM/NVML 与训练框架指标用于验证有效进展。状态流不保证原子启动、fencing 或 checkpoint 正确；这些仍需执行器和应用协议验证                                |

因此，V0 的最小交付不是“有一个 FIFO 队列”，而是能查到每个任务的提交、排队、启动、完成/失败、释放确认及等待原因；V1 增加 PodSet、节点/拓扑候选与放置拒绝原因；V2 增加绕过、碎片、队头任务预计何时重新检查和实际等待分布；V3 增加 quota reservation、借用/归还、ClusterQueue/LocalQueue 账本；V4 增加优先级来源、抢占/回收原因、受害任务、终止宽限与释放确认、恢复耗时；V5 增加份额/历史用量窗口和公平排序解释。任何版本都必须能从事件和指标重建一次决策，而不是只报告最终 GPU 利用率。

可观测性也要区分三个时间口径：控制面决策耗时、资源从提交到 ready 的等待、应用从有效训练到完成的时间。`PodScheduled`、`JobStartTime`、Kueue admission 或 Volcano task assumed 只能覆盖其中一段。GPU 分配率和设备活跃率还要与 DCGM/NVML 及训练步数、吞吐或收敛指标对齐，否则“资源利用率提高”可能只是分配账本变满。

### Headlamp：把可观测数据变成运维入口

用户提到的名称应该是 [Headlamp](https://github.com/kubernetes-sigs/headlamp)，一个可扩展的 Kubernetes Web UI。官方 [Headlamp plugins 仓库](https://github.com/headlamp-k8s/plugins)目前包含 [Kueue 插件](https://github.com/headlamp-k8s/plugins/tree/main/kueue)和 [Volcano 插件](https://github.com/headlamp-k8s/plugins/tree/main/volcano)：

- Kueue 插件读取 Cohort、ClusterQueue、LocalQueue、ResourceFlavor 和 Workload，并提供队列关系、pending Workload、Workload position、阻塞阶段、等待原因、生命周期和事件入口；它是只读 UI，不负责改变准入策略。
- Volcano 插件读取 Job、Queue、PodGroup、JobTemplate 和 JobFlow，展示状态、调度计数、重试、Pod/task、条件和事件，并提供 Job → Queue/PodGroup 的关联和日志入口；其高级 gang 可视化与 metrics-focused dashboard 目前仍是 planned feature。

因此文章应把 Headlamp 放在“解释和操作入口”这一层：Prometheus/Kueue/Volcano metrics 做趋势、告警和容量聚合；Headlamp 把 Workload/Job、Queue、PodGroup、事件和等待原因串成一次排障路径；节点 DCGM/NVML 与训练框架指标验证真实 GPU 活跃和有效进展。Headlamp 页面上的状态仍来自 Kubernetes API 和插件能够读取的 CRD/visibility API，不能把 UI 展示当成额外的一致性或性能保证。插件的 RBAC、CRD 版本和可见性 API 权限需要随实现版本核对。

这使 heatmap 与 Headlamp 各司其职：heatmap 是文章中解释碎片、释放延迟和状态变化的可视化；Headlamp 是实际系统中查看某个 Workload 为什么被阻塞、它关联哪个队列和事件的 UI 入口。当前没有部署 Headlamp 或生成 heatmap，二者都不作为已经运行的观测结果。

### 可观测性评测与失败边界

评测应先检查事件完整性和账本守恒，再比较策略结果：任务状态是否有缺口、quota reservation 与释放是否成对、被驱逐资源是否在确认停止后才重新分配、等待原因是否能归入容量/拓扑/准入检查/ready/回收等类别。然后才计算 JCT、ready wait、recovery wait、GPU·秒和有效训练进展。若 exporter 丢失、时间戳精度不足或应用没有进度指标，应报告缺测，不用节点利用率替代。

本轮没有运行 Prometheus、Kueue/Volcano 集群或 GPU 监控；S46/S47 是接口和指标定义核查，S48 是基于职责边界的设计要求，不是已验证的完整 tracing 实现。

### Heatmap：把资源账本和等待原因放到同一条时间轴

用户提醒可观测性还应有 heatmap。这里适合做一张**原创的机制示意图**，而不是把没有实验数据的色块画成利用率结果。横轴是时间，纵轴按 rack → node → GPU 或 PodSet 分组；每个格子的颜色表示当时的状态，例如 free、reserved、running、releasing、unknown，边界或标记表示任务/队列归属。旁边用少量标记标出提交、准入、放置、ready、驱逐和释放确认。

图要回答一个问题：**总 GPU 数看起来够时，读者能否从空间和时间上看出为什么作业仍不能启动，或者为什么释放后资源还不能复用？** 一个两面板示意可以对照：V0 的完整作业 FIFO 与 V2 的适配作业/装箱策略。它可以展示碎片、队头等待和释放延迟的关系，但不能从色块面积直接推导 GPU 利用率或 JCT 改善。

图形设计目标：类型为概念/机制示意图，source mode 为 `original`，数据为 flow 中的 4 台 8-GPU、双 rack 合成场景；每个状态、颜色、时间单位和“unknown/缺测”都要有图例。禁止使用真实系统截图、外部图片或未执行实验数字；若后续有固定实验 trace，再另做实验数据 heatmap，明确样本、聚合、缺失和单位。正文图注需注明“示意负载，不是实测结果”，并在窄屏下保持 rack/node 标签和主状态可读。当前只登记设计卡，未生成或核验图像。

## 2026-12-03：核查后的判断

### 全文统一为逐版推导：将 naive model 提升为章节顺序

用户再次强调“整个设计应该依次从 naive model 逐步去接近完善的情况”，要求统一到 flow。上一版只在 high-level 部分内放 V0–V4 表，产品 case 仍另起一遍，多团队需求也停在附加分支，尚未让全文沿同一条演进链前进。本条替代固定五部分各讲一次的安排；仍保留目标、问题、整体机制、实现和评测各自的职责。

比较三种组织方式：保留五大章、只在方案章逐版推进，改动最小但设计与 case 容易重复；设计与产品各按版本完整讲一遍，查阅方便但读者要两次重建上下文；将版本提升为正文顺序，每版从问题走到方案与实现，最后统一评测，能用同一个任务串起全过程。本轮选择第三种，避免为维持旧目录牺牲因果推进。

拟定工作标题改为“设计 GPU 集群调度器：从 FIFO 开始”，slug 保持 `gpu-cluster-scheduler`。章节推进为：开篇目标与场景 → V0 完整作业 FIFO → V1 组级与放置可行性 → V2 资源闲置、碎片与大作业等待的取舍 → V3 新增团队容量权益与借用回收 → V4 新增紧急资格、优先级与必要抢占 → V5 有竞争份额需求时才选择公平排序 → 收束正常与失败路径 → 统一评测。V3–V5 是明确标注的需求演进，不宣称所有集群必然走到最后，也不把讲述顺序误作功能依赖。

每版都交代上一版何时已经足够、哪个假设失效或需求增加、最小改动、任务路径变化、代价与依据。V0 从一开始就按完整作业分配，有运行反馈、完成释放与基本对账；V1 把抽象资源需求兑现到实际成员和拓扑，不偷换成逐 Pod 分卡的弱基线。回收路径出现时就说明应用恢复，最后集中补充跨阶段的故障交互，不将可靠性推迟到“最终版”才考虑。

配额、优先级、公平分别回答不同需求：团队可取得什么容量、哪些获授权的请求应先服务、同等级竞争容量是否按份额或历史用量排序。V3 的归还与 V4 的紧急抢占可以复用释放/恢复机制，但触发理由不同；V5 可以选择继续 FIFO，公平要由独立需求证明其必要性。无需为每份作业估商业价值，也不凭空默认均分。

来源、假设反例和每版验证问题随设计出现；数值实验集中到结尾，保持端到端、可比消融、规模与敏感性的适用顺序。叙事上的简化不成为实验作弊：放置约束相同才比较 V0–V2；新增业务承诺后的实验，各自用相同承诺与负载比较合规策略，不把不同需求下的版本数字拼成收益曲线。当前只收敛核心和章节 flow，不新增正文、实现或实验结果。

### 最新叙事决定：从简单方案演进，资源效率与完成效率并列观察

用户继续提出资源利用率，以及怎样把优先级、公平、多团队配额逐步融入。此前把资源利用率只降为平均 JCT 的诊断量过窄，本条替代该限定。核心目标仍精简为两类：固定预算下让资源产生有效作业进展，并让作业及时完成。资源分配率、GPU 活跃率、固定训练配置下的有效步数/GPU·小时和 JCT 分开报告；前两项不能冒充训练收益，未验证收敛质量时也不将步数称为 goodput。出现取舍时展示结果，不要求业务提供一个覆盖所有作业的价值权重才能落地。

叙事保留五部分外框，在方案和 case 内按“简化假设成立时 FIFO 足够 → 完整作业与放置可行性 → 装箱与允许适配任务先入 → 检查大作业是否持续失去完整窗口 → 必要时保护窗口或评估中断 → 用执行反馈和恢复核对结果”推进。每一步都要有触发条件和新增代价，不能预设功能越多越好。基线是完整作业 FIFO；逐 Pod 各拿一部分的反例只用来解释为何需要组级条件，不能偷换基线。

多团队机制是另一条明确标注的需求演进：先记录提交者与权限；业务承诺最低容量后才引入权益配额；闲置额度允许其他团队用，才需要借用与归还；存在获授权的紧急工作，才加入优先级与必要的抢占；若仍要求竞争容量下按份额或历史用量分配，再选择公平口径。优先级标签、容量权益、抢占权和公平排序分别定义。具体权重可用业务批准的有限等级或份额配置，不由调度器推测任意任务的商业价值；没有这些需求时保留单池简单策略。

### 目标与约束排序复审：可行性在前，主目标单一，公平有条件

本轮依据用户关于奥卡姆剃刀与公平原则的质疑，复审现有 flow，而非另造需求。旧版仍保留“多租户因此公平”、10% 收益/退化、5% 中断、1 秒决策和 24h 均分等预算，与最新讨论不一致；这些内容被本条替代，旧记录仅留作历史。

当前决策顺序：第一，容量、固定规模、必要设备/拓扑及资源归属正确性；第二，确有来源且可验收的业务承诺，包括权限、容量权益、截止时间或不可中断标记；第三，在可行候选中降低平均 JCT。P95、占卡率、碎片、控制面耗时、恢复重算和重复抢占是诊断量，未获独立需求前不提升为约束。

平均 JCT 是本文等权训练场景的选择，不是所有 GPU 业务的普遍目标。重排、恢复和重算在关键路径上的时间已计入 JCT；没有理由再凭空给它们各加成本预算。公平不因有多个提交者就成立，份额、优先级与借用需要额外承诺或作为明确对比变量。

为避免把假公平要求藏进 case，基础实现改为一个 32 卡 ClusterQueue、按提交者分开的 LocalQueue，不预设两团队各 16 卡或 AFS。基线同样使用整个池并满足相同资源/拓扑条件，不以静态团队分区人为制造劣势。Kueue 是检验机制的候选实现，不声称其默认策略优化平均 JCT；需要但没有的策略须明确实现或收窄结论。

有限到达序列的评测须追踪全部作业，报告拒绝、失败、未完成与当前等待，不靠只看已完成作业改善平均值。不预设收益门槛，报告绝对 JCT、相对变化与必要的不确定性。正确性违规为零不证明所有故障下永不出错，仍需说明核验覆盖范围。本轮目标与约束排序自审记录在仓库根目录的本地 `ai-review.md`，不代表正文验收或系统性能通过。

### 修正题目范围、量化目标与问题层次

用户指出标题为何强调“共享”、目标必须可量化，以及“有卡、有配额却跑不起来”只是一个 bad case。当前标题去掉“共享”，多团队仅作为 Kueue case 的条件；单团队也存在成组、拓扑、运行时机和中断成本问题。

核心问题提升为：在持续到来的作业和资源约束下，怎样共同决定运行时机、资源位置、冲突时的分配顺序与中断策略，改善完成效率并控制其他代价。碎片、队头阻塞、回收延迟和状态失真均降为这一问题的具体例证，不以某个症状定义整篇文章。

目标选平均 JCT 为主指标，配正确性、分组尾延迟、多租户公平、重算恢复成本和控制面预算。Flow 给出初始可否证预算：违规次数 0、平均 JCT 相对基线至少降低 10%、各规模 P95 不退化超过 10%、持续饱和且可放置时两团队 24h 运行 GPU·小时各占 50%±5 个百分点、额外重算恢复占用不超过 5%、指定小规模负载下决策 P99 不超过 1 秒。预算是合成 case 的作者假设，不来源于博客或已运行结果；未核验其共同可达性。后续固定基线、主机和协议后核查可行性，保留未达标结果，不通过删作业或改分母制造收益。

保有份额公平只在持续足额需求下检查，需求不足时不强求均分；平均 JCT 必须含所有作业和重排恢复，有未完成作业时不报告达标。占卡率为诊断，不代替完成效率。绝对排队/回收时限缺少成本条件，暂不凭空设生产 SLA。

### 同步 main 后按系统设计专项模板核对

当前主题分支从 `83bedb1` 快进到 `0b12cf0`（PR #119），引入 [系统设计写作模板](../../../example/system-design-writing-template.md)，并读取更新后的 blog-writing workflow。同步前备份两份未提交文章文件；快进后内容 hash 保持一致，再进行本轮调整。

文章选 `argument` 的“方案推导”展开方式：主体是有明确假设的设计判断，AI21/Runway 是来源报告，不以其真实演进替代作者案例或冒充一手实践。保留用户规定的五部分 flow，补足简单方案当时为何合理、瓶颈触发条件、总体架构与单任务路径、三个关键选择及替代方案，并在结尾回到采用与切换条件。

图计划收敛为一张总览图，任务路径沿用组件名，必要时在确认 flow 后再展开时序图。图表示提议方案，输入输出、控制/状态流与逻辑职责要明确；容量分析只计算会改变选择的量，不因“GPU 集群”而自动推导出分布式调度器。既有评测要求沿用，未执行的实验和未核验的保证不补造。模板接入本身不代表本文 flow 已确认。

### Flow 重新收敛：将资料映射合并回五部分叙事

用户要求重新整理 flow。此前 flow 在五部分章节表后持续追加来源和风险，已混合成研究收据。现改为一段文章核心、一张五部分章节表和简短交付边界；各节只保留推动设计的核心材料，引用细节与未采用项仍留在本讨论文件。

主线保持“设计目标 → 问题 → high-level 方案 → 具体实现 case → 评测”。统一 case 为双团队、32 卡、双 rack 的静态固定规模训练池，串联闲置借用、16 卡需求到达、放置/回收和应用恢复。AI21 的碎片与 AFS/TAS 演进、Runway 的回收与容量失真支撑问题和取舍，不替代本文实现；官方测试工具用于设计不同层面的评测，不当作已完成结果。

选择保留成组可行性、公平/借用、回收恢复与状态归属。推理保障、弹性训练、GPU 切分、跨集群和按重算成本选 victim 不进入当前核心方案。X 的抢占代价分解进入测量口径，但未将其启发式打分变成本方案能力；Slurm 用于限定 backfill 语义，不假定 Kueue 已提供未来启动预留。评测采用同一作业请求与负载的基线对照，基线不采用逐卡分配这种额外缺陷。

### Flow 修正：先目标，再方案、case 与评测

用户明确要求“设计目标 => 问题 => high-level 方案 => 具体实现 case => 评测”。此要求替代下文早先拟定的逐项新增机制章节。旧方案的问题是先引入 FIFO/gang 等局部实现，读者尚未看到成功标准和整体架构；并且把评测降成可选，无法检验最终设计。

当前选择：工作标题改为“设计共享 GPU 集群调度器：把准入、回收与恢复连成闭环”，slug 继续使用 `gpu-cluster-scheduler`。目标包括运行条件与分配正确性，以及等待、完成、公平偏差、资源有效使用和恢复成本；高层先展示正常与失败路径，再由单一 Kubernetes + Kueue case 映射职责。gang、拓扑、公平和抢占是方案中的手段，在 case 中解释实现取舍。

评测为必需交付，当前只计划、不声称已有结果。优先考虑相同到达序列、同一作业需求和成本假设下的严格 FIFO 与完整方案对照；严格 FIFO 基线也按完整作业需求分配，不能把逐卡分配造成的失败归因于 FIFO 本身。模拟可检验策略取舍，不能证明真实 GPU 吞吐、拓扑加速或 Kueue 的控制面性能。固定实现版本、产物仓库、协议和结果后，才进入有结果的正文写作。

### 主题调整：从队列规则改为调度器系统设计

用户明确要求 issue 主题改为“设计 GPU 集群调度器”，并要求参考 system design 文章的推进方式。这替代此前把文章限定为“队列规则清单”的方向，但不推翻已经核验的机制证据。

拟借用 [Design a GPU Cluster Scheduler](https://vibeengines.com/ai-system-design/gpu-cluster-scheduler-system-design) 的组织方法：先给朴素基线和可观察失败，再逐步加入一个机制；每一步说明触发问题、候选选择、被拒绝方案、新增代价和失效边界，最后把各步骤组合成完整系统。该参考页面的具体事实和数字仍按 S14 的二手来源边界处理。

当时拟定的叙事主线如下，现已被上节的五部分结构替代，保留作取舍记录：

1. FIFO 与“任意空闲 GPU”：说明只按到达顺序分配如何破坏大任务的成组开工和拓扑聚合。
2. gang 准入：定义最小可运行集合、全量或弹性门槛、超时和不可满足请求。
3. 拓扑放置：区分总量足够与连通域足够，讨论小任务填碎块、required/preferred 和拓扑漂移。
4. 优先级与抢占：定义使用权限、受害集合、目标可容纳和恢复契约。
5. 公平与借用：把优先级、保有额度、借用上限、借出上限和回收策略分开。
6. 空档利用：区分 `BestEffortFIFO`、Slurm 式受保护 backfill 和弹性扩缩，避免靠持续小任务破坏未来开工窗口。
7. 状态对账与可见性：把进程残留、失效拓扑、调度账本、等待原因和预计开工放回真实系统。
8. 收束：给出最终决策表和失败边界，不写成产品功能清单。

工作标题改为“设计共享 GPU 集群调度器：从 FIFO 到可解释的准入”，稳定 slug 改为 `gpu-cluster-scheduler`。文章类型仍为 `argument`：交付一个按约束做技术决策的设计方法；尚未有一手 artifacts 和评测，不能冒充 `practice`。

### 新增弱来源：大规模 GPU 集群架构设计

用户补充了 [《大规模GPU集群架构设计》](https://ming-h.github.io/ai-insights/series/series_10_ai_infrastructure/086-%E5%A4%A7%E8%A7%84%E6%A8%A1gpu%E9%9B%86%E7%BE%A4%E6%9E%B6%E6%9E%84%E8%AE%BE%E8%AE%A1/)。页面发布日期为 2026-01-14，页尾声明“本文由ContentForge AI自动生成”，全文没有指向具体规范、论文、源码或运维数据的引用。文章把集群分为计算、网络、存储和调度管理四层，提到拓扑感知调度、gang scheduling、checkpoint 与监控；这些内容与本文关心的问题相邻。

它不能直接支撑本 article 的机制或数字：

- gang 段落先说调度器“通常采用”协同调度，随后概括为“必须获得‘全部’所需资源”。这是某类全量 gang 配置，不能覆盖 Volcano `minMember`、弹性作业门槛或 Kueue ready-Pod 监控等已核验语义。该处可作为正文提醒的二手案例，不能作为定义来源。
- 页面给出有效算力利用率 30%–40%/60%、万卡线性加速比 96%、节点故障恢复从 30 分钟降到 5 分钟、checkpoint 写入只占数秒或数毫秒等数字，但没有 workload、硬件、版本、测量协议或来源，全部不进入本文证据表。
- 关于拓扑亲和、checkpoint 恢复链路和调度器位置的结构性描述可以作为找官方资料的线索；结论仍以 S1–S12 的已读官方原文为准。
- 该来源本身没有改变最初的工作标题、slug、文章核心或章节顺序；后续用户明确要求扩大为调度器系统设计，因此本节作为被保留的历史判断。

### 新增二手设计资料：Design a GPU Cluster Scheduler

用户补充了 Saurabh Singh 的 [Design a GPU Cluster Scheduler](https://vibeengines.com/ai-system-design/gpu-cluster-scheduler-system-design)，页面标注发布于 2026-07-20、更新于 2026-10-28。这是面向系统设计演练的长文，讨论 FIFO、gang、拓扑、优先级、公平份额、checkpoint、闲置资源利用和状态漂移，但没有外链引用，也没有报告实际集群、模拟或测量协议。它适合作为排查遗漏的二手分析，不能替代官方语义或实验。

值得吸收并交给官方来源验证的设计边界：

- 小任务若占掉一个本可留作连通资源块的空节点，会提高后续大作业的碎片；优先填“已脏”节点更有利于保留完整拓扑域。Kueue 的 `podset-unconstrained-topology` 文档也明确以填补节点小空隙、降低碎片为目标，说明该问题属于已实现策略，不应只当作文章中的假想。[S3]
- 超过集群物理容量或租户可获额度上限的请求永远不会完成。提交时应拒绝并给出永久原因，不能把它和等待回收的暂时不可行混在一起。这是根据配额与容量边界得到的实现建议，尚无目标系统行为证据。
- 抢占可能涉及多个受害作业；Kueue 的抢占定义明确是撤销一个或多个已准入 Workload，Classic 算法会持续选择候选，直到目标 Workload 可以容纳。[S15]
- checkpoint 的代价不仅是单次写盘：宽限期、存储争用、分片保存后的恢复形状都会影响恢复是否可行。二手文中的 checkpoint storm、每 worker 分片的例子是有价值的设计风险，但作者没有给出事故或测量数据，不能写成已发生事实。
- 该文把“利用临时空闲 GPU 扩容弹性作业”放在“backfill”标题下。弹性扩缩确实可能利用暂时空档，但会改变 world size、全局 batch 等训练条件；它与 Slurm backfill 或 Kueue `BestEffortFIFO` 的准入调度不是同一机制。正文如讨论弹性训练，必须使用独立名称并补框架/配置证据。

文中的“checkpoint/resume overhead typically minutes”、万卡性能和利用率等数字均没有协议，不采用。该来源带来的是排查维度；用户随后要求采用其“逐步设计”结构，因此工作标题、slug、文章核心和章节 flow 已按系统设计方向重写。

### 1. 有空闲卡不等于某个作业能开工

- 最小例子：需要 16 卡且必须同 rack 的训练，遇到两个 rack 各空闲 8 卡，总数满足仍不满足放置条件。这是根据拓扑约束构造的反例，不是测量结果。
- Volcano PodGroup 的 `minMember` 是最低可运行成员数。固定规模训练需要把门槛与必需 rank 数对齐；弹性训练可以有不同门槛。不能把所有 gang 一律解释成全部副本同时运行。
- Kueue 的 `waitForPodsReady` 是监控 ready、超时撤销准入并重排的实现，允许启动过程中部分 Pod 先运行。`blockAdmission: true` 可防止文档示例中的部分启动死锁，但会牺牲可并行启动时的准入速度。
- 对永远不可能满足的请求，应在提交时拒绝并说明是容量或额度越界；同时，小任务可填已有碎块，以保留节点或拓扑域给后续成组任务。前者是设计建议，后者有 Kueue unconstrained-topology 的机制依据。
- 成组可行性、资源配额、节点放置、容器启动和训练 rendezvous 不能合并为一个保证。gang 对应用 checkpoint 没有自动承诺。
- 进入 flow：是。先交代任务需要共同取得进展，再介绍成组与拓扑机制。

### 2. 优先级必须说明作用层与使用权限

- Kueue `WorkloadPriorityClass` 可以独立于 Pod PriorityClass。改准入先后不等于赋予底层 Pod 抢占权。
- `nominalQuota` 是保有额度的账本，不能不加条件地叫硬上限；还要说明允许借多少、借出多少以及如何回收。配额账本不是物理容量承诺，也不是 GPU 实际利用率。
- “人人填紧急”首先是优先级的使用权限和资格问题。容量上限能限制占用，不能证明某次紧急声明合理。
- Kubernetes ResourceQuota admission 的 PriorityClass 消耗限制示例可将特定高优先级限制在指定 namespace；它需要相应 admission 配置，不能写成任意 namespace quota 自动获得该效果，更不能套用于 Kueue WorkloadPriorityClass 的用户授权。
- 进入 flow：是。正文保留规则职责与一个实现映射，避免堆 YAML。

### 3. 抢占要约定进度损失和恢复方式

- Kubernetes 的终止宽限期允许受害 Pod 退出，超时后仍可被强杀。给应用时间不等于应用成功保存了一致 checkpoint。
- 长训练任务若选择可抢占，应核对周期 checkpoint 或终止时 checkpoint 的完整性、持久化与恢复入口；“抢占前即时保存”不是唯一分支。
- checkpoint 存储在批量抢占时可能同时承受写入压力；分片保存还会约束恢复时可用的资源形状。没有实测时只列为需设计的恢复风险，不声称恢复必然在某个时间完成。
- 短任务在重跑成本可接受时可以从头开始；不能接受中断的任务需要配置不会被选为受害者的策略或等待资源自然释放。不能把 `preemptionPolicy: Never` 称为不可被抢占，它只禁止该优先级主动抢别人。
- Slurm `REQUEUE` 也不意味着自动续接训练：`sbatch` 文档说明重排后脚本从头开始。该项保留为反例，不另开 Slurm 操作教程。
- Kueue 的抢占可能涉及一个或多个 Workload，并持续选择候选直到 preemptor 能容纳。正文应把“中断哪些任务”和“中断后目标能否实际开工”作为一次决策核对，不能只展示已牺牲的作业数。
- 进入 flow：是。这一节把“归还 GPU”和“恢复任务进度”分开，替代 issue 的通用 checkpoint 必选说法。

### 4. 公平排序与保护未来开工机会是两项约束

- Slurm `sched/builtin` 按严格优先级尝试；`sched/backfill` 可启动低优先级作业，条件是不推迟高优先级作业的预计开工时间。它依赖合理的运行时限和资源估计，而非知道未来真实运行时长。
- Kueue `StrictFIFO` 先按优先级再按提交时间排序，队头无法准入可阻塞后续；默认 `BestEffortFIFO` 允许后续适配可用 quota 的作业先进入。该语义本身不包含 Slurm backfill 的未来开工时间保护，不能当成同一种保证。
- 在没有预留或可靠回收规则的策略中，若小作业持续补入并占住大作业所需资源，提高大作业排序位置也未必能形成一次完整开工窗口。这是有条件的机制推论，不是已观察到的集群事故。
- 公平份额不能统一写成“看历史 GPU 小时”：Slurm 的 fair-share 因子考虑份额与历史消耗；Kueue Admission Fair Sharing 面向同 ClusterQueue 的 LocalQueue 历史消耗，而 Preemption based Fair Sharing 面向 ClusterQueue/Cohort 的借用份额与抢占选择。
- 公平与 backfill 不天然相抵消。公平排序、配额借用、未来窗口保护和可回收性分别决定效果。长任务夸大时限会减少回填机会；低估时限可能触发超时终止，不把任何时限设置都写成更优。
- 进入 flow：是。把本节作为文章的关键跨方案分析。

### 5. 队列可见性提供解释，规则决定能否协调

- Kueue visibility API 示例提供优先级、LocalQueue 及队列内位置；Slurm `squeue --start` 可显示 backfill 的预计启动时间。这些字段支持不同层面的可见性，不能互相冒充。
- 队列位置本身不是等待时长；新高优先级任务、运行时限、放置可行性和回收策略都可能影响实际开工。
- 作者建议的最小可解释信息是：卡在哪里（额度/放置/ready）、谁可先用、借用与归还条件、抢占后的恢复动作。不是宣称某一个官方 API 已提供全部字段。
- 无用户研究或运维对照，不能声称某个看板消除了人工协调、关系插队或沟通成本。只能讨论哪些既有规则可以自动解释，哪些例外还需裁决与记录。
- 进入 flow：是，作为前面规则的验收出口，不展开看板建设指南。

## 证据表与定位

核查日期为 2026-12-03。下表的 verified 仅指本次读到的官方原文支持该机制；partial 指只能支持原候选主张的一部分。不是对目标集群配置、稳定性或性能的验证。Kueue 和 Kubernetes 使用滚动文档，当前 Kueue 页面包含 v0.20/v0.21 的增量；如正文提供可执行配置，必须先确定部署版本。Slurm 页面本次显示 26.11。

| ID / 状态      | 来源与精确定位                                                                                                                                                                                                                              | 它建立的事实                                                                                                                              | 边界                                                                                                          |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| S1 verified    | [Kueue ClusterQueue](https://kueue.sigs.k8s.io/docs/concepts/cluster_queue/)，Queueing strategy、Flavors and Resources、BorrowingLimit、Preemption                                                                                          | StrictFIFO/BestEffortFIFO、nominal/borrowing/lending 的区别；回收策略受配置控制                                                           | 准入账本和策略，不是实际容量或性能保证                                                                        |
| S2 verified    | [Kueue All-or-nothing](https://kueue.sigs.k8s.io/docs/tasks/manage/setup_wait_for_pods_ready/)，Configuring waitForPodsReady、Drawbacks                                                                                                     | 全部 Pod ready 前监控，超时撤销并重排；顺序准入有代价                                                                                     | v0.3.0 引入不代表当前整页功能都适用于 v0.3.0；不保证训练进展                                                  |
| S3 verified    | [Kueue Topology-Aware Scheduling](https://kueue.sigs.k8s.io/docs/concepts/topology_aware_scheduling/)，User-facing APIs、Capacity calculation、ClusterAutoscaler support                                                                    | required 域约束与 preferred 可退化不同；unconstrained-topology 以填补空隙降低碎片；特定 Provisioning 联用流程区分配额预留、检查和拓扑分配 | TAS 标注 beta since v0.14，后续功能另有版本门槛；不引用性能数字                                               |
| S4 verified    | [Volcano PodGroup](https://volcano.sh/en/docs/podgroup/)，Key Fields → minMember                                                                                                                                                            | 不足最低成员资源时不调度该组成员                                                                                                          | Latest 文档，示例 API v1beta1；最低门槛不一定等于全部副本                                                     |
| S5 verified    | [Kueue Workload Priority](https://kueue.sigs.k8s.io/docs/concepts/workload_priority_class/)，The relationship between pod’s priority and workload’s priority                                                                                | WorkloadPriorityClass 不用于 Pod priority                                                                                                 | 优先权作用层不同，不据此推导用户授权                                                                          |
| S6 verified    | [Kubernetes Priority and Preemption](https://kubernetes.io/docs/concepts/scheduling-eviction/pod-priority-preemption/)，Graceful termination of preemption victims、Non-preempting PriorityClass                                            | 宽限期结束仍可杀进程；不主动抢占不代表不会成为受害者                                                                                      | 不承诺 checkpoint 完成；非抢占 PriorityClass 自 v1.24 stable                                                  |
| S7 partial     | [Kubernetes Resource Quotas](https://kubernetes.io/docs/concepts/policy/resource-quotas/#limit-priority-class-consumption-by-default)，Limit Priority Class consumption by default                                                          | admission 配置可把某些高优先级的使用限制到指定 namespace                                                                                  | 不是任意用户粒度授权；不证明 Kueue label 权限或紧急 GPU 数量封顶                                              |
| S8 verified    | [Slurm Scheduling Configuration](https://slurm.schedmd.com/sched_config.html#backfill)，Overview、Backfill Scheduling                                                                                                                       | backfill 保护高优先级作业预计启动，依赖合理时限；`squeue --start` 展示估计                                                                | 26.11；估计不等于承诺，不可套给 Kueue BestEffortFIFO                                                          |
| S9 verified    | [Slurm Multifactor Priority](https://slurm.schedmd.com/priority_multifactor.html)，Multifactor Job Priority Plugin、Configuration → PriorityDecayHalfLife                                                                                   | fair-share 为份额与消耗之差，历史用量按配置影响优先级                                                                                     | 26.11；启用哪些因子和权重是站点配置                                                                           |
| S10 verified   | [Kueue Fair Sharing](https://kueue.sigs.k8s.io/docs/concepts/fair_sharing/)，Admission Fair Sharing、Preemption based Fair Sharing；[Admission Fair Sharing](https://kueue.sigs.k8s.io/docs/concepts/admission_fair_sharing/)，How it works | 区分 LocalQueue 历史用量与 ClusterQueue/Cohort 借用份额                                                                                   | 不同层级与算法，不能统一为一个历史公平指标                                                                    |
| S11 verified   | [Kueue Pending Workloads on-demand](https://kueue.sigs.k8s.io/docs/tasks/manage/monitor_pending_workloads/pending_workloads_on_demand/)，Cluster Queue visibility via curl                                                                  | 示例含 priority、positionInClusterQueue、positionInLocalQueue                                                                             | 功能自 v0.6.0 起，当前页还有 v0.21 证书变更；位置不是 ETA                                                     |
| S12 verified   | [Slurm Preemption](https://slurm.schedmd.com/preempt.html)，Configuration → GraceTime、PreemptMode；[sbatch](https://slurm.schedmd.com/sbatch.html)，requeue                                                                                | 宽限期/重排与恢复状态不同，重排后 batch script 从头开始                                                                                   | 26.11；不讨论 GPU 上 SUSPEND 的资源释放保证                                                                   |
| S13 unverified | [大规模GPU集群架构设计](https://ming-h.github.io/ai-insights/series/series_10_ai_infrastructure/086-%E5%A4%A7%E8%A7%84%E6%A8%A1gpu%E9%9B%86%E7%BE%A4%E6%9E%B6%E6%9E%84%E8%AE%BE%E8%AE%A1/)，2026-01-14，关键技术解析、Checkpoint、容灾机制  | 把拓扑、gang、checkpoint 和监控放在大规模集群架构中；其中 gang/全量资源概括可作为常见简化案例                                             | 页尾声明为 ContentForge AI 自动生成，未给具体引用或测量协议；性能和恢复数字不采用                             |
| S14 partial    | [Design a GPU Cluster Scheduler](https://vibeengines.com/ai-system-design/gpu-cluster-scheduler-system-design)，Saurabh Singh，2026-07-20（更新 2026-10-28）                                                                                | 提出小作业填碎块、永久不可行请求早拒绝、抢占原子性、checkpoint 争用和弹性扩缩代价等排查维度                                               | 二手系统设计长文，无外链引用或实测协议；只采用经官方来源复核的机制，性能说法和“弹性扩缩=backfill”的命名不采用 |
| S15 verified   | [Kueue Preemption](https://kueue.sigs.k8s.io/docs/concepts/preemption/)，Preemption、Candidates、Targets                                                                                                                                    | 抢占可撤销一个或多个 Workload；Classic 算法选择候选直到 preemptor 能容纳                                                                  | 当前滚动文档；preemptor 能容纳不证明应用已 ready 或进程已取得进展                                             |

## 2026-12-03：Kueue 博客、设计文档与评测资料补充

本轮沿用五部分 flow。检索前的缺口是：R1，Kueue 为什么与 Kubernetes 组件分工；R2，真实部署遇到哪些改变设计的约束；R3，怎样分别评测策略、公平性、控制面和应用进度。R1/R2 并行研究，R3 与关键原文复核由主代理完成。只保留改变判断或评测设计的材料。

### S16：Introducing Kueue——为什么另加准入层

- 来源：[Introducing Kueue](https://kubernetes.io/blog/2022/10/04/introducing-kueue/)，Abdullah Gharaibeh、Aldo Culquicondor（Google），2022-10-04。
- 定位：Why Kueue?、How Kueue works、Resource model。
- 核验状态：verified，原始设计理由；当前职责由 [Kueue Overview](https://kueue.sigs.k8s.io/docs/overview/#why-use-kueue) 复核。
- 增量：ResourceQuota 在创建资源时限制请求，不能替代保留请求并决定先后的作业队列。Kueue 通过 suspend 和可修改的调度约束接入现有 Job，让 kube-scheduler 负责实际 Pod 到节点的调度。高层图应区分准入、Job 生命周期、节点放置和应用恢复。TAS 可以参与拓扑约束与分配决策，但不由此得到自动 checkpoint 恢复。
- 边界：2022 年示例是旧 API，抢占当时属于未来工作；只引用设计理由，不照搬旧 YAML 或路线图。

### S17/S18：KEP——准入不等于启动，暂停不等于释放

读取版本固定到上游提交 `2498ed43220f463b08b410cf325fac01df266f3b`，用于研究定位；这是设计文档快照，不代表某一 release 或纯粹的最初提案。

| ID / 状态    | 原始设计文档与定位                                                                                                                                                                                                                                     | 改变文章的内容                                                                                                                                     | 边界                                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| S17 verified | [KEP-349 All-or-nothing](https://github.com/kubernetes-sigs/kueue/blob/2498ed43220f463b08b410cf325fac01df266f3b/keps/349-all-or-nothing/README.md)，Motivation、Drawbacks、Alternatives → Delay job start instead of workload admission                | 配额与容量不一致时，大作业可部分启动并相互等待；串行等待 ready 会损失并发启动吞吐。提案拒绝让 Job integration 理解准入内部阻塞状态，以保持职责清晰 | 当前行为结合 S2/S3 核验；超时撤销重排不等于原子预留，TAS 是另一条路径；不能把不同配置的保证相加 |
| S18 verified | [KEP-83 Workload preemption](https://github.com/kubernetes-sigs/kueue/blob/2498ed43220f463b08b410cf325fac01df266f3b/keps/83-workload-preemption/README.md)，Motivation、Non-Goals、Risks → Workload preemption doesn't imply immediate Pod termination | 借出额度后只等任务自然结束，回收时间可能无界；抢占经过暂停、删除 Pod、kubelet 发送 SIGTERM 的链条，优雅退出由应用承担                              | 旧配额字段、旧算法和终止期间记账细节不作为当前事实；用 S6/S15 和目标版本核对实际语义            |

两份 KEP 支持在整体方案中单独展示“准入 → 启动就绪”和“回收请求 → 物理释放 → 新任务运行 → 被中断任务恢复”。不把一次 admission 或 eviction 当成整条链已经完成。

### S19：AI21——按目标解释为何初版不够

- 来源：[How AI21 manages its GPU fleet with Kueue](https://www.ai21.com/blog/how-ai21-manages-its-gpu-fleet-with-kueue/)，Asaf Ben-Tovim；metadata 标注 2026-10-04 发布、2026-10-13 修改。
- 定位：[Our building blocks](https://www.ai21.com/blog/how-ai21-manages-its-gpu-fleet-with-kueue/#h-our-building-blocks)、[Where v0.10 failed](https://www.ai21.com/blog/how-ai21-manages-its-gpu-fleet-with-kueue/#h-where-v0-10-failed-fairness-and-fragmentation)、[Redesigning to include AFS + TAS (v0.15)](https://www.ai21.com/blog/how-ai21-manages-its-gpu-fleet-with-kueue/#h-redesigning-to-include-afs-tas-v0-15)、Operational wins。
- 核验状态：partial，原文支持组织自述，不是独立测量或复现。
- 场景：约万卡共享 GKE 集群，单机调试、多机训练及其他工作负载；包含 reserved、spot、DWS 容量。本文只抽取共享训练池的约束，不能把其分布套到 32 卡假设场景。
- 主要增量：初版 v0.10 在历史用量公平与少跨团队抢占之间出现缺口；v0.15 引入 AFS 与 TAS，并调整优先级队列。单节点 8 卡任务遇到空闲卡分布 `1+1+4+2`，说明总卡数甚至总 nominalQuota 正确也不足以保证可放置。case 应讲“目标要求 → 初版缺口 → 新机制承担什么职责”，不能止于 Queue/Cohort 配置。
- 转述边界：博客称 AFS 也会抢占，且称 TAS 设置 nodeName；当前官方 AFS 文档定义的是 LocalQueue 历史用量排序，抢占还需单独策略。TAS 的具体 Pod 约束按目标版本核对，不将博客表述直接当作 API 或自动保证。
- 作者报告人工干预每周 20→0、碎片比例 15%→8%、hero job 平均饥饿时间 72h→12h。未公开观察窗口、碎片分母、trace、完整配置、原始结果或消融，不能归因 AFS/TAS 单项收益，也不能据此承诺“消除人工协调”。
- 进入 flow：case 的设计演进参考；评测区分总空闲量、可放置容量和大作业等待，不照搬部署规模或结果。

### S20：Runway——额度保障还需要回收时延与容量校验

- 来源：[No Idle GPUs: Managing Research Compute at Runway](https://runway.com/news/engineering/no-idle-gpus-managing-research-compute-at-runway)，Matt Kafonek、Brannon Dorsey（Platform Engineering），2026-04-27。
- 定位：Why We Chose Kueue、Reserved Queues and the Default Pool、[Taking Them Back](https://runway.com/news/engineering/no-idle-gpus-managing-research-compute-at-runway#taking-them-back) 下的 Preemption Is Not Instant、[When Quota and Reality Diverge](https://runway.com/news/engineering/no-idle-gpus-managing-research-compute-at-runway#when-quota-and-reality-diverge)、Where the Abstraction Breaks。
- 核验状态：partial，已读一手工程自述，无固定部署版本或结果包。
- 主要增量：保有队列加共享借用队列，将“保证额度”与“闲时借用”连接。作者报告抢占发起至 reserved job 运行可间隔 20–30 分钟，受宽限期、Ray 等 operator teardown/drain 和级联抢占影响；因此有回收权不等于即时启动。他们同时使用 Kueue workload priority、Pod priority 与应用 checkpoint/恢复逻辑。
- 容量治理：该静态池用 CI 阻止总 reservations 超过配置的静态容量，同时排查未记账消费者、选择器不匹配和状态时差。这是该场景的做法；弹性供给可以先保留额度再等待 provisioning，不能把配额不得超过当前节点数写成全部部署的不变量。
- 数字边界：自报利用率提升超过 20 个百分点，但缺少定义、基线、窗口、trace 和原始数据；不作为本文收益证据。20–30 分钟也只是该部署观测，不是 Kueue 固定延迟。
- 进入 flow：case 的失败路径；增加回收请求到释放、释放到目标运行、被中断任务恢复三段时间，以及静态容量与额度配置一致性检查。

### S21/S22/S23：把评测分成控制面、实际启动与应用进度

上游测试资料固定到提交 `2498ed43220f463b08b410cf325fac01df266f3b`。仅检查文档和配置，未运行；这个提交是研究定位，不是已经选定的实验版本。

| ID / 状态    | 来源与精确定位                                                                                                                                                                                     | 能参考什么                                                                                                                               | 不能证明什么                                                                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| S21 verified | [Scalability test](https://github.com/kubernetes-sigs/kueue/blob/2498ed43220f463b08b410cf325fac01df266f3b/test/performance/scheduler/README.md)，Components、Run with minimalkueue、TAS、AFS Tests | Runner 生成 Kueue 对象、模拟 workload 执行、记录事件；MinimalKueue 可在 envtest 测核心控制器和调度开销，保存日志、CPU profile 和 metrics | 模拟执行不是 GPU 训练；AFS 测试只测调度开销而非租户公平；TAS+DRA 测试不运行 kube-scheduler、设备不被实际消耗，不能证明设备争用或训练性能       |
| S22 verified | [Kueue e2e Performance Testing](https://github.com/kubernetes-sigs/kueue/blob/2498ed43220f463b08b410cf325fac01df266f3b/test/performance/e2e/jobs/README.md)，Measurements、Test results            | 基于 ClusterLoader2，分别记录 Job 创建到 start、start 到 complete、准入速率；支持启用或不启用 Kueue 的测试方式                           | quota 不足时启动时间含政策性排队；Job StartTime 不等于全部 rank ready 或首个训练步；文档提醒瞬时全准入时某吞吐查询可返回 0，不能照抄后直接排名 |
| S23 verified | [Kueue Prometheus Metrics](https://kueue.sigs.k8s.io/docs/reference/metrics/)，Kueue health、ClusterQueue status；2026-12-03 读取                                                                  | `kueue_admission_wait_time_seconds` 为创建或重排到准入；区分 active、PodsReady 和 eviction reason，结合事件追踪请求链                    | 重排等待与首次提交等待窗口不同；这些指标不直接给出 GPU 有效计算、checkpoint 恢复成功或丢失步数，需要应用/节点观测                              |

证据分工：策略模拟解释同一到达序列下的取舍；MinimalKueue/真实集群测试测控制面及启动；真实训练或应用事件测进度与恢复。三层分别报告，不把短 Job 当训练性能，也不把测试生成器的规模配置当已达成吞吐。公平评测要增加偏斜租户需求与实际用量观测，不能引用 AFS overhead 测试替代。

### 检索覆盖与结论变化

本轮通过官方博客、组织原文、Kueue 文档和 GitHub tree/contents 检索。本地 Exa key 不可用，Google HTML 检索连接失败，未声称完整搜索引擎覆盖；猜测路径的 404 随后通过 GitHub tree 定位解决。设计与生产案例两条并行线均交付，评测线完成原文核查；主代理复读主要博客、当前 AFS/TAS/Overview/metrics 与固定提交的 KEP/测试文档。

补充改变了 high-level 的组件边界、case 内容和评测口径，保留五部分顺序。AI21 和 Runway 提供真实约束与失败路径，但不替代本文计划中的一手实现与评测。招商银行组合平台案例超出核心训练准入范围，未选入正文，也未采用其整体利用率数字。未运行集群、模拟、压测或训练，未复制外部图片。

## 2026-12-03：用户补充的知乎与 X 调度器长文

### S24：GPU集群部署与运维管理——组件清单可查漏，数字不能当证据

- 来源：[GPU集群部署与运维管理](https://zhuanlan.zhihu.com/p/2037255019481786342)，知望，收录于 MLsys；页面显示编辑于 2026-05-12 23:12。
- 获取与核验：直接页面和公开 metadata 接口均返回 403，随后通过 Orca 浏览器正常载入并读取完整正文。状态 partial：可以确认作者具体陈述，未确认其无链接的外部数据与部署经验。
- 定位：2 系统架构总览、3.1 调度框架与策略、4.1 关键监控指标、5 故障处理、6.2 配额管理与计费审计。
- 参考价值：把用户访问、准入与调度、健康、设备、应用和存储网络列出，可用于检查 high-level 图是否漏掉状态来源。其“已分配不等于有效使用”也支持评测同时观察资源账本与应用进展。不过整篇覆盖 GPU 切分、网络和训练框架，本文仍只保留与调度职责有关的内容。
- 配置反例：3.1 的 ClusterQueue 示例写了 borrowing/lending，却没有 cohort 成员关系。结合 S1 官方 Cohort 说明，该片段单独不能演示跨队列借用；完整 case 应核对队列关系、资源 flavor、需求和回收条件，而不是复制三个额度数字。
- 不采用的结论：文章把 Volcano gang 写成全部 Worker 原子启动，需按 S4 的最低门槛与实际启动语义收窄；也没有说明 Kueue 与 Volcano 如何组合及谁负责最终节点调度，不能从组件并列推出可工作的集成。
- 不采用的数字：GPU 利用率从 30%–40% 到 70%+、故障定位提高 80%、争抢降低 90%，以及隔离技术开销、公司案例收益等，缺少对应原始链接、workload、版本和协议。告警阈值和 XID 响应表同样不能不经环境核验变成通用回收规则。
- 进入 flow：作为职责查漏与实现配置完整性的参考，不替代已有官方文档、AI21/Runway 生产案例或本文评测。

### S25：Design a GPU Cluster Job Scheduler——代价模型与目标约束

- 来源：[X 帖子](https://x.com/xjli1972/status/2127099256209342602) 链接的 [Frontier Labs Interview Guide · Ch 2 · P004 — Design a GPU Cluster Job Scheduler](https://x.com/i/article/2127098748967014400)，作者账号 Ben Xiaojun Li（@xjli1972），公开数据时间为 2026-11-29 17:55:56 UTC。
- 获取与核验：X 原站在 Orca 浏览器加载失败，通过 [FxTwitter 公开预览](https://api.fxtwitter.com/xjli1972/status/2127099256209342602) 取得标题、84 个正文 block、代码和表格实体。状态 partial：这是第三方传递的文章副本，未完成原站逐字对照；没有采用图片或把副本当作原始实验。
- 定位：Step 1 Scope the problem、Step 2 High-level design、Step 3 Deep dive、Honest limitations、Follow-up questions、Further reading。
- 场景是作者设定的 500 节点 × 8 GPU、固定 gang、mandatory walltime 和训练/推理共池面试题，不是部署报告。题目出处、面试级别和所有示意数字均未独立证实，不进入正文。推理 hard floor 是该场景选择；本文训练调度范围不因此扩为推理系统设计。

可补充当前五部分 flow 的内容：

1. **设计目标要能拆开测。** 调度决策计算耗时、排队、启动就绪和恢复服务分别测量。文中将决策 tick 与大作业启动时间分开是有用的目标澄清，但“200 个作业 × 500 个节点的检查很便宜”没有 benchmark，不据此确定单线程调度器适用规模。
2. **抢占选择不能只看优先级。** 作者提出启发式：丢失的 GPU·秒＋重组 gang 的预计等待 GPU·秒＋恢复启动 GPU·秒＋反复抢占惩罚。它是待评测的候选打分，不是 Kueue 内置保证；惩罚项也要有相同单位或说明归一化。本文可将它变成评测维度：checkpoint 年龄、丢失步数/重算时间、恢复与重新排队、抢占次数，以及多受害作业计划的扇出。若要验证按代价选 victim，应另加可比基线和实现。
3. **空档利用需要有条件的时间承诺。** 文章区分只保护队头窗口与保护多个等待作业，可补 backfill 取舍。不过 walltime 是预测或强制运行上限，必须交代超时、故障、维护和更高优先请求如何影响承诺。固定作业需求、可获得资源和有界干扰等条件不明时，不能写“任何规模永不饥饿”。严格 FIFO 的队头阻塞和允许小任务绕过后大任务饥饿也不能混为一谈。
4. **租约过期不等于资源已归还。** 文中把 health lease 到期按抢占重排处理，仍缺旧任务停止确认与隔离。失联可能是网络分区，重排不能直接把原节点 GPU 标成 free；应用 checkpoint 写入和恢复还需明确唯一执行者与状态一致性。S28 提供 Kubernetes 故障恢复中的具体边界，不能照抄“到期就安全重跑”。
5. **利用率、占用率与训练进展分开。** 文末 Pollux、Tiresias 是可追踪的原始研究入口；只在影响本文目标与候选设计时使用，不把相关论文收益或假设迁移成本写成本方案的结果。

### 数字与模型核对

X 长文写 checkpoint 间隔 `t ≈ sqrt(2CM)`，其中 C 为保存耗时、M 为平均中断间隔。按其给定输入 C=90 秒、故障间隔 98 小时，并假设故障与每 5.5 小时一次抢占可用独立中断率相加，合并 M 约 5.208 小时，t 约 30.62 分钟。其约 4.9% 是 `C/t` 的保存开销；在相同一阶近似下，加上平均丢失工作的 `t/(2M)`，合计约 9.8%，尚未包括重启与恢复。故障单独存在时，相应两项合计约 2.26%，并非文中只计保存时的约 1.1%。这是对输入假设的算术检查，不是训练测量，也没有核验 Young/Daly 全部模型。

现实抢占可能有突发、相关和策略依赖，不能自动当成独立恒定故障率。文中还把 Llama 3 全集群中断统计换算成每 GPU 的 MTTF 再外推到小 gang；未核验独立同分布、故障域和软件中断条件，不采用其 98 小时作为本文 workload 参数。拓扑造成 15%–20% 吞吐损失、1 秒 tick、90% 分配目标、原子 gang 绑定与借用必须一个 grace 内归还等都保留为作者假设或主张，不写成已有产品保证。

### S26–S28：跟踪长文线索后的原始资料核查

| ID / 状态              | 来源与已读范围                                                                                                                                                                                 | 支持的增量                                                                                                                 | 使用边界                                                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| S26 verified（限摘要） | [Tiresias: A GPU Cluster Manager for Distributed Deep Learning](https://www.usenix.org/conference/nsdi19/presentation/gu)，Juncheng Gu 等，NSDI 2019；USENIX 作者信息与完整摘要                | 训练时长难预测时，可考虑不依赖完整 duration 信息的调度目标与算法；mandatory walltime 不是所有 GPU 调度方案的通用前提       | 尚未阅读方法和完整实验，不引入论文性能数字或声称已复现；如展开 attained-service 策略须进一步读论文                                |
| S27 verified（限摘要） | [Pollux: Co-adaptive Cluster Scheduling for Goodput-Optimized Deep Learning](https://www.usenix.org/conference/osdi21/presentation/qiao)，Aurick Qiao 等，OSDI 2021；USENIX 作者信息与完整摘要 | goodput 结合系统吞吐与统计效率；扩缩资源与训练配置相互影响，因此设备占用不是训练有效进展                                   | 当前固定规模 case 不扩展为 Pollux 复现；没有验证训练质量/收敛时，不把完成步数或 GPU-util 称为统计有效 goodput                     |
| S28 verified           | [Kubernetes Node Shutdowns](https://kubernetes.io/docs/concepts/cluster-administration/node-shutdown/)，Non-graceful node shutdown、Forced storage detach on timeout；2026-12-03 读取          | 标记 out-of-service 前应确认节点已经关机/断电；对仍运行节点强制 detach 可导致数据损坏，说明 API 删除或超时不是安全停止证明 | 该文直接讨论 Pod 与存储恢复；本文“失联 GPU 先隔离、确认旧执行者停止”的要求是对应系统设计判断，不声称文档提供完整 GPU fencing 实现 |

本轮读取知乎全文、X 公开预览全文及代码实体、上述两篇论文官方摘要、Kubernetes 故障恢复文档和 S1 的 cohort 定义。没有运行训练或调度实验，没有检查两篇文章的图片许可，也未复制图片。五部分章节顺序不变；补充目标与评测的代价分解、状态恢复边界和实现配置查漏。

## 2026-12-03：Volcano 资料与工程博客补充

### 研究基线与会改变选择的缺口

已有答案是作业级准入、放置与恢复需要分别核验，Kueue 是候选实现。此次研究不是补一份 Volcano 功能清单，而是核查三件事：R1，Volcano 能否更直接承接组级放置，哪些组合有版本限制；R2，生产采用者为何增加 gang、拓扑或抢占；R3，现有 benchmark 到底能测什么。若组级节点调度或放置扩展是核心缺口，Volcano 应进入实现备选；若只是准入治理，不能由博客热度推导必须更换 Pod scheduler。

### S29–S32：官方机制、版本与职责边界

| ID / 状态                            | 来源与定位                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | 支持的判断                                                                                                                                                            | 限制与文章影响                                                                                                                                                                                                  |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S29 verified                         | [v1.16.1 scheduler.runOnce](https://github.com/volcano-sh/volcano/blob/v1.16.1/pkg/scheduler/scheduler.go#L138)、[Job controller 创建 PodGroup](https://github.com/volcano-sh/volcano/blob/v1.16.1/pkg/controllers/job/job_controller_actions.go#L825)、[ReadyTaskNum](https://github.com/volcano-sh/volcano/blob/v1.16.1/pkg/scheduler/api/job_info.go#L1025) / [IsReady](https://github.com/volcano-sh/volcano/blob/v1.16.1/pkg/scheduler/api/job_info.go#L1352)                                             | Session 中顺序执行已配置的 actions，插件注册策略钩子；控制器把 Job 的 minAvailable 写入 PodGroup 的 minMember。调度内部 ReadyTaskNum 含 Allocated、Binding 等状态     | 内部 ready 不等于 Kubernetes Ready，更不等于全部训练进程同时开跑。固定规模训练须对齐成员与角色门槛，并验证 rendezvous。只作用于选择该 scheduler 的任务                                                          |
| S30 verified                         | [Scheduler Actions](https://github.com/volcano-sh/website/blob/master/docs/Scheduler/Actions.md)，Enqueue / Allocate / Backfill / Preempt / Reclaim；交叉核对 [v1.16.1 backfill](https://github.com/volcano-sh/volcano/blob/v1.16.1/pkg/scheduler/actions/backfill/backfill.go#L166)、[preempt](https://github.com/volcano-sh/volcano/blob/v1.16.1/pkg/scheduler/actions/preempt/preempt.go#L162)、[reclaim](https://github.com/volcano-sh/volcano/blob/v1.16.1/pkg/scheduler/actions/reclaim/reclaim.go#L200) | Allocate 的提交受 gang 条件约束；普通 preempt 处理队列内作业/任务，reclaim 处理跨队列资源回收                                                                         | backfill action 针对既没有普通 requests、也没有 DRA claims 的 task，不能解释为按时限保护大 GPU 作业窗口的 HPC 回填。Enqueue 拒绝后可能没有 Pending Pods，影响后续抢占触发；不能把 action 名字直接拼成可工作方案 |
| S31 verified                         | [Queue Resource Management](https://github.com/volcano-sh/website/blob/master/docs/KeyFeatures/QueueResourceManagement.md)，Core Features / Queue Scheduling Plugins；[v1.16.1 proportion](https://github.com/volcano-sh/volcano/blob/v1.16.1/pkg/scheduler/plugins/proportion/proportion.go#L235)、[DRF calculateShare](https://github.com/volcano-sh/volcano/blob/v1.16.1/pkg/scheduler/plugins/drf/drf.go#L566)                                                                                             | capability 是上限；deserved 允许空闲时超用、竞争时回收超额；guarantee 是其他队列不能借用的保留量。capacity 显式配置 deserved，proportion 按权重及需求等计算；两者互斥 | 这些字段不等于 Kueue 字段。权重公式还受需求、上限和 guarantee 调整；DRF 的 dominant share 排序也不是队列配额机制。只在引入业务权益时选用，不能用默认公平证明效率                                                |
| S32 verified（限发布说明与已查源码） | [Volcano v1.15.0 release](https://volcano.sh/blog/volcano-1.15.0-release/)，Gang-Aware Preemption and Resource Reclamation / Upgrade Notes；[v1.16.1 普通 preempt 的 topology 检查](https://github.com/volcano-sh/volcano/blob/v1.16.1/pkg/scheduler/actions/preempt/preempt.go#L131)                                                                                                                                                                                                                          | v1.15 将 gangPreempt / gangReclaim 作为 Alpha 引入，发布说明描述先评估整组放置与受害集合；不推荐与旧 preempt / reclaim 混在同一 action 列表                           | 不能把旧版逐 Pod 选择等同新整组机制；v1.16.1 普通 preempt 明确跳过含 networkTopology 的 Job。本轮未验证 gangPreempt 的全部拓扑组合，不声称这些能力可任意叠加，也无实测收益                                      |

源码核验使用 [v1.16.1 tag](https://github.com/volcano-sh/volcano/releases/tag/v1.16.1)，发布时间为 2026-11-26；这是资料核查版本，不是已确定的实验版本。website master 文档是滚动资料，未标明发布日期的页面不补造日期。v1.16.1 对 DRA-only task 绕过 gang 的修复也说明：不能只按 Kubernetes BestEffort QoS 名称判断是否没有调度资源需求。

### Kueue 与 Volcano：实现职责的两个入口

依据 S16 和当前 [Kueue Overview](https://kueue.sigs.k8s.io/docs/overview/#why-use-kueue)，结合 S29/S30：

| 设计问题           | Kueue 路径                                                              | Volcano 路径                                                                     |
| ------------------ | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| 作业何时进入资源池 | 在既有 Job/调度器之前做准入、额度与相关策略                             | 通过 Queue、PodGroup 及配置的 actions/plugins 参与入队和调度                     |
| Pod 放到哪里       | 最终 Pod-to-node 调度由 kube-scheduler 等承担；TAS 可参与拓扑分配与约束 | 对选择 Volcano 的 Pod，由其 scheduler 进行节点过滤、打分及绑定；组级条件参与提交 |
| 是否值得引入       | 主要缺口是准入治理，已有 Pod 调度和作业控制路径可用                     | 主要缺口包含组级节点调度、定制放置或与 VolcanoJob 生命周期集成                   |
| 仍需另行完成       | 应用 ready、有效训练进展、checkpoint 与恢复验证                         | 同样需要应用和作业控制路径完成，scheduler 内部 ready 不能替代                    |

这是一项架构职责判断，不是性能排名。当前 case 保留 Kueue 主路径，新增 Volcano 作为组级放置的实现备选，不直接替换正文方案；如需同时部署，两套准入、配额与回收职责必须明确，不能因两者都能处理 Job 就假定自动组合。

### S33–S36：保留四篇能推动设计的工程案例

以下为 Volcano 官方站的采用者文章或转载，原始经历集中在 2020–2021 年。状态均为 partial：读到了完整工程陈述，但没有独立复现；原微信公众号链接未读，作者和日期以实际读取的转载页为准。历史问题不表述为当前版本缺陷。

| ID / 来源与日期                                                                                                                                            | 实际阅读位置与增量                                                                                                                                                                      | 如何进入设计，哪些不采用                                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S33 [iQIYI: Volcano-based Cloud Native Migration Practices](https://volcano.sh/blog/aiqiyi-en)，站点署名 Volcano，2021-08-25；原文 2020-09-30              | Power of Volcano / Encountered Issues。两个各需 4 GPU 的作业各拿 2 GPU，均无法有效运行；Jarvis 经适配层接入 vcjob、queue、PodGroup。迁移还涉及 watch 中断、升级安装方式和 bash 信号转发 | 用来解释组级条件与退出确认的必要性；不是完整作业 FIFO 的失败证明。没有精确部署版本与评测，不据此承诺当前同步启动、利用率或 JCT 收益                                           |
| S34 [How Does Volcano Empower a Content Recommendation Engine in Xiaohongshu](https://volcano.sh/blog/xiaohongshu-en)，Yi Guo，2021-08-24；原文 2021-05-27 | Optimization and Multi-cloud Management of Offline Training，binpack → task-topology：PS/worker 的装箱可使部分 PS 远离 worker，通信布局成为瓶颈                                         | 支持“放得下之后再问放得好不好”。作者报告吞吐提高 10%–20%，但缺模型、设备、配置、重复次数和原始结果；不迁移到本文固定规模 GPU 训练，也不写成 binpack 普遍有害                  |
| S35 [Integrating Volcano into the Leinao Cloud OS](https://volcano.sh/blog/leinao-en)，Jian Zhu，2021-08-23；原文 2020-12-24                               | Why Volcano? / Retrying a job / Deleting a job。用 job-server 适配已有平台，历史状态在平台层维护以避免 fork；用 event/action/maxRetry 表达失败动作                                      | 支持薄适配和职责分离。重启策略存在不等于任意失败 rank 能单独安全恢复；仍要核对训练框架、整组重建与 checkpoint，没有恢复性能数据                                               |
| S36 [OpenI-Octopus: How to Avoid Resource Preemption in Kubernetes Clusters](https://volcano.sh/blog/pengcheng-en)，Junmao Li，2021-08-26；原文 2020-09-30 | Business Scenarios and Challenges / Privilege Action / Benefits。紧急任务与不可擅自终止的在线开发任务共存，扩展作业级延迟抢占、可取消倒计时和平台停止通知                               | 只进入业务需求支线。自报 1100+ GPU、过载利用率可达 90%+、等待 60s→10s；缺 workload、测量窗口、定义、版本与原始结果，且有平台定制，不归因为 Volcano 单项收益。等待时间不是 JCT |

主线优先使用爱奇艺的完整性反例；小红书只说明放置质量的条件性需求；类脑和鹏城分别补恢复职责与授权抢占。没有必要把四个完整生产平台都搬入 32 卡 case。

### S37/S38：评测工具能借用，指标必须分层

- **S37 verified：**[How to Tune Volcano Performance in Large-Scale Scenarios](https://volcano.sh/docs/v1.16.0/userguide/user_guide_how_to_tune_volcano_performance/)，2 Test and Monitoring Environment、4.1–4.4。Kind + 扩展 kube-scheduling-perf，audit-exporter 记录 CREATE / SCHEDULE；文档讨论 webhook 超时、按 Job 并发的 controller workers，以及 API server/etcd 写入竞争。虽然页面位于 v1.16.0 文档，文中实际比较版本是 v1.11.0 与 v1.12.0-alpha.0，不能当 v1.16 当前性能结论。它支持同时扫描 Job 数与每 Job 副本数、分开观测创建和绑定，而非简单把 Pod/s 当 GPU 训练吞吐。没有复跑，原文归因保留为作者分析，不照搬禁用 webhook 等调优建议。
- **S38 verified：**固定研究快照 `237ada21b528bb8ec952aec9090aa097d731f9dc` 的 [gang benchmark README](https://github.com/volcano-sh/volcano/blob/237ada21b528bb8ec952aec9090aa097d731f9dc/benchmark/testcases/gang/README.md)、[bare Pod README](https://github.com/volcano-sh/volcano/blob/237ada21b528bb8ec952aec9090aa097d731f9dc/benchmark/testcases/pod/README.md)、[collect-pod-latency.sh](https://github.com/volcano-sh/volcano/blob/237ada21b528bb8ec952aec9090aa097d731f9dc/benchmark/scripts/collect-pod-latency.sh)。gang 测试可设置 Jobs / replicas / minAvailable 和拓扑 profile；bare Pod 测试默认 agent-scheduler，不能冒充 Volcano gang 结果。脚本用 creationTimestamp 到 PodScheduled=True 的时间差，只有秒级精度，且从延迟统计跳过未调度 Pod；评测必须另报未调度数与等待，不能只看成功者 P99。优先采用项目推荐的 Prometheus/audit-exporter 作为主测量。

S32 的发布说明还提供 Kind/KWOK 或已有集群两种 benchmark 入口。本轮没有跑任何入口；KWOK 可辅助控制面和模拟容量测试，不能提供 GPU kernel、通信或真实训练进展。最终评测仍按请求排队、Pod 创建、绑定、全部必需 rank 就绪、首个有效训练步、成功完成以及回收恢复分段，利用率另取节点/设备与应用观测。

### 本轮结论变化与覆盖回执

R1/R2 两条并行核查均完成，主代理复读官方 actions、v1.15 发布说明、四篇生产博客、性能指南及固定提交的 benchmark 子文档/脚本，并抽查 tagged source；R3 由主代理完成。Volcano 为“组级条件直接参与节点调度”提供了值得保留的实现分支，案例也支持按问题逐步引出机制；没有找到能在当前版本、同一 workload 和协议下判定 Volcano/Kueue 性能胜负的证据，不把未找到说成不存在。

benchmark 根 README 和部分设计文件的直接抓取失败，未用它们支持细节；已读子文档不冒充完整复现路径。Ruitian 的 CPU/内存离线任务、iFlytek 缺协议的宣传数字与泛化机制短文没有选入。未运行集群、模拟、压测或训练；未复制外部图片。下一步是确认渐进 flow 后，选择具体实现与实验版本，固定 workload、产物仓库及协议。

## 叙事方案与取舍

| 方向                               | 收益                                       | 风险                                                               | 选择                                                 |
| ---------------------------------- | ------------------------------------------ | ------------------------------------------------------------------ | ---------------------------------------------------- |
| 从完整作业 FIFO 逐步增加必要决策   | 按失效假设引出机制，同时评价资源与作业结果 | 需区分抽象基线、运行时实现和可选业务承诺                           | 推荐，进入 flow                                      |
| 按 gang、公平、抢占等概念逐一介绍  | 查阅方便                                   | 容易成为文档拼接，解释不了机制交互                                 | 机制对照表保留，放弃百科主线                         |
| 做 FIFO 与新策略 before/after 模拟 | 可定量比较给定负载上的变化                 | 目前没有固定外部实验仓库、实现、trace 或结果；toy 不能替代真实集群 | 已选为评测候选路径；当前交计划，固定协议与证据后运行 |

原创贡献拟落在从简单方案出发的条件分析：每一步指出哪个假设不再成立，新增机制是否改善资源与作业结果，以及代价是什么。其中区分“跳过当前放不下的任务”和“保护它未来开工”，用大作业持续缺少完整资源窗口的反例解释排序、借用与回收的条件。信息增量是让读者知道何时需要组级门槛、拓扑偏好、业务权益、窗口保护或恢复策略，而不只是再加一档优先级。该贡献仍需在正文中完整论证，来源数量本身不构成通过。

## 预期进入正文的产出

- 一条有条件的工程判断及其反例。
- 一份从设计目标、问题到整体架构的职责与状态映射，以及 Kubernetes + Kueue 的具体实现 case；Volcano 作为组级节点调度的备选，说明切换条件。
- 与设计目标逐项对应的可测量口径：资源有效使用、等待、完成和恢复成本；当前正文暂缓独立评测章节，恢复评测需求后再固定基线、业务分支对照与测量覆盖。
- 一张“机制 → 解决的问题 → 代价 → 适用条件”对照表，以成组开工、权限与额度、借用回收、窗口保护、恢复与解释为比较维度。
- 一张自绘的假设资源占用示意图，解释“总卡数够而约束不满足”或“连续小任务打断资源聚合”。不含实测收益，是否需要绘制在正文阶段决定。

暂无选入的外部图片，不复制官方文档图片，当前阶段未生成图片。

## 暂不进入正文

| 内容                                       | 原因                                                  | 去向                                 |
| ------------------------------------------ | ----------------------------------------------------- | ------------------------------------ |
| “不开 gang 会浪费 X% GPU”                  | 无工作负载、观测窗口、GPU 占用与有效计算协议          | 留作定量证据缺口                     |
| “优先级必须配抢占前 checkpoint”            | 通用必要条件过强，忽略周期 checkpoint、廉价重跑等分支 | 用恢复成本决策替代                   |
| “公平份额和 backfill 相互抵消”             | 省略算法、预留和回收条件                              | 改为有条件的反例分析                 |
| “排队可见性替代人工协调”                   | 无组织治理或用户研究证据                              | 仅保留解释已有规则的作用与边界       |
| Kueue/Volcano/Slurm 完整能力排名与配置手册 | 超出单一主线，版本矩阵会挤占机制分析                  | 正文只用必要例证                     |
| 六种虚构生产事故                           | issue 中的失败类型不是已发生事故证据                  | 仅用标明假设的机制反例，不伪装为复盘 |

## 覆盖与待补事项

三条核查线均完成：G1 成组与拓扑、G2 权限额度与恢复、G3 公平回填与可见性。G1/G2 为并行核查，主线综合和关键段落复核由主代理完成。实际读取官方 Kueue、Volcano、Kubernetes、Slurm 文档；未运行集群、模拟或性能测试。一次尝试的 `classical_fair_sharing/` 文档路径返回 404，未作为证据，改用已读 Fair Sharing 总览及 Preemption 文档区分概念。

- [ ] 用户确认标题、slug、文章核心与章节 flow。
- [ ] 固定 Kubernetes + Kueue case 的版本、API、feature gate、配置与应用恢复入口，核对方案中各项职责的实际覆盖范围。
- [ ] 如恢复评测需求，再确定外部评测仓库及不可变代码/数据/结果、工作负载来源、协议与复现入口，执行并按复现实验流程归档。
- [ ] 如要量化沟通减少：AI21 提供组织自述，尚缺窗口、记录与评估协议；不将其外推为普遍效果。

## 2026-12-05：Johng 系列资料对 flow 的适用性复核

本轮通过各页的 `.md` 路由读取用户给出的 7 组链接，并继续读取千卡集群专题第 28–36 篇。该专题按“批调度选型与 Volcano → 单机 CPU/NUMA → 跨机网络拓扑 → 训推混部与潮汐 → Binpack/Spread → 运行期重调度”展开，但各篇解决的是不同层的问题，不能合并成一张“高级调度器功能清单”。这些文章是二手综合与工程示例；其中的性能比例、故障数字和“生产标准答案”不进入本文证据，只用来发现机制和失效条件，关键语义继续以固定版本的 Kubernetes、Kueue、Volcano、Slurm 官方文档或源码为准。

### 资料来源、侧重与限制

| ID / 状态   | 资料与侧重                                                                                                                                                                      | 能改变设计判断的内容                                                                                                                                                                           | 使用边界                                                                                                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S49 partial | [CPU 亲和性与 NUMA 亲和性调度](https://johng.cn/ai/cpu-numa-affinity-scheduling)、[Docker 中的 CPU/NUMA 配置](https://johng.cn/ai/cpu-numa-affinity-in-docker)、专题第 30–31 篇 | CPU affinity、内存 NUMA、同 NUMA 的 GPU/NIC 和设备组合是不同约束；中心调度器看到的节点剩余量可能被 Kubelet 的 topology admission 拒绝。NRT/Numatopo 一类节点拓扑上报可以把不可放置节点提前过滤 | 本文当前没有逐 Pod 混部或细粒度 NUMA 性能目标。固定整机 Pod、同构硬件或无需本地资源组合时，可把这项复杂度消掉；只在节点内资源包会影响作业可运行时进入 V1，详细绑核和性能收益留在边界/实现分支 |
| S50 partial | [Slurm 与 Kubernetes 高网差异](https://johng.cn/ai/slurm-vs-k8s-high-performance-network)                                                                                       | 说明调度器必须知道自己负责到哪一层，也给出一个重要反例：整机 Pod、全互连机内拓扑和接近 full-bisection 的网络可以显著降低拓扑调度复杂度                                                         | 不据文章推导 Slurm 或 Kubernetes 的普遍胜负。高网拓扑是否是主问题取决于通信模式和网络架构；V1 必须保留“硬件与工作负载简化后无需启用”的停止条件                                                |
| S51 partial | [网络拓扑感知调度](https://johng.cn/ai/network-topology-aware-scheduling)、专题第 32 篇                                                                                         | 多级性能域比单个 rack label 更准确；hard 约束用等待换确定性，soft 约束用通信质量风险换较快启动；拓扑来源可能来自配置、UFM、RoCE 或标签并需要新鲜度校验                                         | HyperNode、LCA 和自动发现是 Volcano 实现路径，不是 system-design 必需概念。本文只保留 required/preferred 语义、来源与新鲜度、hard/soft 的等待和有效吞吐取舍                                   |
| S52 partial | [混合调度亲和与污点容忍](https://johng.cn/ai/hybrid-scheduling-affinity-toleration)、专题第 33 篇                                                                               | 亲和性负责把合规任务吸引到允许的节点，污点/容忍负责挡住没有通行证的任务；不同训练、推理和混部池可以有不同溢出方向                                                                              | 当前范围是静态训练池。无需为多池训推混部增加主版本；只有扩展到异构资源池或业务隔离时，才把 pool label、taint、tolerance 和 reclaim 作为条件分支                                               |
| S53 partial | [在线服务缩容控制](https://johng.cn/ai/hybrid-scheduling-scale-down-control)、专题第 34 篇                                                                                      | 删除排序、删除成本和 PDB 处理的是“缩谁、何时安全缩”，与作业准入和资源调度是不同职责；控制器发出的删除意图不等于执行端已经释放                                                                  | 当前没有在线推理弹性扩缩容。正文只借用“逻辑释放不等于物理结束”的状态边界，不引入 HPA、tide controller 或在线服务教程                                                                          |
| S54 partial | [批调度、拓扑与潮汐总览](https://johng.cn/ai/thousand-gpu-cluster/cloud-native-infrastructure/batch-scheduling-topology-and-colocation?series=1)，专题第 28–29 篇               | 多个痛点应按作用域拆为成组互锁、整机碎片、容量权益、优先级、异构设备与 fabric 约束；gang、quota/borrow、preempt/reclaim 回答不同问题，不能只按顺序把机制相加                                   | 所有痛点都是条件维度，不是必须全部进入 32 卡 case。队列、配额和抢占仍以 Kueue/Volcano 官方语义校准                                                                                            |
| S55 partial | 专题第 35 篇，Binpack 与 Spread                                                                                                                                                 | 节点打分依赖业务目标：集中放置有利于保住完整节点和后续大作业，打散有利于故障域与争用隔离；二者会和通信拓扑、可用性目标冲突                                                                     | 当前固定训练池保留“集中放置以保留 feasible bundle”的条件，不把 `binpack` 或 `spread` 写成通用最优。在线推理打散只作为范围外反例                                                               |
| S56 partial | 专题第 36 篇，运行期碎片与受控重调度                                                                                                                                            | 初始装箱不能阻止任务完成顺序在时间轴上制造碎片；受控重调度还要求目标节点预检、白名单、驱逐限流、PDB/恢复契约和避免反复迁移。驱逐成功不等于作业恢复并产生进展                                   | 这是当前 flow 最明显的内容缺口。应在 V2 后增加一个条件性的“运行期修复”阶段或支线，处理陈旧状态、碎块合并和受控重调度；长时间训练默认只做释放对账，不在没有恢复保障时自动迁移                  |

### 对当前 flow 需要应用的修改

1. **文章核心提升一个抽象层。** 不把“总卡数够却跑不起来”写成单个案例，而写成“资源需求没有转化成跨成员、节点、fabric 的执行契约”。可用表达式概括：`aggregate_free` 只是必要条件，真正要判断的是 `exists feasible_bundle(job, state)`。
2. **V1 内部拆成三次可行性检查。** 仍可保留“组级与放置可行性”一个版本，但正文依次核对：必需成员能否同时准入；单个成员能否在节点内获得 CPU、内存、GPU、NIC 等合法资源包；所有成员能否落在要求的 fabric 性能域。这样能区分 quota、group、node-local 和 cross-node topology，不让一个“gang”或“TAS”概括全部机制。
3. **V2 加入放置策略的条件。** 当前“装箱保留完整节点”保留，同时说明 Binpack/Spread 是打分政策，不是难题标签。评价对象应是“后续作业能否形成完整 bundle、通信是否退化、等待是否转移”，而不只是当前占卡率。
4. **增加条件性的运行期修复。** 在时间/碎片阶段之后，说明任务完成、成员退出和拓扑更新会改变初始放置；释放对账属于必须闭环，受控 descheduling/repacking 属于仅在检查恢复契约、目标可放置性和扰动预算后启用的扩展。
5. **把配额、优先级、公平明确为业务政策分支。** 它们仍需在启用时参与准入求值，但不应继续表现为 V0→V1→配额→优先级→公平的成熟度阶梯。配额回答容量权益，优先级回答服务顺序，抢占回答中断权限和恢复，公平回答一段时间内的竞争分配；业务没有要求时，简单 FIFO 或不启用该分支可以是终点。
6. **状态层加入来源与新鲜度。** 节点资源、NUMA/NRT 数据、fabric 拓扑和作业进度都可能延迟或过期。状态必须区分 `free / reserved / running / releasing / unknown`，决策事件记录本次使用的拓扑快照、来源、版本与时间；执行层再确认 Kubelet 准入、绑定、ready、rendezvous、有效进展和释放。
7. **评测加入跨层失败和机制取舍。** 除现有等待、JCT 与有效进展外，增加：硬约束违反、Kubelet/device admission 失败和重复调度风暴、hard 与 soft 拓扑的等待和通信质量对照、Binpack 与预留整机的后续可运行性、受控重调度后的恢复成功与额外扰动。没有拓扑来源数据时报告“未知”，不把未知当空闲。
8. **保留可简化边界。** 整机 Pod、网络接近 full bisection、单团队无政策诉求时，节点内设备子集选择和跨机拓扑检查可能都不值得引入。flow 应把“更简单方案仍然够用”的停止条件与增加机制的条件并列。

### 暂不应用到主 flow

- 训推三池、训练/推理差异化 Binpack·Spread、潮汐扩缩容、HPA、在线服务缩容与 `pod-deletion-cost`：属于混合在线负载，当前固定规模训练池没有这些前提。
- CPU 绑核、NUMA 策略和 HyperNode 的具体 YAML：只在 V1 的具体实现分支出现，且必须按固定 Kubernetes、Volcano 版本和实际硬件验证，不能变成系统设计主线。
- Slurm 与 Kubernetes 的完整能力排名：两套系统内部职责和扩展方式不同，资料对比不足以支撑普遍结论。
- 文章中的利用率、训练时间、恢复时间和“最优组合”数字：未形成同一 workload、版本、测量协议与原始结果链，不进入证据或评测结果。

## 2026-12-06：目标不是四项平行指标

用户指出“分配正确、有效使用、完成与恢复、可解释与可复核”没有分在同一层。复核后确认：

- 容量、独占、成员/角色、强制拓扑和释放确认决定候选方案是否合法，属于不能交换的硬约束；
- 团队配额、优先级、抢占权和公平份额属于可选业务约束，只有业务给出可审计政策时才进入；
- “资源产生有效进展”和“等待/完成时间可控”是合法方案上的两个结果目标，可能冲突，默认不乘未获授权的价值权重压成总分；
- 恢复会同时造成资源浪费和完成延迟，应拆进两项结果观察，不另列目标；
- 可观测性负责证明约束被遵守和目标已兑现，是横切目标，但仍需从 V0 建立状态、决策、执行三层。

正文和 flow 因此不再使用四行平行表。评测仍暂缓，当前只定义可测量口径，不写未执行的收益。

### 目标与版本的一致性复核

本轮按“硬约束 → 结果目标 → 三层观测”逐版核对正文，发现并修正三类混写。第一，V0–V2 是逐步加深结构判断的条件路径，不能被写成所有版本共用的成熟度阶梯；V3–V5 是业务政策分支，可以挂接到任何满足相应硬约束的结构基座。第二，V4 同时包含“优先级只调顺序”和“获准后才可抢占”两个条件分支，启用优先级不自动获得中断权。第三，V3 的借用归还需要抢占、V5 的抢占型公平，都必须复用 V4 的授权、受害选择和恢复协议。

同时把每版退出条件回指目标层：先检查硬约束，再判断有效进展与等待/完成时间，最后确认状态、决策、执行三层记录完整；业务分支还要满足获授权政策。仅页面可见、份额达标或占用率上升，都不能单独证明当前版本可以成为终点。

### 奥卡姆剃刀与系统设计术语复核

上一版曾把目标写成约束层、结果目标 A、结果目标 B 和横切目标。这种分层是成立的，但“功能正确性、资源效率、服务时效”仍像作者内部的验收分类，不如普通系统设计文章常用的问题直接。用户据此指出目标抽象后，本轮保留分层，只把名称和验收口径改成读者更容易复用的四项：

- **正确性**：有卡时，作业是否被放到同时满足容量、独占、成员和拓扑要求的可运行资源上；
- **资源利用与吞吐**：GPU 忙起来后，利用率是否转化成有效训练工作；
- **排队与完成时延**：作业从准入、ready 到最终完成各等多久；
- **可观测性**：状态、决策和执行结果能否沿同一任务还原。

正确性仍是硬要求；资源利用与吞吐、排队与完成时延仍是会冲突的性能结果；可观测性仍是横切能力。公平、优先级、抢占权和团队容量只有在业务给出可审计政策后才成为额外约束。恢复继续拆入吞吐损失与完成时延，不另立目标。问题章节的四类失效和 V0–V5 的触发条件不变；各版本退出条件改为直接回指这四项，避免正文使用目标分类、版本表使用另一套术语。

### 去防御性表达

用户随后要求避免防御性写作。正文保留受保护信息：合成负载条件、硬约束、未知时长、业务政策、Kueue/Volcano 的版本化能力边界、证据不足时不写收益数字。表达上把“不能说 X”改为“Y 负责 X”，把“不是 A”改为直接说明实际机制，把“无须继续”改为当前版本的完成条件。V0–V5 的顺序、引用和四项指标均未改变。

### 问题章节改为连续 trace

用户认为四个问题分类仍然抽象。问题章节改为跟随同一 32 卡场景：两个 rack 各空闲一台 8 卡节点时，16 卡作业的总量、额度与同 rack 可运行性分离；随后 4 卡任务进入未来 16 卡窗口，展示短期利用与队头等待的取舍；团队 B 借用 A 的容量后，A 返回引出归还和中断规则；最后 Pod ready、训练 rendezvous、GPU 活动和释放确认分开。原来四类失效仍作为这些事件的分析结果，不再先以分类名阻碍读者理解。

### 问题前置、目标收敛

用户指出问题与目标重复，并要求先讲问题。正文顺序改为“问题 → 设计目标 → V0–V5”：问题章承载 32 卡场景、共享背景、核心问题、V0 基线及四段失败 trace；目标章删除重复场景和故障复述，只从上一节导出四项成功条件与度量。flow 的三段外框、确认记录和写前目标同步调整。

## 2026-12-06：High-level 先给共同调度链，版本只解释增量

用户指出，High-level 中的 V0–V5 表与下方逐版展开重复，具体机制仍然难以理解；当前阶段先讲通用调度机制，不直接铺开 Kueue、Volcano 等实现产品。这里实际有两个不同层级的问题：表格只重复“每版新增什么”，没有先建立共同系统模型；逐版文字虽然使用了“bundle、reservation、ledger”等词，却没有始终跟随一个作业从提交到释放的状态变化。

本轮采用一份共同调度链作为 High-level 主体：

```text
提交作业
  → 选中候选作业
  → 形成可运行组合
  → 锁定资源
  → 启动并确认训练进展
  → 完成或收回
  → 确认释放
```

系统模型固定为四类信息：作业需求、可运行组合、占用记录和执行证据。V0 先跑通完整路径；V1 改变“组合是否真的可运行”的判断；V2 改变时间上的候选选择；V3 增加团队权益和借用 lease；V4 增加获授权的抢占事务；V5 改变同等级竞争时的 pending 顺序。每版只解释改变了哪一个决策、出现哪些状态、成本是什么以及何时停止，不再先放一张逐版功能表。

这次没有把 Kueue 和 Volcano 从研究中删除，但把两者退出当前正文主链。原因是现有资料已经足以支撑通用机制，而产品映射会把读者注意力从“为什么需要这项决策”拉到“哪个产品有哪个字段”。官方文档、源码、功能边界和版本差异继续保留在本讨论文件；若之后加入实现层，只能在读者已经理解共同调度链后，用局部映射回答职责归属，不能重新组织成第二条产品比较主线。

正文因此删除 V0–V5 总表，并重写逐版展开：V1 用“总卡数够但同 rack 拼不出布局”解释可运行组合；V2 用大作业、小作业和未知时长解释保护未来组合与绕过队头；V3 用 owner、borrower、allocation ID 和归还方式解释权益账本；V4 用高优先级作业与受害集合解释抢占事务；V5 用业务批准的权重与历史窗口解释公平排序。可观测性仍贯穿状态、决策、执行三层，评测继续暂缓。

仍需确认的只是表达效果和 V1/V2 的阅读负担，不改变文章主线、证据链或范围。下一步按实际渲染检查共同调度链和 V0–V5 是否容易跟随，再决定是否需要一张总览图；目前没有生成新图。

## 2026-12-06：问题压缩、目标表格化与版本目标映射

用户指出问题章仍啰嗦、重复且混乱，要求目标用“总结表格”，降低“是否知道作业时长”的反复强调，并让演化版本直接对应目标。此轮不改变设计主线，只重新安排信息密度：

- 问题章删除四个分类小标题和重复的 V0 介绍，保留一组合成场景、一个核心问题以及同一条资源 trace 上的四个连续失败点：布局不成立、空档是否该用、借出后如何归还、控制面状态是否兑现为执行结果。
- 目标章改为两列表格“目标 / 观察指标”。正确性对应硬约束违规和不可运行原因；资源利用与吞吐对应 GPU·秒、活跃率及固定训练配置下的有效工作；排队与完成时延对应准入、放置、ready、恢复与 JCT；可观测性对应三层记录能否按作业 ID 还原。
- 正文只保留一次范围说明：“真实完成时间与未来到达不在输入中。”V0 不再解释“不预测时长”；V2 只在讨论安全回填时提及运行上限，避免把信息不确定性写成贯穿全文的第二条主线。
- V 版本标题改为直接表达目标取舍：V0 最小正确性基线，V1 从卡数正确到布局正确，V2 在利用率与队头等待之间选择，V3 把容量承诺变成借用与归还规则，V4 兼顾优先级收益与恢复成本，V5 在公平政策下竞争容量。
- 每版结尾都回指目标：V0 交付正确性与最小观测；V1 主要提高正确性并以准入等待为代价；V2 调整利用率与队头时延；V3 和 V5 在业务政策成立后仍同时验收性能结果；V4 比较高优先级作业的时延收益与受害作业的吞吐、恢复成本。

flow 的 V 表同步增加“关联目标”列，并在写前验收目标中记录本轮的去重复要求。评测继续暂缓，没有新增实验或收益数字。

## 2026-12-06：取消版本编号，按目标组织方案

用户明确要求不要再用版本划分，改为按目标组织。复核后确认，`V0–V5` 会同时制造两种误导：第一，结构基线、时间策略和业务政策看起来像同一条成熟度阶梯；第二，读者容易追问某项能力属于哪个 V，而不是它服务哪个目标。容量权益、优先级和公平本来就是可以由业务单独启用的策略，不应因为排版顺序被理解成依赖关系。

正文因此改为四个目标章节：

1. **正确性**：从完整作业 FIFO 和整组预留出发，处理成员完整性、节点资源、强制拓扑、失败原因和释放确认；
2. **资源利用与吞吐**：用装箱、受控绕过、安全回填和团队容量借用利用空档，同时区分资源占用与有效训练进展；
3. **排队与完成时延**：把优先级、公平排序、中断授权和抢占恢复放在同一目标下，明确优先级不等于抢占权；
4. **可观测性**：用状态、决策、执行三层记录证明前三项目标是否兑现。

最后的“组合方式”只说明机制何时启用、何时撤回，不再使用版本顺序。`flow.md` 的章节外框改为“问题 → 目标表 → 共同调度链 → 四个目标章节 → 组合条件”，原版本表改为按目标列出的“最小机制、触发条件、增强机制、代价与停止条件”。实现产品映射继续留在本讨论记录，不进入当前正文。

## 2026-12-06：删除末尾机制组合总结

用户指出正文末尾“组合方式：从最小机制开始”是重复总结。该段没有新增设计事实、判断或证据，只把前面四个目标章节的机制再次串联；保留会让正文在可观测性之后多出一次结构回落。

正文因此直接停在“可观测性：状态、决策和执行必须对上”。`flow.md` 的章节外框同步收敛为“问题 → 目标表 → 共同调度链 → 四个目标章节”，按目标组织的机制表仍保留；机制选择由正文中的目标章节与问题触发来表达。

## 2026-12-06：把诊断指标收回到四个顶层目标

用户指出“资源利用与吞吐”“排队与完成时延”各包含两个不同结果，继续并列会让四行目标表读成六项。复核后把指标关系收紧为：

- **正确性**是硬约束；
- **有效吞吐**衡量资源忙出了多少训练工作，GPU·秒、空闲卡数和设备活跃率用于诊断浪费发生在哪里；
- **完成时延**以 JCT 为结果，准入、放置、ready、恢复和排队耗时用于拆分等待发生在哪里；
- **可观测性**负责把状态、决策和执行结果沿作业关联起来。

正文和 `flow.md` 的标题、目标表、机制表与判断句同步使用这四个名称。吞吐与时延仍是会相互拉扯的结果维度，利用率与排队时间不再各自冒充顶层目标。

## 2026-12-06：明确 JCT 的阶段边界

用户追问完成时延是否就是排队。复核后确认，完成时延是作业从提交到进入终态的端到端结果，准入排队只是其中一个区间。原文只列出排队、放置、ready 和恢复，既漏掉训练执行，也让执行中的恢复看起来像下一段相邻阶段。

正文与 `flow.md` 改为把 JCT 拆成准入排队、放置、ready/训练会合和执行四段。故障或抢占恢复发生在执行区间内，单独记录耗时、丢失步数和重算量；资源释放确认在 JCT 之后，属于正确性闭环。

## 2026-12-06：调度目标收窄为启动时延

用户追问调度器是否应关注 JCT。复核后确认，调度器需要观察 JCT 作为系统结果，但不能把整段 JCT 当作直接控制目标：调度器能影响准入排队、放置和抢占后的恢复启动，不能控制训练本身执行多久；真实作业时长未知时，在线优化 JCT 还会把执行波动误归因为调度收益。

四项顶层目标中的“完成时延”因此收窄为“启动时延”，观察区间从提交到首次产生训练进展，并按准入排队、放置、ready/训练会合拆分。抢占或故障恢复从旧执行停止后单独计时。JCT 保留为系统级校验结果，只在固定 workload 和执行前提时用于比较调度改动；资源释放确认仍在 JCT 之后，归入正确性闭环。

## 2026-12-06：八象限场景矩阵复核

用户提出以“租户数 × 任务数 × 单卡/多卡”的八个组合作为从简单到完整的文章 flow。该矩阵适合作为场景覆盖检查，但不适合直接展开为八步线性叙事；当前不修改 flow 与正文。

需要先解决四个问题：

1. **任务的含义不唯一。** 一个提交单位应称为 Job；一个 Job 内可包含多个 member/rank。若“多任务”指多个并发 Job，它会引入竞争；若指一个分布式 Job 的多个成员，它已经与“多卡”重叠。
2. **八个组合不构成单调的复杂度阶梯。** 从“单租户、单任务、多卡”走到“单租户、多任务、单卡”并不是在已有复杂度上继续增长，而是在切换问题类型。单任务本身也无法展示队列排序、吞吐与启动时延之间的取舍。
3. **多租户机制需要竞争才会显形。** 一个租户提交一个任务时可以检查配额归属，但无法展示公平、借用、回收和共享冲突；这些机制至少要有多租户的并发需求。隔离也不是多租户自动带来的能力，它取决于 GPU 型号、MIG/切分、节点池、安全与性能约束。
4. **任务类型与资源类型不属于同一层。** 训练、推理、开发、数据处理是业务标签；在线/离线、是否可抢占、是否有 checkpoint、优先级和时限才是可用于调度的属性。GPU 型号与异构池同样横跨单卡和多卡场景，不能只在单卡情形检查。

候选叙事保留“场景 + 问题 + 最小方案”的推进方式：

- 一条单租户、单卡 Job 的完整生命周期，先建立提交、准入、放置、首次训练进展和释放确认；随后允许顺序到达的多个 Job，用来观察最基本的占卡与出队。
- 单租户的单个多卡 Job，引入成员完整性、gang、rank、节点资源包和 rack 拓扑。
- 单租户的多个并发 Job，引入竞争、队头阻塞、碎片、装箱、回填，以及有效吞吐和启动时延的冲突。
- 多个租户在并发需求下共享资源，引入 nominal/guarantee、借用、回收、公平和权限边界；多租户单任务只作为一个可验证边界，不单独成为主章。
- 再按条件分支引入异构 GPU、任务类型、优先级、抢占和恢复；这些是横切策略，不由租户或任务数量自动决定。

八组合可以留在 flow 的评测矩阵或场景覆盖表中，用来检查各分支是否遗漏；正文主体按机制触发条件合并为四到五个阶段。可观测性继续从第一段开始横跨各阶段，四个目标作为每个阶段的验收维度，而不是正文的横向章节轴。

## 2026-12-06：多 Job 与多租户不是两个并列阶段

用户的直觉成立：把“多 Job”和“多租户”并列成两个演化步骤，会让读者觉得内容重叠。两者概念不同，但触发关系不同：多 Job 描述队列中是否存在并发请求和资源竞争；租户是每个 Job 携带的容量归属与策略属性。

更合适的组织方式是把“竞争队列”作为一个阶段，在其中逐层给同一个 Job 集合增加属性：

- 当多个 Job 同属一个租户时，先观察 FIFO、队头阻塞、装箱、回填，以及有效吞吐和启动时延的取舍；
- 给这些 Job 增加不同租户和容量权益后，再观察配额准入、借用、归还与公平；
- 给这些 Job 增加优先级、可抢占性与 checkpoint 能力后，再观察抢占和恢复。

多租户单 Job 只保留为边界用例：它可以验证某个租户的配额是否允许一个 Job 准入，但不能展示共享竞争。真正需要重点设计的是“同一群并发 Job 带有租户、优先级和恢复属性”，不是扩增租户场景数量。

## 2026-12-06：GPU 调度器组件边界

讨论调度器前要先划清狭义与广义范围。狭义调度器负责在某一时刻从 pending 请求中作出选择、找到可放置资源并提交绑定；完整 GPU 调度控制面还必须承接作业展开、队列、容量权益、拓扑发现、整组启动、释放对账和恢复。正文应使用完整控制面，同时明确核心 Placement 调度器只是其中一段。

可将其拆成八个逻辑组件；它们可以由多个服务实现，也可以在 MVP 中合并在同一进程，不代表必须拆微服务：

1. **Workload API 与 Job 控制器**：接收 Job，校验字段，展开为 PodSet、member/rank 和应用角色，维护作业级生命周期；不负责选择节点。
2. **队列与策略引擎**：保存 pending/running 请求，依据到达、优先级、公平窗口和业务策略决定候选顺序；不直接占用 GPU。
3. **容量与配额账本**：记录 tenant/team 的 nominal、guarantee、借用和已用量。配额是准入权限，不等于物理空闲。
4. **资源清单与拓扑快照**：汇总节点、GPU 型号、健康状态、设备可用量、节点标签、rack/switch 层级和占用情况；必须定义快照时点与一致性边界。
5. **准入与预留**：检查队列/租户权限、容量和整组需求，为通过者建立 reservation；物理资源未锁定时不能只改状态为 running。
6. **Placement 调度器**：按资格过滤和偏好打分选择节点/GPU/端口布局，输出 PlacementDecision；Kubernetes 场景可交由 kube-scheduler 或批调度器完成。
7. **原子提交与执行交接**：整组预留、绑定 Pod/设备、触发 device/network setup，并等待 ready/rendezvous；失败时负责回滚或保持 unknown 直到对账。
8. **生命周期对账、回收与可观测性**：确认终止、释放资源、归还借用额度，处理抢占/故障后的重排；同时记录状态、决策和执行证据。

抢占、公平和拓扑可以作为独立策略模块，也可以作为组件内的插件。checkpoint 的写入与恢复由训练框架负责；调度器只维护可抢占能力、中断授权、退出确认和恢复启动契约。设备真正被挂载由 kubelet、device plugin 或专用 agent 完成，调度器不能仅凭绑定成功宣称 GPU 已经可用。

用户要求把这部分放入文章。正文在“方案”章中增加“组件边界：从 Job 提交到资源释放”，用八类逻辑组件说明主责与边界，并明确调度控制面与训练框架、设备管理、网络配置之间的职责划分。`flow.md` 同步把组件边界纳入共同调度链的交付，不另起一条产品实现主线。

## 2026-12-06：阶段化组件图方案

用户要求重新讨论文章阶段，并为每个阶段提供对应组件图和组件职责说明。这里不采用八个笛卡尔组合逐格展开，而建议采用四个结构阶段加一个条件分支；每个阶段只引入前一步无法解决的新责任。

1. **单 Job、单卡：最小闭环。** 组件包括 Job API/控制器、最小 FIFO 队列、扁平 GPU 清单、Placement、Binding/Launch、Lifecycle/Reconcile 和 Observability。重点说明资源如何从 free 变成 reserved、running，并在确认释放后回到 free。
2. **单 Job、多卡：组级放置。** Job 控制器增加 PodSet/member/rank 展开；资源清单增加节点与 rack 拓扑；新增准入与整组 reservation；Launch 变成 gang coordinator，负责全组绑定、ready/rendezvous 和失败回滚。
3. **单租户、多 Job：竞争队列。** 队列从被动缓冲变成带策略的调度队列；资源账本记录所有作业占用；Placement 增加装箱、碎片与回填判断；决策记录解释被越过的 Job。主要验收有效吞吐与启动时延。
4. **多租户共享：容量权益。** Job 携带 tenant；新增配额/容量账本；Admission 同时检查物理资源与租户权益；Policy 增加借用、回收和公平；Lifecycle 在释放时归还借用额度。物理隔离作为取消资格约束进入资源清单与 Placement，不默认等于租户数量增加。
5. **获授权的抢占与恢复：条件分支。** 信息进入需求与恢复模块；Policy/Preemption 选择受害 Job；Eviction 等待 checkpoint/退出；Lifecycle 确认释放后重新启动目标，并记录丢失步数和恢复进展。checkpoint 实现仍在训练框架，调度器负责中断授权和执行契约。

GPU 型号、任务类型、在线/离线和优先级不是五个独立结构组件。它们分别作为 Job 的资格约束、资源属性、QoS 与排序输入进入已有组件；只有抢占会改变控制流，因此单独成为条件分支。

所有阶段图使用同一视觉语法：顶部保留同一条六节点最小链，蓝框表示基础路径，橙框表示当前阶段改变职责的位置，灰虚线表示反馈或释放，绿色带表示本阶段验收。下半区只回答一个核心问题，长解释留在正文和图注。

## 2026-12-06：删除过程图，改用文字链

作者最终要求删除过程图。此前尝试的编号节点、文字框和返还箭头都不再保留，正文只使用以下文字链：

`提交与展开 → 入队 → 准入：权限、容量权益、可行性 → 放置：选择节点、GPU 和拓扑 → 绑定：提交资源归属 → 启动：ready、rendezvous → 运行：训练步或吞吐进展 → 完成 / 失败 / 抢占 ↺ 释放与对账 → 重入队或恢复`

其中 `预留` 不是普遍存在的顶层阶段：准入实现可以创建 quota reservation，放置事务也可以短暂保留候选资源；正文分别解释。`生命周期` 包住主路径与返还回路，不是最后一个线性节点。通用过程与 16 卡 Job 案例仍分为两个正文小节，两者都不依赖图片。

当前交付状态：`flow.md` 保持 `confirmed`；`zh.mdx` 保持 `type: argument`、`status: draft`；`public/blog-assets/gpu-cluster-scheduler/` 与对应绘图脚本不再保留。

## 2026-12-11：同步 main 后的提议修订（未 apply）

### 同步结果

分支 `PokIsemaine/gpu-gang` 已 fast-forward 同步到 `origin/main` `4405465`（`9b8b7aa..4405465`，无本地提交冲突）。本次 main 带来三项与本文直接相关的变化，提案需要一并处理：

1. `example/article-flow-template.md` 与 `example/system-design-writing-template.md` 已删除，flow 不再套模板。现行 `flow.md` 第 5 行仍链接已删除的系统设计模板，应删除该行，不再引用模板。
2. 新增 agent 创作边界（#162）：`flow.md`、`zh.mdx`、`en.mdx` 由人落笔，agent 只在 `discussion.md` 提交未应用提案。因此本节是提案，`flow.md` 与 `zh.mdx` 未被修改，等待作者自行落盘。
3. 提议 flow 按新流程记在 `discussion.md`、由作者确认后写入 `flow.md`；review 须由独立 reviewer agent 执行，作者自审不计。

### 作者最新结构要求

正文只设两大主体章节：

1. **任务调度生命周期**：开头简单介绍完整流程，然后每个过程一个小节展开；
2. **可观测性**：状态、决策、执行三层如何沿同一 Job 回放。

开篇的问题与目标、结尾的适用边界和证据来源保留为前置/附属内容，不再与上述两章并列成分散的“全过程”“分阶段设计”等多套结构。

### 提议正文结构（未 apply）

```text
## 问题：资源数字为什么不是执行结果      （宽场景→合成场景→核心问题）
## 设计目标                              （正确性 | 有效吞吐 | 启动时延 | 可观测性）

## 任务调度生命周期
  开头：一条完整过程链 + 状态模型 + 组件职责边界（从现 flow §6 压缩前移）
  ### 提交与展开：Job 怎样变成可调度的 Workload
  ### 入队：pending Job 的顺序、公平、回填与唤醒
  ### 准入：权限、容量权益与整组可行性
  ### 放置：member 到节点、GPU 与拓扑
  ### 绑定：PlacementDecision 怎样变成排他资源归属
  ### 启动：ready、rendezvous 与首个训练进展
  ### 运行：训练进展、状态漂移与故障信号
  ### 终态、释放与恢复：完成/失败/抢占/取消/丢失分别怎样收尾

## 可观测性：状态、决策、执行三层怎样对上
## 适用边界与证据来源
```

### 对现行 `flow.md` 的具体改法（提案 diff）

1. 删除第 5 行已失效的模板链接；审阅记录改为引用本节提案（2026-12-11），状态保持 `proposed`。
2. §5 章节 flow 表从 12 行收敛为 5 行：问题、目标、任务调度生命周期（章内含 8 个过程小节，仅列小节名）、可观测性、适用边界与证据来源。不再逐过程重复解释。
3. 现 §6「全过程、最小基线与状态模型」的完整过程链、最小完整方案说明和状态模型，压缩为生命周期章开头的一段简介；逻辑组件表保留但移到章内简介之后，作为边界说明，不再单独成章。
4. 现 §7.1–7.8 原样提升为生命周期章的 8 个小节（内容不变，仅改父标题为「任务调度生命周期」），每个小节保留「本段目标 → 最小机制 → 考虑因素 → 输出与证据 → 实现信号」模板。
5. 现 §8 三层可观测性改为独立的「可观测性」章，置于生命周期之后；章内保留三层表和 Headlamp/metrics/heatmap 的职责信号，仍不配图、不设评测章节。
6. 现 §9、§10 合并为文末「适用边界与证据来源」一节；删除其中与生命周期、可观测性重复的总结句。
7. 写前验收目标同步改口径：`RR-SEC-GENERAL.001-.011`、`RR-SEC-HEADINGS.001-.008` 检查“两大主体章 + 生命周期内 8 个过程小节”的层级；其余编码不变。

### 不变项

- 合成场景（4 节点 × 8 卡、双 rack、1/4/16 卡、时长未知）与“未知时长是常态”不变。
- 四项目标与三层可观测性口径不变；不设评测章节，不写未执行的收益数字。
- 公平须有业务口径、优先级只影响顺序、抢占须另有中断授权与恢复协议，三条边界不变。
- 不配过程图；`zh.mdx` 仍为 `type: argument`、`status: draft`，本轮未修改。

## 2026-12-20：作者确认六章结构（提案，未 apply）

作者接受“通用生命周期在前、三个实现按同一生命周期展开、最后对比与可观测”的组织方式。本节取代 2026-12-11 中“正文只设两大主体章节”的编号方案；问题、目标、场景和三层观测口径不变。

### 确认后的章节安排

开篇仍保留问题、合成场景与设计目标作为前置内容；主体按以下六章组织：

```text
## 1. 任务调度生命周期

开头先用一条完整过程链和状态模型建立共同语言，再逐节展开：

- 提交与展开
- 入队
- 准入
- 放置
- 绑定
- 启动
- 运行
- 终态、释放与恢复

每节按“状态目标 → 最小机制 → 考虑因素 → 输出与证据”展开。通用章不绑定 ClusterQueue、PodGroup、Session 等产品对象；这些对象放到后续 case 中映射回同一条链。

## 2. Kubernetes 原生调度

先说明本章讨论的是 Kubernetes 原生调度路径：Job 等控制器、kube-scheduler 与 kubelet 分别承担什么职责，避免把整个 Kubernetes 写成 kube-scheduler 一个组件。

### 2.1 基本概念
### 2.2 工作流程
### 2.3 能处理什么，以及相对训练集群缺什么

## 3. Volcano scheduler

### 3.1 基本概念
### 3.2 工作流程
### 3.3 支持特性与边界

## 4. Kueue scheduler

### 4.1 基本概念
### 4.2 工作流程
### 4.3 支持特性与边界

## 5. 三种 scheduler 总结对比

用一张以通用生命周期职责为维度的表比较 Kubernetes 原生路径、Volcano 和 Kueue；每格写清“谁负责生命周期哪一段、作用单位、依赖和边界”，不写成功能支持排名。

## 6. scheduler 可观测

沿用状态、决策、执行三层，并分别说明三种实现在每层能提供什么证据、仍缺什么，最后回到同一 Job/attempt 时间线的关联方式。
```

### 各实现章的统一写法

1. 先用一句话限定它在通用生命周期中的位置，避免把不同层次的系统并列成“三种同质 scheduler”：
   - Kubernetes 原生：只有 kube-scheduler 负责 Pod 放置与绑定，其他阶段由 Job 控制器、kubelet 和控制器组件承担；
   - Volcano：在批作业范围内提供队列、组级判断、节点放置、绑定与回收；
   - Kueue：负责 Workload 队列、准入、容量权益和相关政策，最终 Pod 放置通常委派给 kube-scheduler 或其他 scheduler。
2. “基本概念”只解释理解流程必需的对象，不展开 YAML 字段手册。
3. “工作流程”沿第 1 章的生命周期逐段映射，突出该系统拥有、改变或委派的步骤。
4. “支持特性与边界”把 gang、配额、公平、拓扑和抢占放回它们改变决策的阶段；版本、feature gate、action/plugin 组合限制与未覆盖职责必须就近说明。
5. 第 5 章只做横向比较，不重复三个 case 的完整流程。建议比较维度为：生命周期职责、调度单位、队列与容量、组级与拓扑、抢占回收、启动与执行边界、可观测入口、适用条件。

### 第 6 章的分工

- **状态层**：Kubernetes Pod/Node/Event，Volcano Job/PodGroup/Queue/session，Kueue Workload/LocalQueue/ClusterQueue/reservation；
- **决策层**：过滤与打分、队列越过、准入失败、受害集合、抢占与重排原因；
- **执行层**：Pod ready、设备挂载、rendezvous、训练步/吞吐、退出与释放确认。

结论指向职责组合：单个项目通常只覆盖某些阶段或某一层证据；完整解释一条训练 Job 仍要把调度控制面、节点/应用指标和业务政策时间线对齐。

### 落盘状态

- 本节是已由作者确认方向、但尚未写回 `flow.md` 的提案；agent 按仓库 #162 边界不直接修改受保护文件。
- 后续写回时还需删除现行 `flow.md` 中已失效的系统设计模板链接，移除旧的“实现信号”混写，并将现行 lifecycle 的 8 个过程小节保留在通用章中。
- 不新增评测章节，不配过程图，不写未执行的性能收益；`zh.mdx` 本轮未修改。

## 2026-12-20：Volcano 章节讨论单位确认与证据基线

### 作者决定

第 3 章以 **Volcano 批调度控制面** 为讨论单位，包括 VolcanoJob/PodGroup/Queue 控制器、admission 和 scheduler；重点展开这些组件拥有或改变的入队、准入、放置、绑定与回收阶段。kubelet、设备/网络运行时和训练框架明确列为外部职责，并说明 Volcano 把哪些步骤委派给它们。

这个范围用于统一本章、第 5 章对比和第 6 章可观测中的 Volcano 角色。正文仍需在首次出现时说明：`volcano-scheduler` 只是其中一个进程，不能把整个 VolcanoJob 生命周期归给它。

### 已核查的证据基线

资料版本为 Volcano v1.16.1（2026-11-26），源码证据位于 v1.16.1 tag `a2543678633b4e30fda413f8ad386fc34e10f8ae`。完整证据与限制记录在：

- `research/volcano/README.md`
- `research/volcano/sources.md`
- `research/volcano/search-results.md`

已确认的核心流程为：VolcanoJob 控制器展开 Job 并维护 PodGroup，scheduler 周期性打开 Session、按配置顺序执行 actions，插件提供排序、准入、过滤、打分和抢占/回收规则。默认 actions 为 `enqueue, allocate, backfill`；关键组合限制包括 enqueue 与 preempt/reclaim 的触发冲突、普通 preempt 跳过含 `networkTopology` 的 Job、capacity 与 proportion 互斥，以及 Volcano 内部 ready 不等同于 Kubernetes Ready 或训练进展。

### 下一决策

在“控制面”范围内，决定 3.3 的支持特性是围绕通用生命周期选取少量核心机制，还是铺开 Volcano 的完整能力地图。

### 作者决定：采用完整能力地图

作者选择 B：3.3 覆盖 Volcano 较完整的能力面，不只保留 gang、队列、拓扑和抢占四组核心机制。后续仍需用生命周期阶段组织内容，并保留版本、feature gate、插件/action 组合和职责边界，避免把“列到了”写成“已保证”或“建议默认启用”。

已核对的主仓库能力入口包括 Queue/Hierarchy、gang/SubGroup、preemption/reclaim、网络拓扑 HyperNode、调度门控、DRA、NUMA、NodeGroup、ResourceStrategyFit、TaskTopology、fairshare、unschedulable job cache、binpack、多调度/agent-scheduler、在线离线混部及 GPU/NPU 虚拟化等。相邻能力需区分交付位置：

- 主仓库内有 `agent-scheduler`、Volcano agent/colocation 和独立 HyperNode controller；
- 多集群调度由独立子项目 `volcano-global` 提供；
- 官网 KeyFeatures 中的负载感知 descheduling 指向独立仓库 `volcano-sh/descheduler`。

### 下一决策

“完整能力地图”是否把上述独立子项目一并纳入 3.3，还是只把主仓库能力作为正文主体、把相邻项目作为边界补充。

### 作者决定：主仓库完整展开，相邻项目作为边界补充

作者选择 A：3.3 以 `volcano-sh/volcano` 主仓库交付的批调度控制面能力为主体；`volcano-global` 的多集群调度和 `volcano-sh/descheduler` 的运行后重排作为独立项目放入边界小节，说明它们扩展的生命周期环节、协作方式和使用前提，不展开成两个完整产品章节。

### 下一决策

为能力地图固定版本口径：以 v1.16.1 为统一基线并只标注会改变设计判断的版本/成熟度信息，还是采用版本中立的写法。

### 作者决定：统一以 v1.16.1 为基线

作者选择 A：第 3 章以 Volcano v1.16.1 作为唯一核对基线。正文不逐条重复版本号；Alpha、默认关闭、deprecated 或组合行为跨版本变化的机制在对应条目旁就近标注。`v1.17.0-alpha.0` 不作为正文能力依据。

### 下一决策

完整能力地图中，所有能力是否使用相同展开深度，还是采用“完整矩阵 + 重点机制展开”的层次。

### 作者决定：完整矩阵加重点机制展开

作者选择 A：3.3 先用一张能力矩阵覆盖主仓库全部能力域以及两个独立项目的边界，矩阵包含能力面、作用的生命周期阶段、解决的问题、启用依赖和限制；随后只对会改变整体设计取舍的机制展开正文。其余能力在矩阵中保留可核对的结论，不写成逐插件配置手册。

### 下一决策

确定哪些机制进入矩阵之上的“重点展开”集合，避免后续写正文时临时扩缩。

### 作者决定：重点展开四组生命周期机制

作者选择 A。矩阵之上的正文展开限定为四组：

1. 组级启动：`minAvailable`、SubGroup、gang；
2. 队列与容量：capability/deserved/guarantee、借用、回收、fairshare；
3. 拓扑放置：HyperNode、TaskTopology、PodGroup anti-affinity、装箱；
4. 抢占与资源回收：普通 preempt/reclaim、gang actions 及其拓扑与版本限制。

DRA、NUMA、GPU 虚拟化、在线离线混部、agent-scheduler/sharding 等保留在完整矩阵与边界说明中，不在 3.3 展开为独立教程。

### 下一决策

在“队列与容量”组里，`fairshare` 的默认口径与文章已确认的“公平口径和权重由业务提供”需要对齐。v1.16.1 的 `fairshare` 以 namespace 为计量对象，跟踪衰减资源秒（默认半衰期 4 小时），用户指南明确不要求管理员配置权重，也不会抢占运行中 Job。它提供的是“同队列内 namespace 的等权历史份额”这一具体策略；若业务需要不同权重或窗口，必须另行声明政策，不能用该插件默认值代替。

### 作者决定：fairshare 作为显式策略展开

作者选择 A。3.3 保留 `fairshare`，并写清：

- 计量对象是同一 Queue 内的 namespace；
- 使用衰减的资源秒，默认半衰期为 4 小时；
- 默认按等权份额影响 pending Job 排序，可选用 enqueue gate；
- 不抢占正在运行的 Job；
- 启用该插件等于接受一套具体的等权、历史用量和衰减窗口假设；业务若要求不同权重或窗口，需要另外定义政策，不能把默认实现当作通用公平原则。

### 下一决策

已有 Volcano 采用者材料（iQIYI、小红书、类脑、OpenI-Octopus）是否进入 3.3，以及以什么形式出现。现有材料主要描述 2020–2021 年工程实践，适合说明机制动机，不适合充当当前版本能力或性能评测。

### 作者决定：采用者材料就近作为机制证据

作者选择 A。3.3 不设独立生产案例小节；只在对应机制旁使用最必要的短证据，并标明历史时间与证据限制：

- iQIYI 的 4 卡作业被拆为 2+2，可用于说明组级启动的动机；
- OpenI-Octopus 的授权抢占、停止通知和延迟抢占，可用于说明抢占需要单独的中断契约；
- 小红书、类脑等材料只在能解释某项机制取舍时出现，不逐一铺陈，也不把自报吞吐或等待数字写成 Volcano 的机制保证。

### 下一决策

3.2 的工作流程怎样同时覆盖默认基线和条件能力。v1.16.1 默认 actions 是 `enqueue, allocate, backfill`，preempt/reclaim 以及 gang actions 按配置加入，且存在互相冲突的组合；不能画成一条“默认全部开启”的固定流程。

### 作者决定：默认基线加条件分支表

作者选择 A。3.2 先按 v1.16.1 默认配置说明 `enqueue → allocate → backfill` 的一次 Session，再以条件分支表说明加入普通 preempt/reclaim、gangPreempt/gangReclaim、Scheduling Gates、拓扑插件和 Unschedulable Job Cache 后改变哪一步、依赖哪些配置、与哪些 action 不能混用。工作流程必须能按某个明确配置还原，不能形成一条所有 action 同时开启的流水线。

### 下一决策

Volcano 可观测能力放在哪里：3.3 只说明它暴露哪些信号及不能证明什么，完整的三层映射留给第 6 章；还是 3.3 展开 Volcano 的状态、决策、执行信号，第 6 章只做三种实现对比。

### 作者决定：可观测统一放到第 6 章

作者选择 C。3.3 不写 Volcano 的状态对象、指标、事件和日志清单；Volcano 的观测信号、缺口以及与 Kubernetes、Kueue 的状态/决策/执行三层对齐，全部放到第 6 章。若某项机制边界本身需要“调度器无法证明训练进展”才能解释，可在该机制处用一句话说明职责边界，不展开观测字段。

### 下一决策

3.3 中“边界”应覆盖哪些内容：只写机制、配置组合和职责边界，还是同时给出何时选 Volcano 的选型建议。

### 作者决定：边界写机制、组合与职责

作者选择 A。3.3 的边界包括：

- 版本、feature gate、插件顺序与 action 组合限制；
- Volcano 控制器、scheduler、kubelet、运行时和训练框架之间的职责切分；
- 调度器无法保证的运行结果，例如 Kubernetes Ready、训练进展、checkpoint 正确性和旧执行者已停止；
- 独立项目与主仓库的交付边界。

“什么时候应选择 Volcano”“与 Kueue 或原生调度器相比如何选”留给第 5 章，不在 3.3 写成采用建议。

### 下一决策

完整能力矩阵的粒度。建议以能力面而不是每个插件或 action 作为主键，避免矩阵退化成功能清单。

### 作者决定：采用 10 个能力面

作者确认 10 个能力面作为 3.3 完整矩阵的主键：

1. Workload 与生命周期；
2. Queue 与容量；
3. 排序与公平；
4. 组级启动；
5. 节点过滤与选择；
6. 网络拓扑；
7. 抢占与回收；
8. 设备与资源约束；
9. 控制面规模；
10. 在线离线混部。

`volcano-global` 的多集群调度与独立 `descheduler` 放在相邻项目边界表，不并入主仓库能力行。矩阵按能力面对齐生命周期阶段、机制、启用依赖和边界；四组重点展开仍按本记录前面的决定执行。

至此，Volcano 章节的章节范围、版本、覆盖粒度、详略层次、重点机制、案例用法、工作流表达、可观测归属和边界口径均已确认。

### 作者反馈：DRA 必须作为重点

作者指出 DRA 是核心机制，不能只留在能力矩阵中。DRA 需要进入正文展开，并与设备请求、容量配额、可行性放置、绑定、占用统计和释放对账对应。

已核对 Volcano v1.16.1 的相关边界：

- DRA 依赖 Kubernetes 的 `DynamicResourceAllocation` 能力、支持的运行时/CDI、DRA driver 和 Volcano predicates 配置；
- v1.15 起 DRA scheduling 默认对齐 Kubernetes 1.34+ 的 DRA 默认值，但具体部署仍需核对 API、feature gate 和 driver；
- capacity plugin 可把 DRA `ResourceClaim`/DeviceClass 纳入同一队列配额模型；
- DRA-only Pod 仍需要走 allocate 和 gang 判定，不能落到只处理无普通请求/无 DRA claim 的 backfill；
- 代码对 `FirstAvailable` 和 `allocationMode=All` 的 DRA quota tracking 有跳过/限制，逻辑配额通过也不等于物理设备一定可分配；
- Volcano 的 DRA 支持不替代训练框架对新分配的 GPU 的初始化、通信与训练进度验证。

### 下一决策

DRA 如何进入既有 32 卡整卡场景：在通用生命周期中增加 DRA 对照路径，还是把整篇文章的基础设备模型改成 DRA。

## 2026-12-20：未应用提案：第 3 章 Volcano scheduler 章节底稿

以下内容仍是未应用提案，供作者审阅；未修改 `flow.md`、`zh.mdx` 或 `en.mdx`。

本轮沿用已确认的版本基线 Volcano v1.16.1、章节范围和 10 个能力面。对上面未定项，本提案选择“在通用生命周期中增加 DRA 对照路径”：文章仍以 4 节点、每节点 8 张整卡的合成场景为主，DRA 作为并行设备分配方式说明，因为这样可以保留全文已经确认的场景和问题，同时把 DRA 的设备请求、配额、过滤、绑定和释放讲清楚。

### 3.1 基本概念

本节只回答两个问题：Volcano 有哪些对象，以及一个调度周期由谁决定做什么。

开头先限定范围：

> Volcano 是面向 Kubernetes 的批调度控制面。它把作业作为一个组做队列治理和资源决策，再把通过判断的 Pod 交给 Kubernetes 绑定和运行。

然后交代四类组件及职责：

- **控制器**：VolcanoJob 控制器把 Job 的 tasks、replicas、`minAvailable` 展开为 PodGroup 和任务；Queue 控制器维护队列状态；其他 workload 需要由对应控制器创建 PodGroup。
- **admission**：负责默认值、校验，以及可选的 Scheduling Gates 注入。
- **scheduler**：每个周期打开一个 Session，读取集群快照，按配置顺序执行 actions；plugins 提供排序、过滤、打分、组条件和可驱逐判断。`volcano-scheduler` 只是这个控制面中的一个进程。
- **外部执行者**：kubelet、容器运行时、设备/网络插件和训练框架负责容器启动、设备注入、Pod Ready、rendezvous、训练步和 checkpoint。

再定义流程中反复出现的对象，不展开 YAML 字段：

| 对象                | 在流程中表示什么                                                                             |
| ------------------- | -------------------------------------------------------------------------------------------- |
| Job / Task          | 用户提交的作业及其任务                                                                       |
| PodGroup            | scheduler 判断整组是否可启动的调度单位，携带 `minMember`、`minResources`、队列和必要拓扑条件 |
| Queue               | 团队共享容量的治理边界，承载上限、权益、保留量和借用关系                                     |
| HyperNode           | 由真实网络拓扑整理出的层级性能域，如节点、机架或更上层域                                     |
| Session / Statement | Session 是一次周期的快照；Statement 记录试探分配、预占和驱逐，条件不满足时可以整体回滚       |

最后用一句话划清本章边界：Volcano 的结论到“资源已分配、已进入绑定或已决定驱逐”为止；Pod 是否 Ready、训练是否产生有效步数、checkpoint 是否正确由外部组件证明。

### 3.2 工作流程

本节先用默认配置走通一轮调度，再列出改变路径的条件能力。默认 Session 画成一条最短路径：

```text
提交与展开 → enqueue → allocate（提交 Statement）→ backfill → 关闭 Session
后台 binder 异步绑定已提交的任务
```

Volcano 将通用生命周期里的“准入”和“放置”拆开：`enqueue` 先判断 Job 是否有资格进入队列；Pod 创建后，`allocate` 再核对队列容量，并在同一次试探中完成节点、设备和拓扑放置。这样失败可以发生在不同阶段，但资源归属只有 `allocate` 提交后才成立。

对应通用生命周期：

1. **提交与展开**：VolcanoJob 控制器维护 PodGroup 和任务。此时还没有资源归属。
2. **入队**：`enqueue` 检查 Queue 是否开放、准入规则和容量，把有资格的 Job 从 Pending 推进到 Inqueue；vcjob 控制器随后才会创建 Pending Pod。若 enqueue 一直拒绝，preempt/reclaim 可能没有 Pod 可驱逐。
3. **准入与放置**：`allocate` 按 Queue → Job → Task 选择候选，调用 priority、DRF、gang、predicates、queue capacity、topology 和设备插件。它在 Statement 上试探完整组合，满足组门槛后再提交；`backfill` 只处理没有普通资源请求、也没有 DRA claim 的 BestEffort 任务。
4. **绑定**：allocate 提交 Statement 时把绑定任务交给后台 binder；binder 为 Pod 写入节点。Pod 获得节点名，但容器尚未启动。
5. **启动、运行、终态与释放**：kubelet 和设备/网络运行时启动容器，训练框架完成 rendezvous；Pod 失败、取消、抢占或删除后，由控制器和运行时收尾，scheduler 在观察到旧占用结束后才重新计入可用容量。

默认 actions 是 `enqueue, allocate, backfill`，默认 plugins 是 `priority, gang, conformance` 与 `overcommit, drf, predicates, proportion, nodeorder`。它们构成一个可部署基线，不等于所有能力默认开启。

条件能力按“改变哪一段”加入，而不是拼成一条所有 action 同时启用的流程：

| 加入的能力             | 对一轮 Session 的改变                                                                                                    | 必要配置与路径限制                                                                                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 队列回收与抢占         | 在分配之外增加驱逐决策，但驱逐后的 Pod 不会立刻释放资源；只有等旧执行者停止并被观察后，下一轮才能复用                    | `preempt` 处理同 Queue 内竞争，`reclaim` 处理跨 Queue 的借用回收；两者需显式加入 actions。enqueue 拒绝时可能没有 Pending Pod 给它们处理                           |
| gang 粒度抢占与回收    | 从任务级挑选受害者，改为检查目标任务组能否在某个域内完整落地，再决定是否驱逐一组任务                                     | v1.15 引入的 `gangPreempt/gangReclaim` 已是 Alpha，需替换对应旧 action；不要与旧 `preempt/reclaim` 混配                                                           |
| 容量插件与拓扑域       | 队列使用显式 `capacity`，节点选择先收窄到 HyperNode 等拓扑域，再在域内过滤和打分                                         | `capacity` 与 `proportion` 互斥；`network-topology-aware`、HyperNode 或 PodGroup anti-affinity 需要显式配置                                                       |
| 队列门控与无效重试缓存 | Scheduling Gates 把等待队列容量的 Pod 留在 autoscaler 看不到的状态；Unschedulable Job Cache 在拒绝条件没变时跳过重复过滤 | 两者都是 Alpha、默认关闭。Gates 需要 scheduler 与 webhook 同时开启，且依赖 `capacity`；解除门控后没有超时。cache 只覆盖已实现 HintProvider 的插件，并保存在内存中 |
| 历史公平排序           | 在同一 Queue 内按 namespace 的历史用量调整 pending 顺序，可选地在 enqueue 阶段限流                                       | `fairshare` 需显式配置；默认按等权、4 小时半衰期衰减的资源秒排序，不改变运行中任务的归属                                                                          |

这样，3.2 只解释“配置后流程怎样变”，具体语义、代价和职责边界放到 3.3。

### 3.3 支持特性与边界

本节先用一张表覆盖主仓库的完整能力面，再展开会改变系统设计判断的机制。矩阵只说明能力存在、作用阶段和启用条件，不写成插件手册。

| 能力面              | 作用的生命周期阶段               | v1.16.1 提供的机制                                                                                                                       | 启用依赖                                                                                                                                                                       | 主要边界                                                                                                                                                  |
| ------------------- | -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workload 与生命周期 | 提交、展开、终态                 | VolcanoJob/Task、PodGroup、CronVolcanoJob；兼容外部控制器创建的 PodGroup/Pod                                                             | VolcanoJob 支持默认开启；其他 workload 由对应 controller 创建 PodGroup                                                                                                         | 控制器负责展开与状态同步；scheduler 不验证 Pod Ready、训练步或 checkpoint                                                                                 |
| Queue 与容量        | 入队、准入、回收                 | `capability` 上限、`deserved` 权益与回收线、`guarantee` 保留量、借用、父子队列、`reclaimable`、Queue priority、Scheduling Gates 队列准入 | `capacity` 与 `proportion` 二选一；层级队列依赖 `capacity`；NamespaceQueue 与 Scheduling Gates 是默认关闭的 Alpha；Gates 还需要 scheduler 与 webhook 同时开启并依赖 `capacity` | 容量是逻辑账本，不制造物理节点；已有任务占住容量时，归还仍要经过回收和停止确认；Gates 解除后没有超时                                                      |
| 排序与公平          | 入队、分配前排序                 | priority、Queue priority、DRF、可选 fairshare                                                                                            | priority/gang 等在默认配置；fairshare 需显式加入并安排相对顺序                                                                                                                 | fairshare 是同一 Queue 内按 namespace 历史资源秒排序的具体策略，默认等权、半衰期 4 小时，只影响 pending，不抢占运行中 Job                                 |
| 组级启动            | 准入、放置                       | `minAvailable`/`minMember`、任务级 `minAvailable`、SubGroup 与 `minSubGroups`、gang plugin                                               | gang 在默认配置；SubGroup 需要 PodGroup/Job 中声明对应策略                                                                                                                     | 检查的是 scheduler 内部可启动数量，不等于 Kubernetes Ready 或训练会合；`minAvailable < replicas` 允许分批启动                                             |
| 节点过滤与选择      | 放置                             | predicates、nodeorder、binpack、ResourceStrategyFit、NodeGroup、PDB、extender                                                            | predicates/nodeorder 在默认配置；其余按配置启用                                                                                                                                | 过滤和打分基于调度快照，不能保证运行时驱动、网络和训练不失败                                                                                              |
| 网络拓扑            | 放置、整组选择                   | HyperNode、`networkTopology` hard/soft、`network-topology-aware`、域级 binpack、TaskTopology、PodGroup anti-affinity                     | 需要 HyperNode CR；自动发现依赖 UFM、节点标签等数据源，RoCE 自动发现暂不支持；插件需显式配置                                                                                   | HyperNode 必须反映真实网络；hard 条件不满足会持续 Pending；v1.16.1 普通 preempt 跳过含 `networkTopology` 的 Job；SubGroup affinity/anti-affinity 仍是提案 |
| 抢占与回收          | 准入失败后的资源让渡、回收       | 同 Queue preempt、跨 Queue reclaim、PDB 保护、gangPreempt/gangReclaim                                                                    | action 需显式配置；gang actions 为 Alpha 且不能与旧 action 混配                                                                                                                | 驱逐决定不等于进程已停止；训练恢复、checkpoint 和重算由应用承担；拓扑、策略和插件组合必须逐一核验                                                         |
| 设备与资源约束      | 准入、过滤、打分、绑定、释放计数 | 标准 device-plugin 资源；DRA predicates、队列 DRA 配额与打分；NUMA；HAMi-core/MIG vGPU 与 vNPU；overcommit                               | DRA 依赖 Kubernetes API、feature gate、DRA driver、CDI 和 Volcano 配置；NUMA 依赖资源拓扑上报与 kubelet；vGPU/vNPU 依赖外部 device plugin 和运行时                             | DRA 逻辑配额不等于物理设备可分配；NUMA 不覆盖 GPU 拓扑；设备共享不等于训练隔离；离线释放依赖状态观察                                                      |
| 控制面规模          | 全周期的调度吞吐与重试           | NodeShard sharding、`none/soft/hard` 模式、Agent Scheduler 单 Pod 快速路径与多 worker、binding-version 冲突重试、Unschedulable Job Cache | 需要配置分片、NodeShard 和相应组件；cache 是默认关闭的 Alpha                                                                                                                   | 分片牺牲部分全局最优性来降低冲突和延迟；cache 不持久化，插件覆盖不全或层级 capacity 时不缓存                                                              |
| 在线离线混部        | 运行与资源抑制                   | volcano-agent DaemonSet、LC/HLS/LS/BE QoS、动态超卖、CPU burst、网络带宽隔离                                                             | 需要节点标签、agent、内核 cgroup/tc/eBPF 能力                                                                                                                                  | 用于 CPU/内存/网络混部，不等于 GPU 计算卡共享，也不是基础调度器的默认行为                                                                                 |

主仓库之外还有两个相邻项目，它们不并入上表：

| 项目                     | 扩展的生命周期环节                | 与主调度器的关系                                                                      | 边界                                                            |
| ------------------------ | --------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `volcano-global`         | 跨集群的任务分布与全局队列/优先级 | 作为独立子项目与 Karmada 协作，把集群当作更大范围的调度对象                           | 不能据此声称单个集群内 GPU 拓扑和 Job 生命周期自动跨集群一致    |
| `volcano-sh/descheduler` | 运行后的热点驱逐                  | LoadAware 依赖 Prometheus/node-exporter 读取节点实际负载，驱逐后交给 scheduler 重调度 | 驱逐不等于找到替代节点，也不负责 checkpoint、恢复或训练继续进展 |

矩阵之上只展开五组会改变整体设计的机制。

**第一组：组级启动。** 从场景中的 4 卡作业说起：它可能由 4 个单卡 Task 组成，只有达到 `minAvailable` 才算可调度；多角色作业还可以用 SubGroup/`minSubGroups` 分别约束角色组。`allocate` 先在 Statement 中试探完整组合，满足 gang 条件才提交；否则回滚，避免只绑定一部分后长期空占资源。iQIYI 在 2021 年把 4 卡作业拆成 2+2 的材料只用于说明这个动机，不作为当前版本结果。边界是 Volcano 的 ReadyTaskNum 会把 Allocated、Binding、Bound、Running、Succeeded 等调度状态计入，不能推出 Pod Ready 或 rendezvous 完成。

**第二组：队列容量与借用。** `capability` 规定队列最多能用多少，`deserved` 规定借用何时应被回收，`guarantee` 规定其他队列不能占走的保留量。空闲时，队列可借走其他队列暂时不用的容量；当权益队列需要收回时，必须有 reclaim 和受害选择，而且旧任务真正停止后资源才可重新分配。`capacity` 适合明确写出各队列额度，`proportion` 用 `weight` 随集群总量自动计算权益，两者互斥。Queue priority 决定队列服务与回收顺序；fairshare 是另一层显式政策：只在同一 Queue 内按 namespace 历史用量排序 pending，默认等权、4 小时半衰期，不替代业务权重，也不会通过抢占兑现份额。

**第三组：拓扑放置。** `networkTopology` 回答“这一个 Job 或 SubGroup 应尽量收在哪个 HyperNode 内”，hard 条件不满足就保持 Pending，soft 条件允许退让；PodGroup anti-affinity 回答“多个 PodGroup 是否要分开”；TaskTopology 表达同一 Job 内 task 之间的亲和、反亲和和顺序；域级 binpack 把任务尽量放进已有负载的域，为其他完整域保留空间。放入的前提是 HyperNode 与真实 fabric 一致；即使拓扑放置成功，调度器也不能保证通信或训练吞吐。

**第四组：DRA 设备路径。** 对原有 32 张整卡场景，文章仍使用标准整卡资源模型。DRA 对照路径则把 GPU、内存切片或其他设备能力写成 `ResourceClaim`/`DeviceClass`。生命周期对应关系变成：入队和分配阶段由 `capacity` 将 `deviceclass/<DeviceClass>` 计入队列配额；节点过滤由 predicates 的 DRA 路径判断是否有匹配设备；绑定后由 DRA driver、kubelet 和 CDI 完成物理设备分配与注入；Pod/claim 结束后再释放。DRA-only Job 仍需经过 allocate 与 gang，不能落进只处理无普通请求且无 DRA claim 的 backfill。边界是队列配额只检查逻辑总量，不解决设备碎片；`allocationMode: All` 与 `FirstAvailable` 的配额统计未完整覆盖；Volcano 不替代驱动，也不验证训练。其他设备约束在矩阵中收束：NUMA 针对节点 CPU/内存，vGPU/vNPU 依赖 HAMi、MIG、MindCluster 或对应运行时。

**第五组：抢占与回收。** 普通 `preempt` 处理同 Queue 内高优先级任务获取资源，`reclaim` 处理跨 Queue 的借出容量归还；两者都先决定受害任务，再把目标放入 pipeline，而不是立即拥有释放后的卡。v1.16.1 的普通 preempt 会跳过含 `networkTopology` 的 Job；Alpha 的 `gangPreempt/gangReclaim` 才按 job/gang 粒度判断目标与受害者能否形成可落地的组合，且不能与旧 action 混配。OpenI-Octopus 在 2020–2021 年采用的授权抢占、停止通知和延迟抢占，只用于说明“抢占需要单独的中断契约”；它不能证明 checkpoint 正确、旧进程已停止或训练已恢复。

写正文时按四个口径复核：任何“Ready”都说明是 Kubernetes Ready 还是 Volcano 内部状态；任何 Alpha、默认关闭和能力组合限制就近标注；不把 fairshare、DRF 或 Queue 默认值写成普遍公平原则；不把分配、驱逐或拓扑选择写成训练进展与恢复保证。正文不放入状态字段和指标清单，这部分统一进入第 6 章；“为什么选 Volcano”放到第 5 章。

## 2026-12-20：Kueue 调研基线与首轮 grilling（未应用）

### 资料基线与落盘

本轮以 Kueue **v0.21.2**（2026-12-17，提交 `5e537d62592922a20ca487605f271a0020957c5f`）作为唯一核对基线。`v0.22.0-devel` 不作为正文能力依据。源码、tag 内版本化文档、外部工程资料和读取限制记录在：

- `research/kueue/README.md`
- `research/kueue/search-results.md`
- `research/kueue/sources.md`

没有修改受保护的 `flow.md`、`zh.mdx` 或 `en.mdx`。

### 已核查的机制判断

- Kueue 是 Kubernetes 上的 Workload 排队、容量准入、公平与抢占控制面。Pod 到节点的最终放置归 `kube-scheduler`，Job/Pod 生命周期归 Kubernetes 作业控制器，扩缩容归 autoscaler。Kueue 的 job integrations 在 Job 与 `Workload` 之间同步暂停、启动、驱逐和终态。
- 普通准入是两阶段：默认先按 `LocalQueue → ClusterQueue` 预留全部 PodSet 配额，PartialAdmission 显式降低并行度时除外；启用 TAS 时同时检查节点与拓扑域的完整布局；随后运行可选 `AdmissionChecks`；全部通过才得到 `Admitted`。`QuotaReserved`、`Admitted`、Pod Ready 和训练进展是不同事实。
- `ClusterQueue` 用 `nominalQuota`、`borrowingLimit`、`lendingLimit` 表达容量权益与借用；`Cohort`/`CohortTree` 允许队列共享闲置配额。v0.21.2 默认排队策略是 `BestEffortFIFO`，所以逻辑容量不足的队头不会阻断后续可容纳 Workload。
- 公平至少分成三层：队列内 priority/FIFO 顺序、Admission Fair Sharing（按同一 ClusterQueue 下 LocalQueue 的历史用量）、Preemption based Fair Sharing（按 ClusterQueue/Cohort 份额影响准入与抢占）。不能合并成一套默认“按历史 GPU 小时公平”的机制。
- All-or-nothing 由配额、TAS、可选 ProvisioningRequest 和 `waitForPodsReady` 共同近似。v0.21.2 中 `waitForPodsReady` 默认启用，默认 timeout 30 分钟，`blockAdmission=false`；它是超时驱逐和退避安全网，不阻止部分 Pod 先启动。
- 抢占先给受害 Workload 写 `Evicted`；job integration 停止 Job，并在观察到 Job 不再 active 后清除 admission/quota reservation。控制面决定、旧执行者停止和新资源分配之间因此存在真实回收窗口。
- TAS、DRA、PartialAdmission、ReclaimablePods、Workload Slices、MultiKueue、Admission Fair Sharing 等能力需要逐项标注版本、默认状态、对象依赖和组合限制。Concurrent Admission、Dynamic Quota Orchestration、Failure Recovery Policy、Configurable Preemptions 与 DRA device feasibility 仍是 Alpha、默认关闭。
- Kueue `Workload` 与 Kubernetes Workload-Aware Scheduling 的 `scheduling.k8s.io` `Workload`/`PodGroup` 是不同对象；v0.21.2 文档明确列出 gang + partial admission、WAS + TAS、elastic scale-up 和用户自建 PodGroup 的冲突或限制。

### 外部工程资料的可用边界

Kubernetes 官方 2022 年介绍文章可支撑“为什么 Kueue 把队列/容量管理和 kube-scheduler、Job 控制器分开”的设计动机；其 API 为 v1alpha2，不用于当前版本字段或行为。

Runway 的文章提供了 `reserved ClusterQueue + default borrowing + preemption` 的采用组织方式，并暴露“quota admitted but Pods pending”和“preemption initiated but resource not yet usable”两类运维边界。文章中的利用率、抢占间隔和成本数字是自报案例，缺测量协议，不进入机制保证。AI21 页面本轮被 Cloudflare 拦截页替代，未取得正文，不纳入证据。

### 对第 4 章的建议结构

- **4.1 基本概念：** 先说明 Kueue 与 Kubernetes 原生组件、运行时和训练框架的边界，再定义 Workload、LocalQueue、ClusterQueue、Cohort、ResourceFlavor、Topology、AdmissionCheck 与 WorkloadPriorityClass，并给出 `QuotaReserved → Admitted → PodsReady` 的状态链。
- **4.2 工作流程：** 先用默认 batch Job 路径走通一次调度，再用条件表说明 TAS、AdmissionChecks、抢占、`waitForPodsReady`、弹性/部分准入分别改变哪一步。
- **4.3 支持特性与边界：** 候选能力面包括 Workload 与集成、队列与容量、排序与公平、组级准入与启动、放置与拓扑、抢占与回收、设备与 DRA、弹性/部分准入、多集群与动态配额。最终采用完整能力地图还是围绕主线选取少量能力，尚未由作者决定。
- **第 5 章：** 只比较 Kubernetes 原生路径、Volcano 与 Kueue 的生命周期职责、调度单位、容量、组级条件、拓扑、抢占回收、启动边界和适用条件，不在 4.3 提前写选型建议。
- **第 6 章：** Kueue 的状态、事件、指标、日志与 KueueViz 统一放入三层可观测，不在 4.3 展开字段清单。

### 本轮 frontier：先确定讨论单位

**问题：第 4 章是否以“Kueue 批调度与准入控制面”为完整讨论单位？**

推荐答案是 **是**，覆盖 `kueue-controller-manager` 的 Workload/队列/准入/抢占控制逻辑、job integration 对 Job/Pod 的同步，以及 Kueue scheduler；同时明确把最终 Pod 放置交给 `kube-scheduler`，把容器启动、训练进展和恢复交给 kubelet、运行时与训练框架。

取舍：

- 不包含 job integration 和外部执行边界，就无法解释 Workload 如何变成 Pod，也无法划清 `Admitted` 与训练进展。
- 如果把 kube-scheduler 或训练框架都算作 Kueue 自身，就会与第 1 章的通用生命周期、Volcano 章及第 5 章对比重叠，最终把“Kueue 控制面”和“完整 Kubernetes 平台”混为一谈。
- 这个范围确定后，下一步才能决定 4.2 是只走普通路径，还是把 TAS、AdmissionChecks、抢占、`waitForPodsReady` 与弹性能力作为条件分支同时放进主流程。

### 作者决定：采用 Kueue 批调度与准入控制面作为讨论单位

作者选择推荐边界：第 4 章覆盖 `kueue-controller-manager` 中的 Workload、队列、准入和抢占控制逻辑，以及 job integration 对 Job、Pod 和 Workload 的同步。最终 Pod 放置归 `kube-scheduler`，容器启动、训练进展和恢复归 kubelet、运行时与训练框架。

这个边界统一用于 4.1 的对象、4.2 的工作流程、4.3 的能力与职责边界，以及第 5、6 章中的 Kueue 角色。

### 下一决策

第 4 章采用哪个版本口径：统一以 Kueue `v0.21.2` 作为核对基线，并只在 Alpha、默认关闭、deprecated 或组合行为跨版本变化时就近标注；还是写成版本中立的 Kueue 概览。

推荐答案是统一以 **v0.21.2** 作为唯一核对基线。它是本轮核查到的稳定版本，源码与文档可以固定到同一个 tag；`v0.22.0-devel` 不进入正文能力依据。正文不逐段重复版本号，只把会改变结论的成熟度、默认状态和组合限制放在对应机制旁。

取舍：版本中立写法更短，但 Workload Slices、Concurrent Admission、DRA、AFS 和 Kubernetes WAS 交互正在变化，脱离版本会把实验性能力写成稳定保证。固定一个版本会增加少量版本标注，却能让每个“支持”和“有限制”都能回到同一份源码。

### 作者决定：统一以 Kueue v0.21.2 为基线

作者选择统一以 Kueue `v0.21.2` 作为第 4 章的核对基线。正文不逐条重复版本号，但 Alpha、默认关闭、deprecated、依赖组合以及跨版本变化会影响结论的机制，必须就近标注。`v0.22.0-devel` 不作为正文能力依据。

### 下一决策

4.3 的覆盖方式：采用“完整能力矩阵 + 少量重点机制展开”，把 Kueue 主仓库的能力面都放入矩阵，再只展开会改变生命周期判断的机制；还是只保留与文章主流程直接相关的队列、准入、TAS、公平和抢占。

推荐答案是采用 **完整能力矩阵 + 少量重点机制展开**。Kueue 除队列和准入外，还包含部分准入、配额回收、弹性 Workload、DRA、MultiKueue 和故障恢复。只写主流程五项，会让读者误以为 Kueue 的支持面止于容量与抢占；逐个展开又会把第 4 章写成配置手册。

取舍：完整矩阵多占一张表，但可以明确边界和成熟度；它也让第 5 章能比较生命周期职责，而不必重复 Kueue 的内部机制。重点展开仍按“会改变系统设计取舍”选择，不要求把矩阵中的每个 feature 都写成一个独立小节。

### 作者决定：完整能力矩阵加重点机制展开

作者选择完整能力矩阵加重点机制展开。4.3 先用矩阵覆盖 Kueue 主仓库的能力面、生命周期阶段、机制、启用依赖和边界；矩阵之上只展开会改变系统设计判断的机制。MultiKueue、动态配额编排、故障恢复和可配置策略若只改变特定部署形态，留在矩阵、相邻边界或对应机制的一句话中，不各自扩成教程。

### 下一决策

矩阵之上的重点展开集合。当前建议按生命周期合并成五组：

1. 队列、容量与借用：LocalQueue/ClusterQueue/Cohort、nominal/borrow/lend、StrictFIFO/BestEffortFIFO；
2. 准入与组级可行性：全 PodSet 配额、AdmissionChecks、TAS、ProvisioningRequest 与 `waitForPodsReady`；
3. 排序、公平与抢占：Workload priority、Admission Fair Sharing、Preemption based Fair Sharing、受害选择、停止确认与重新入队；
4. 设备与 DRA：逻辑配额、设备请求映射、可行性检查和运行时责任；
5. 弹性与部分准入：PartialAdmission、ReclaimablePods 与 Workload Slices 对并行度、归还和恢复语义的改变。

推荐答案是接受这五组。它们分别回答容量、能否完整启动、谁先获得资源、设备算什么以及运行中能否改变规模五个不同问题。把抢占和公平合并可以减少重复，因为两者都依赖同一批排序与份额信号；把 DRA 与弹性分开，则能避免把“设备分配”和“作业扩缩容”写成同一种能力。

### 作者决定：五组重点机制

作者确认五组重点展开：队列与借用、准入与组级可行性、排序公平与抢占、设备与 DRA、弹性与部分准入。MultiKueue、动态配额编排、故障恢复与可配置策略留在矩阵和边界说明中，不单独扩写。

### 下一决策

4.2 的工作流程如何表达：先走一条无额外配置、无竞争的普通 batch Job 基线，再用条件分支表说明 TAS、AdmissionChecks、抢占、`waitForPodsReady`、弹性与部分准入分别改变哪一步；还是把所有能力合并成一条完整流水线。

推荐答案是“默认基线 + 条件分支表”。普通路径从 Job 提交、job integration 同步 Workload、LocalQueue/ClusterQueue 选 flavor 与预留配额，走到 `Admitted`、取消暂停、Pod 创建和 kube-scheduler 绑定。条件表再逐项说明每项能力改变准入、抢占、回收或运行期哪一段，以及它的前提。

取舍：合并成一条线看似完整，但 TAS、ProvisioningRequest、抢占与弹性扩缩并不总是同时发生，还会掩盖“没有某配置时流程在哪里停止”的边界。基线加分支与第 1 章的生命周期、第 3 章 Volcano 章保持同一读法，代价是需要一张条件表。

### 作者决定：普通基线加条件分支

作者确认 4.2 先说明普通 batch Job 的基线路径，再用条件表说明其他机制改变哪一步。Kueue 的工作流程不写成一条同时启用 TAS、AdmissionChecks、抢占、超时回收和弹性扩缩的全功能流水线。

### 下一决策

4.2 条件表纳入哪些分支。当前建议只放会改变主流程顺序或增加回路的五项：

1. 启用 TAS 时，把节点和拓扑域可行性并入配额预留；
2. 配置 AdmissionChecks 或 ProvisioningRequest 时，在 `QuotaReserved` 与 `Admitted` 之间等待外部条件；
3. 容量不足并由策略允许抢占时，增加选择受害 Workload、等待旧 Job 停止、清除占用和重新准入的回路；
4. 启用 `waitForPodsReady` 时，在 `Admitted` 和 Pod 创建之后增加 Ready 超时、驱逐、退避与重排；
5. 启用弹性或部分准入时，运行中的 Workload 可以增减规模或归还暂时不用的配额。

推荐只把以上五项放进 4.2。DRA 改变设备如何计入配额以及由谁分配，原生命周期没有因此多出一套通用状态，放在 4.3 更清楚；MultiKueue 改变目标集群和分发方式，也留在 4.3 与边界。Queue borrowing 已在基线的容量选择中出现，详细借用规则放 4.3，避免条件表同时承担机制解释。

### 作者决定：4.2 只放五个条件分支

作者确认 4.2 条件表只包含 TAS、AdmissionChecks/ProvisioningRequest、抢占回收回路、`waitForPodsReady`、弹性或部分准入五项。DRA 与 MultiKueue 留在 4.3，Queue borrowing 的详细规则也留在 4.3。

### 下一决策

4.1 基本概念的核心对象集合。当前建议只列主流程和五个条件分支会直接引用的对象：

- `Workload` 与 job integration；
- `LocalQueue`、`ClusterQueue`、`Cohort`；
- `ResourceFlavor`、`Topology`；
- `AdmissionCheck`；
- `WorkloadPriorityClass`。

推荐采用这八项，并按“请求进入哪个队列、谁管容量、如何借用、如何对应节点、如何检查拓扑、授权前还要等什么、优先级从哪里来”的顺序解释。`ProvisioningRequest` 是 `AdmissionCheck` 的一个具体实现，只在工作流程中举例，不单列为 Kueue 核心概念；`CohortTree` 作为 `Cohort` 的层级形式合并说明。

### 作者决定：4.1 采用八项核心对象

作者确认 4.1 只列 `Workload` 与 job integration、`LocalQueue`、`ClusterQueue`、`Cohort`、`ResourceFlavor`、`Topology`、`AdmissionCheck`、`WorkloadPriorityClass`。`ProvisioningRequest` 作为 AdmissionCheck 的具体实现出现，`CohortTree` 并入 Cohort，不单列核心对象。

### 矩阵前的覆盖补充

在锁定 4.3 能力矩阵前复查 v0.21.2 主仓库和官方文档，补出三类此前容易被漏写的交付：

- `CapacityBufferACC` 是主仓库中 Alpha、默认关闭的 AdmissionCheck。Kueue 通过它调用 Kubernetes autoscaler 的 CapacityBuffer API，等待外部容量适配，再解除 Pod 的调度门控；启用 TAS 时，布局可以延后到该检查 Ready 后。它改变“等待容量”的路径，不证明节点、Pod 或训练已可用。
- Kueue Priority Booster 与 Kueue Populator 是独立部署的实验 satellite controller。Priority Booster 在窗口后写入负 `priorityBoost`，配合 `LowerPriority` 策略让同优先级任务可以互相抢占；它表达的是一套时间片政策，不是默认公平规则。Populator 只自动创建 LocalQueue。
- KueueViz 是独立前后端 UI，读取 Kueue 对象与队列状态。它属于第 6 章的可观测入口，不进入 4.3 的核心调度能力面。

对应证据已补入 `research/kueue/README.md`、`sources.md` 和 `search-results.md`。

### 下一决策

上述三类交付在章节中的位置。推荐把 `CapacityBufferACC` 作为“准入与组级可行性”矩阵行中的 Alpha 条件路径；把 Populator、Priority Booster 单独放在主矩阵外的辅助项目表；KueueViz 留到第 6 章。

取舍：把三个都并入主能力矩阵会暗示它们和稳定调度路径处于同一默认层级；完全删去又会让“完整矩阵”漏掉 Kubernetes 弹性容量扩展和显式时间片政策。主矩阵加辅助项目表的写法保留覆盖度，也让成熟度和部署边界清楚。

### 作者决定：主矩阵与辅助项目分开

作者确认推荐方案：`CapacityBufferACC` 放入主能力矩阵的“准入与组级可行性”行，作为 Alpha、默认关闭的条件路径；Kueue Populator 与 Kueue Priority Booster 放在主矩阵外的辅助项目表；KueueViz 留到第 6 章可观测。

### 下一决策

4.3 主能力矩阵的主键和行数。候选方案是按作用面拆成十行：

1. Workload 与 Job 集成；
2. 队列、容量与借用；
3. 排序与公平；
4. 组级准入与启动；
5. 放置与拓扑；
6. 抢占、驱逐与回收；
7. 设备与 DRA；
8. 弹性与部分准入；
9. 多集群与动态配额；
10. 控制面扩展、故障恢复与可配置策略。

推荐采用这十行。前八行对应请求从形成、入队、取得容量、启动到变更规模的生命周期；MultiKueue 与动态配额分布在不同控制面；故障恢复和可配置策略横跨多个阶段，合并成一行，既不会把 Alpha 机制误写成稳定主路径，也不会漏掉能力覆盖。另一种写法是只保留前八行，把最后两行降为矩阵后的边界段落，表格更短，但难以一眼看出哪些能力不属于单集群常规调度路径。

### 作者决定：主矩阵保留十行

作者选择 A。4.3 主能力矩阵采用十个能力面作为主键，完整纳入 Workload 与 Job 集成、队列容量借用、排序公平、组级准入启动、放置拓扑、抢占回收、设备 DRA、弹性部分准入、多集群动态配额，以及控制面扩展、故障恢复与可配置策略。这些能力按同一张矩阵呈现成熟度、启用依赖、作用阶段与边界，不从“完整能力矩阵”中移出。

### 下一决策

五组重点机制的展开深度。一种写法是停留在系统设计层，每组回答这一机制解决哪个路径问题、改变了哪段状态或决策、有什么条件和边界，对象名与关键开关只在解释机制时出现；另一种写法是按使用手册展开，同时列出主要 API 对象、字段、默认值和典型配置。

推荐第一种。第 4 章要解释 Kueue 为什么这样设计、改变了生命周期中的哪一段，而不是让第五章退化成配置教程。字段和默认值只在它们会改变机制判断时出现。

### 作者决定：重点机制按系统设计层展开

作者选择第一方案。4.3 的五组重点机制都按“路径问题 → 状态或决策改变 → 条件、代价与边界”展开，不逐项写 API 字段表、默认值清单和配置教程。对象名与关键开关只在解释机制时出现。

### 下一决策

主能力矩阵的列结构。四列方案使用“能力面｜作用阶段｜Kueue 机制｜启用条件与边界”，适合作为十行覆盖率地图，成熟度、依赖和不负责的部分压进最后一列；五列方案再把“成熟度与依赖”和“职责边界”拆开，归属更清楚，但表格更宽。

推荐四列方案。矩阵只负责让读者确认每类能力的位置、启用前提和职责边界；需要展开的判断留在五组重点机制中，避免同一张表承载完整说明。

### 作者决定：主矩阵采用四列

作者选择四列方案。4.3 主能力矩阵固定为“能力面｜作用阶段｜Kueue 机制｜启用条件与边界”。矩阵为十行；成熟度、feature gate、外部依赖和不负责的部分写入最后一列，详细机制解释放在五组重点展开中。

## Kueue 第 4 章：追问收敛清单

本轮所有会改变章节范围、结构或展开方式的 frontier 已由作者确认：

- **讨论单位：** Kueue 批调度与准入控制面；最终 Pod 放置、容器启动、训练进展和恢复由外部组件负责。
- **版本基线：** 统一以 Kueue `v0.21.2` 核对；`v0.22.0-devel` 不作为能力依据。
- **4.1 基本概念：** 只列八项核心对象，`ProvisioningRequest` 作为 `AdmissionCheck` 的例子，`CohortTree` 并入 `Cohort`。
- **4.2 工作流程：** 普通 batch Job 基线加五条条件分支，不合并成一条全功能流水线。
- **4.3 覆盖方式：** 十行四列完整能力矩阵，加五组系统设计层的重点展开。
- **辅助项目位置：** `CapacityBufferACC` 进入主矩阵；Kueue Populator、Kueue Priority Booster 放入主矩阵外的辅助项目表；KueueViz 留到第 6 章可观测。
- **证据边界：** 当前只有版本化源码、官方文档和工程案例证据，没有 Kueue 集群实验，不写性能排名或实测收益。

下一步是在本文件中起草 4.1–4.3 的未应用章节文本；不修改受保护的 `flow.md`、`zh.mdx` 或 `en.mdx`。

## 修正：先补机制理解，暂不进入起草

作者说明此前没有使用过 Kueue。前面确认的是文章范围和写法，不能当作作者已经理解 Kueue 的状态模型、组件职责和机制边界。因此暂停起草，先按“具体场景 → 作者判断 → 助手核对 → 反例追问”的方式逐轮拷打，直到作者能独立解释以下关系再回到章节文本：

1. Kueue、`kube-scheduler`、Job 控制器和运行时各自拥有哪段事实；
2. `QuotaReserved`、`Admitted`、`PodsReady` 与训练进展为何不同；
3. LocalQueue、ClusterQueue、Cohort、ResourceFlavor 与 Topology 各自回答什么问题；
4. 配额计算、实际放置和抢占回收为什么会先后分离；
5. TAS、AdmissionChecks、`waitForPodsReady`、DRA、弹性准入分别在生命周期哪一段增加约束；
6. Kueue 的排序与公平政策如何影响候选顺序和抢占目标，以及它们不保证什么。

## 2026-12-24：未应用提案：第 2 章 Kubernetes 原生调度流程

以下内容仍是未应用提案，供作者审阅；未修改 `flow.md`、`zh.mdx` 或 `en.mdx`。本轮以 Kubernetes `v1.38.0` 为源码核验版本，调研材料见 `research/k8s-scheduler/`。

### 2.1 基本概念

Kubernetes 原生调度路径不是只有 `kube-scheduler`。一个 Job 从提交到结束，会经过作业控制器、调度器、kubelet 和运行时：

- **Job 控制器**：根据 `completions`、`parallelism` 和 Pod 模板创建 Pod；Pod 失败或删除后补建新 Pod；统计成功数、处理失败重试，并在 Job 删除时清理其创建的 Pod。它不选择节点。
- **Pod**：Kubernetes 的最小调度单位，携带资源请求、节点选择器、亲和性、污点容忍、拓扑分布和设备请求。
- **Node**：提供 CPU、内存、GPU、标签、污点和拓扑域等资源与约束。
- **`kube-scheduler`**：监听尚未绑定节点的 Pod，执行过滤、打分和绑定。Scheduling Framework 把过滤、打分、预留、许可和绑定拆成可配置扩展点。
- **kubelet 与运行时**：kubelet 接收已绑定 Pod，调用容器运行时和设备/网络运行时启动容器，并上报 Pod 状态与条件。
- **调度队列**：`kube-scheduler` 内部维护 `activeQ`、`backoffQ` 和 `unschedulableEntities`。默认排序插件 `PrioritySort` 先按 Pod 优先级、再按创建时间排序。
- **优先级与抢占**：`PriorityClass` 决定 Pod 优先级；`preemptionPolicy: Never` 的 Pod 可以排在前面，但不会主动抢占其他 Pod。
- **可选的组级对象**：v1.38 的 `Workload`、`PodGroup` 和 `CompositePodGroup` 属于默认关闭的 Workload-Aware Scheduling。它们与 Kueue 的 `Workload` 不是同一个 API 对象。

### 2.2 工作流程

先用默认路径走通一个普通 Job：

```text
提交 Job
→ Job 控制器创建 Pod
→ Pod 进入调度队列
→ schedulingCycle：PreFilter / Filter / Score
→ 无可行节点时 PostFilter / 抢占
→ Assume / Reserve / Permit
→ bindingCycle：PreBind / Bind / PostBind
→ kubelet 启动容器
→ Pod Ready
→ Job 完成或失败
→ Pod 删除与资源释放
```

按生命周期映射职责：

1. **提交与展开。** 用户提交 Job；Job 控制器根据 `completions`、`parallelism` 和 Pod 模板创建 Pod。Job 控制器不选择节点。
2. **入队。** 尚未绑定节点的 Pod 进入 `kube-scheduler` 内部队列。默认排序是优先级高者先出队，同优先级按创建时间先后。
3. **放置。** `PreFilter` 预处理 Pod 和集群条件；`Filter` 排除不满足资源、亲和性、污点容忍、拓扑分布或设备约束的节点；`Score` 对可行节点打分并选出最高分节点。
4. **抢占。** 没有可行节点时，`PostFilter` 中的默认抢占逻辑尝试选择节点和受害 Pod。抢占只写入 `nominatedNodeName` 并删除受害 Pod；受害者经过优雅终止期后资源才真正释放，调度器在后续周期重新尝试。
5. **绑定。** 选中节点后，调度器先在内存中 `Assume` 和 `Reserve`，再经过 `Permit`；绑定周期执行 `PreBind`、`Bind` 和 `PostBind`。绑定只证明 Pod 已分配给节点，不证明容器已启动。
6. **启动与运行。** kubelet 调用容器运行时和设备/网络运行时启动容器，上报 `PodScheduled`、`PodReadyToStartContainers`、`ContainersReady` 和 `Ready` 等条件。Pod Ready 不等于分布式训练已完成 rendezvous，也不等于训练步数在增长。
7. **终态与释放。** Pod 进入 `Succeeded` 或 `Failed`；Job 控制器统计完成数、按 `backoffLimit` 重试或标记 Job 终态。Job 删除时清理其创建的 Pod；Pod 删除后仍需等待 kubelet 和运行时确认进程与设备释放。

启用 v1.38 Workload-Aware Scheduling 后，流程增加一条条件路径：

```text
Job 控制器编译 Workload / PodGroup
→ PodGroup 进入调度队列
→ 对集群状态做一次快照
→ 为整组 Pod 寻找可行放置
→ PlacementFeasible 检查 minCount / minGroupCount
→ 成功：满足条件的 Pod 进入绑定周期
→ 失败：PodGroupPostFilter / workload-aware preemption
→ 受害者释放后，下一周期重新评估
```

这条路径仍以 `GenericWorkload`、`TopologyAwareWorkloadScheduling`、`CompositePodGroup`、`WorkloadWithJob` 等 feature gate 和 `scheduling.k8s.io/v1beta1` API group 为前提；`WorkloadWithDeployment` 仍是 Alpha。`CompositePodGroup` 进一步支持层级组，但最大深度为 5、每层列表最多 8 项，且采用贪心单遍算法，不保证找到所有可行放置或全局最优。

### 2.3 能处理什么，以及相对训练集群缺什么

默认 Kubernetes 原生路径能处理：

- 逐 Pod 的资源请求、节点过滤和打分；
- 节点亲和性、Pod 亲和/反亲和、污点容忍、拓扑分布约束；
- `PriorityClass`、Pod 级抢占、PDB 的尽力保护；
- `ResourceQuota` 的 namespace 级总量限制；
- DRA 设备请求、分配和运行时注入；
- Job 的完成数、并行度、失败重试、暂停和清理。

默认路径缺少：

- Job 级 gang 调度：默认不要求整组 Pod 同时可放置；
- 团队容量权益、借用、回收和公平排序；
- 训练 ready、rendezvous、checkpoint、恢复和有效训练进展语义；
- 跨节点组级抢占：默认 Pod 抢占只针对单个节点，不做跨节点抢占；
- 对“配额足够但节点/拓扑拼不出完整资源包”的统一准入判断。

v1.38 WAS 在显式启用后补上了部分组级与拓扑能力：PodGroup 调度周期、`minCount` / `minGroupCount`、拓扑感知放置、跨节点 workload-aware preemption 和更清楚的 `PodGroupInitiallyScheduled` 失败原因。它仍不提供团队配额、借用回收、公平治理或训练进展证明，也不能替代 Kueue 或 Volcano 的队列与容量控制面。

### 证据与边界

- 默认路径、队列、抢占、Job 生命周期和 WAS 条件路径的源码与官方文档定位见 `research/k8s-scheduler/README.md` 和 `sources.md`。
- v1.38 WAS 是 opt-in Beta：相关 feature gate 默认关闭，`scheduling.k8s.io/v1beta1` API group 也默认关闭；不能写成默认 Kubernetes 能力。
- 本轮没有运行集群、调度模拟或性能测试，不写未执行的收益数字或产品排名。

---

## [提案｜未应用] 基于 `zh.mdx` 的修订提案：四步方法论 + Review 问题修复

> **状态**：未应用提案（遵守仓库 Agent authoring boundary，未修改 `zh.mdx` / `flow.md`）。本提案以当前 `zh.mdx` 为基础、忽略旧 `flow.md`，按“先拆业务负载 → 分层映射约束（语义 / 决策 A 准入配额 / 决策 B 放置绑定 / 执行）→ 对照 K8s v1.38.0 基线找缺口 → 对称映射 Kueue v0.21.2 与 Volcano v1.16.1 及代价边界”重构，并修复本次独立 review 的全部严格禁止项与校验阻塞。
>
> **预检结果**（针对下方完整草稿独立跑脚本校验）：
>
> - `articleSchema`: **PASS**（`type: argument`）
> - `TLDR`: **PASS**（`98 / 120` 语义单位）
> - `validateCitations`: **PASS**（声明 21 条 / 正文引用 32 处 / 未使用 0 条）
> - 字符长度：`17699 / 18000`（余量 301 字符；若后续增补内容建议同步压缩 `references`）
> - 正文一级标题 `#`: 无
>
> **需人工同步处理的事项**：
>
> 1. 移出 `content/blog/gpu-cluster-scheduler/research/` 目录（`scripts/validate-content.ts` 仅允许 `discussion.md`、`flow.md`、`data/` 与 `*.mdx`）。
> 2. 下列 3 条复合结论在 `references` 中受长度预算限制仅挂了主入口 URL，应用时可按需补充伴随锚点（均来自同目录 `research/*/sources.md`）：
>    - `volcano-scheduler-cycle` 伴随 `pkg/scheduler/scheduler.go#L138-L164`（`runOnce` 周期）与 `v1.16.0/Scheduler/Overview.md`（不校验 action 顺序）；
>    - `volcano-allocate-statement` 伴随 `pkg/scheduler/api/job_info.go#L1024-L1032`、`#L1352-L1358`（`JobReady` / `ReadyTaskNum`）；
>    - `volcano-preempt-reclaim` 伴随 `blog/Volcano-1.15.0-release.md`（Alpha `gangPreempt`/`gangReclaim`）；
>    - `kueue-core-concepts` 伴随 `workload.md`、`local_queue.md`、`cohort.md`、`resource_flavor.md`。
> 3. 本提案尚未经独立 reviewer 复审，且仍未运行集群实验与实时外网 URL 抓取。

````mdx
---
title: "K8s GPU 调度分析方法论：先拆业务负载，再分层映射约束"
description: "评估 K8s GPU 调度方案时，不应先对比组件与插件列表。本文提出一套“业务负载约束 → 分层职责切分 → 原生基线缺口 → 路线映射与代价边界”的四步分析方法，并以 K8s v1.38.0、Volcano v1.16.1 与 Kueue v0.21.2 为核验基线。"
type: argument
slug: gpu-cluster-scheduler
lang: zh
status: draft
date: "2026-12-07"
tags: [GPU, Kubernetes, Scheduling, Volcano, Kueue]
references:
  - id: k8s-scheduling-queue
    title: "scheduling_queue.go"
    url: https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/scheduler/backend/queue/scheduling_queue.go#L60-L84
    authors: K8s
    version: v1.38.0
  - id: k8s-scheduling-algorithm
    title: "algorithm.go"
    url: https://github.com/kubernetes/kubernetes/blob/v1.38.0/pkg/scheduler/algorithm.go#L158-L220
    authors: K8s
    version: v1.38.0
  - id: k8s-pod-preemption
    title: "Pod Priority and Preemption"
    url: https://kubernetes.io/docs/concepts/scheduling-eviction/pod-priority-preemption/
    authors: K8s
    version: v1.38.0
  - id: k8s-was-blog
    title: "K8s v1.38 Workload-Aware Scheduling"
    url: https://kubernetes.io/blog/2026/12/17/kubernetes-v1-38-workload-aware-scheduling/
    authors: K8s
    version: v1.38.0
  - id: k8s-dra
    title: "Dynamic Resource Allocation"
    url: https://kubernetes.io/docs/concepts/resource-management/dynamic-resource-allocation/
    authors: K8s
    version: v1.38.0
  - id: volcano-scheduler-cycle
    title: "scheduler util.go"
    url: https://github.com/volcano-sh/volcano/blob/v1.16.1/pkg/scheduler/util.go#L38-L52
    authors: Volcano
    version: v1.16.1
  - id: volcano-actions-doc
    title: "Scheduler Actions"
    url: https://github.com/volcano-sh/website/blob/c49bb393adf3ff87e05872527940c1791a5edd38/versioned_docs/version-v1.16.0/Scheduler/Actions.md
    authors: Volcano
    version: v1.16.0
  - id: volcano-job-podgroup
    title: "job_controller_actions.go"
    url: https://github.com/volcano-sh/volcano/blob/v1.16.1/pkg/controllers/job/job_controller_actions.go#L825-L930
    authors: Volcano
    version: v1.16.1
  - id: volcano-allocate-statement
    title: "allocate.go"
    url: https://github.com/volcano-sh/volcano/blob/v1.16.1/pkg/scheduler/actions/allocate/allocate.go#L138-L230
    authors: Volcano
    version: v1.16.1
  - id: volcano-backfill
    title: "backfill.go"
    url: https://github.com/volcano-sh/volcano/blob/v1.16.1/pkg/scheduler/actions/backfill/backfill.go#L120-L166
    authors: Volcano
    version: v1.16.1
  - id: volcano-queue-mgmt
    title: "QueueResourceManagement"
    url: https://github.com/volcano-sh/website/blob/c49bb393adf3ff87e05872527940c1791a5edd38/versioned_docs/version-v1.16.0/KeyFeatures/QueueResourceManagement.md
    authors: Volcano
    version: v1.16.0
  - id: volcano-fairshare
    title: "fairshare plugin guide"
    url: https://github.com/volcano-sh/volcano/blob/v1.16.1/docs/user-guide/how_to_use_fairshare_plugin.md
    authors: Volcano
    version: v1.16.1
  - id: volcano-network-topology
    title: "NetworkTopologyAware"
    url: https://github.com/volcano-sh/website/blob/c49bb393adf3ff87e05872527940c1791a5edd38/versioned_docs/version-v1.16.0/KeyFeatures/NetworkTopologyAware.md
    authors: Volcano
    version: v1.16.0
  - id: volcano-preempt-reclaim
    title: "preempt.go"
    url: https://github.com/volcano-sh/volcano/blob/v1.16.1/pkg/scheduler/actions/preempt/preempt.go#L128-L138
    authors: Volcano
    version: v1.16.1
  - id: volcano-dra-quota
    title: "capacity-dra-support.md"
    url: https://github.com/volcano-sh/volcano/blob/v1.16.1/docs/design/capacity-dra-support.md
    authors: Volcano
    version: v1.16.1
  - id: kueue-core-concepts
    title: "ClusterQueue"
    url: https://github.com/kubernetes-sigs/kueue/blob/v0.21.2/site/content/en/docs/concepts/cluster_queue.md
    authors: K8s SIG Scheduling
    version: v0.21.2
  - id: kueue-admission
    title: "Admission"
    url: https://github.com/kubernetes-sigs/kueue/blob/v0.21.2/site/content/en/docs/concepts/admission.md
    authors: K8s SIG Scheduling
    version: v0.21.2
  - id: kueue-tas-aon
    title: "Topology Aware Scheduling"
    url: https://github.com/kubernetes-sigs/kueue/blob/v0.21.2/site/content/en/docs/concepts/topology_aware_scheduling.md
    authors: K8s SIG Scheduling
    version: v0.21.2
  - id: kueue-fair-sharing
    title: "Fair Sharing"
    url: https://github.com/kubernetes-sigs/kueue/blob/v0.21.2/site/content/en/docs/concepts/fair_sharing.md
    authors: K8s SIG Scheduling
    version: v0.21.2
  - id: kueue-wait-for-pods-ready
    title: "waitForPodsReady"
    url: https://github.com/kubernetes-sigs/kueue/blob/v0.21.2/site/content/en/docs/tasks/manage/setup_wait_for_pods_ready.md
    authors: K8s SIG Scheduling
    version: v0.21.2
  - id: kueue-was-interaction
    title: "Kueue & WAS"
    url: https://github.com/kubernetes-sigs/kueue/blob/v0.21.2/site/content/en/docs/concepts/workload_aware_scheduling.md
    authors: K8s SIG Scheduling
    version: v0.21.2
---

import { TLDR } from "@/components/blog/tldr";

<TLDR>

- 评估 GPU 调度应先拆业务负载硬约束，再按“语义 → 准入配额 → 放置绑定 → 执行”分层定位缺口。
- 基于 K8s v1.38.0 默认路径，**Kueue**（v0.21.2）补齐准入配额；**Volcano**（v1.16.1）同时接管放置与绑定。
- 两者均有边界：Kueue 可能出现逻辑配额与物理容量失配，Volcano 需处理插件互斥与非默认抢占。

</TLDR>

Kubernetes 原生调度器（`kube-scheduler`）的默认假设是每个 Pod 相互独立、找到可行节点即可启动。在多卡协同训练、异构拓扑放置和多租户共享配额同时出现时，这套假设会暴露出明显的职责缺口。

但评估 GPU 调度方案时，常见误区是一上来就对比 Volcano 和 Kueue 的插件数量。**更可复用的分析方法是四步法**：先从业务负载提取硬约束，再按分层职责切分问题（把控制面再拆为“准入与配额”和“放置与绑定”），对照原生基线找出缺口，最后才把缺口映射到具体路线及其代价边界。

本文面向需要评审或选型 Kubernetes GPU 调度控制面的平台工程师。本文基于公开源码与文档核验，**未运行集群实验或性能基准**；固定版本基线为 Kubernetes `v1.38.0`、Volcano `v1.16.1`（文档快照 `v1.16.0`）与 Kueue `v0.21.2`。

## 一、先分析业务负载：把场景变成可核对的约束清单

不同 AI 负载的业务目标差异很大。要让调度方案可比较，不能只写“训练”“推理”或“大规模”，而要对每类负载先回答四个硬问题：**是否要求整组同时启动（Gang 协同）**、**拓扑敏感度到哪一级**、**中断与恢复成本**、**是否涉及跨团队配额与借用**。

| 负载类型     | 核心业务目标             | 协同粒度（Gang）                    | 拓扑敏感度                         | 中断与恢复                                                         | 多租户诉求               |
| :----------- | :----------------------- | :---------------------------------- | :--------------------------------- | :----------------------------------------------------------------- | :----------------------- |
| **训练**     | 完成时间、有效吞吐       | 多卡/多节点，通常要求整组同时可放置 | 高：同机互联或同机柜/交换机域      | 可 checkpoint（检查点）与被抢占                                    | 高：需配额、借用与回收   |
| **在线推理** | 延迟、可用性、发布稳定性 | 单 Pod 或副本集独立扩缩             | 低至中：多关注单机资源与可用区分散 | 低容忍：依赖 Readiness 与 PDB（PodDisruptionBudget，Pod 中断预算） | 中：常需预留保底容量     |
| **离线推理** | 吞吐、成本               | 多为独立批量任务                    | 低至中：对跨机通信不敏感           | 高容忍：可排队、可重试、适合低优先级抢占                           | 高：适合消费闲置借用配额 |
| **开发测试** | 交互性、启动速度、隔离   | 单卡或切分共享                      | 低：优先隔离与快速启动             | 中：可设配额与短时限制                                             | 中：需防单个团队长期占用 |

> **说明**：上表是对常见约束组合的定性抽象，不代表特定生产集群的负载比例。实际选型前，需补齐本集群的节点数、卡型、作业尺寸分布、运行时间分布、拓扑层级与租户配额政策。

仅从这张约束表就能看出，不同负载对调度器的要求甚至相互冲突：保留整机和同交换机域给多卡训练会容忍短期碎片空闲，而追求离线推理吞吐或开发交互速度则倾向尽早填满零碎空闲资源。

## 二、再分层拆解：把控制面拆成“准入配额”与“放置绑定”

拿到负载约束后，下一步不是立刻看开源项目名，而是把每条约束归到对应职责层。传统“语义 / 决策 / 执行”三层划分里，控制面（决策层）同时混合了两件性质完全不同的事——**决定能不能跑（准入与配额）**和**决定放哪台机（放置与绑定）**。把控制面再切一刀，正好能解释社区为什么会演化出 Kueue 与 Volcano 两条路线：

| 层级                       | 回答什么问题                     | 典型对象与机制                                                                                                                                                                                                                                                                                                                                    | 明确不能替代的事                                   |
| :------------------------- | :------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------- |
| **语义层（业务平台）**     | 业务想要什么？                   | SLO（Service Level Objective，服务等级目标）、优先级、团队归属；翻译为 `Job`、`Deployment`、`PodGroup` 等对象                                                                                                                                                                                                                                     | 不能判断物理节点能否拼出可用拓扑块                 |
| **决策层 A（准入与配额）** | 能不能跑、谁先跑、借了怎么还？   | 层级队列、配额预留、借用/回收、公平排序、放行或暂停作业                                                                                                                                                                                                                                                                                           | 逻辑配额通过，不等于物理节点此刻存在可行放置       |
| **决策层 B（放置与绑定）** | 放哪台机、哪些卡、怎么成组回滚？ | 节点过滤与打分、拓扑域约束、整组试分配、跨节点抢占、写入 Binding                                                                                                                                                                                                                                                                                  | 控制面完成 Binding，不等于容器已启动或训练产生进展 |
| **执行层（数据面）**       | 设备是否真可用、进程是否在跑？   | `kubelet`、Device Plugin / DRA（Dynamic Resource Allocation，动态资源分配）、MIG（Multi-Instance GPU，多实例 GPU）/ MPS（Multi-Process Service，多进程服务）共享、RDMA（Remote Direct Memory Access，远程直接内存访问）/ NCCL（NVIDIA Collective Communications Library，集合通信库）通信、DCGM（Data Center GPU Manager，数据中心 GPU 管理）遥测 | 不承担跨团队配额仲裁与作业级优先级排序             |

这张分层表的关键推论是：**任何单一组件宣称“解决 GPU 调度”，都必须核对它覆盖的是哪几层，以及它依赖相邻层提供什么输入或确认**。

## 三、对照原生基线找缺口（Kubernetes v1.38.0）

以 `kube-scheduler` 默认路径为例，它把待调度实体放入内部队列（`activeQ`、`backoffQ`、`unschedulableEntities`），再按 **Scheduling Cycle**（串行选节点）→ **Binding Cycle**（异步绑定）逐个处理 Pod <Cite id="k8s-scheduling-queue" /> <Cite id="k8s-scheduling-algorithm" />：

```mermaid
flowchart LR
    Q["调度队列<br/>activeQ / backoffQ / unschedulableEntities"] --> PF["PreFilter & Filter"]
    PF -->|无可行节点| PostF["PostFilter / 默认抢占"] --> Q
    PF -->|有可行节点| Score["PreScore & Score / NormalizeScore"]
    Score --> Res["Reserve / Permit"]
    Res -->|approve| Bind["PreBind → Bind → PostBind"]
    Res -->|deny| Q
```

把原生路径放进第二节的四层表里核对，必须区分**默认行为**与**需显式启用的条件能力**：

| 维度（所属层）                      | K8s `v1.38.0` 默认路径                                                                                                   | 可选扩展 / 启用前提                                                                                                                                                                                                       | GPU 集群仍缺什么                                                                             |
| :---------------------------------- | :----------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------- |
| **队列与配额（决策层 A）**          | 仅内部退避/不可调度队列，默认 `PrioritySort`；`ResourceQuota` 仅做 namespace 总量限制 <Cite id="k8s-scheduling-queue" /> | 无内置团队借用队列                                                                                                                                                                                                        | 层级队列、借用与回收、跨团队公平排序                                                         |
| **组级调度（决策层 B）**            | 默认逐个 Pod 调度，不要求整组同时可放置                                                                                  | WAS（Workload-Aware Scheduling，工作负载感知调度）引入 `GenericWorkload`、`PodGroup` 与 `CompositePodGroup`；**v1.38 为 Beta 且默认关闭**（需开启 feature gate 与 `scheduling.k8s.io/v1beta1`）<Cite id="k8s-was-blog" /> | 默认路径下缺乏原子整组调度                                                                   |
| **拓扑与设备（决策层 B + 执行层）** | 支持节点亲和、污点容忍、拓扑分布约束，以及节点级资源请求                                                                 | DRA 支持通过 `ResourceClaim` 与 `DeviceClass` 分配异构设备（v1.38 DRA preemption 仍为 Alpha）<Cite id="k8s-dra" />；TopologyAwareWorkloadScheduling 默认关闭                                                              | GPU 型号、NVLink/NUMA（Non-Uniform Memory Access，非统一内存访问）/Rack 拓扑与配额的联合判断 |
| **抢占与回收（决策层 A/B）**        | `PostFilter` 默认执行单节点 Pod 级抢占，写 `nominatedNodeName` 并等待优雅终止期 <Cite id="k8s-pod-preemption" />         | 启用 WAS 后支持跨节点 workload-aware preemption（贪心单遍，不保证全局最优）<Cite id="k8s-was-blog" />                                                                                                                     | 默认不支持跨节点组级抢占，且抢占决定不等于进程已退出、设备已释放                             |

> **关键发现**：在 Kubernetes `v1.38.0` 下，即使开启仍默认关闭的 WAS Beta，它补齐的也主要是**决策层 B**的组级放置与跨节点抢占，**仍不提供决策层 A 的团队配额、借用回收与公平治理**。这解释了为什么生产集群仍然需要在原生调度之外引入 Volcano 或 Kueue。

## 四、路线一：Volcano（v1.16.1，接管决策层 A + B）

当业务约束要求把“队列配额、整组原子试分配、拓扑放置和抢占回收”绑定在同一调度周期内协同决策时，社区典型路线是 **Volcano**——通过 `schedulerName: volcano` 与原生 `kube-scheduler` 并存分流。

### 1. 整体架构与组件职责

Volcano 控制面主要包括三个核心组件（另含命令行工具 `vcctl`）：

```mermaid
flowchart TB
    User["用户 / 作业提交"] -->|VolcanoJob / 原生 Job| API["API Server<br/>(Job / PodGroup / Queue / Pod)"]

    subgraph Volcano 控制面
        VC["volcano-controller-manager<br/>(Job / PodGroup / Queue Controller)"]
        VA["volcano-admission<br/>(Webhook 校验 / 默认值注入)"]
        VS["volcano-scheduler<br/>(Session / Action / Plugin)"]
    end

    User -.->|Webhook 拦截| VA
    VA --> API
    API -->|watch| VC
    VC -->|建 PodGroup；非 Pending 后建 Pod| API
    API -->|watch| VS
    VS -->|写入 Binding| API
    API -->|watch| KL["kubelet / 容器运行时"]
```

- **`volcano-admission`**：通过 Webhook 拦截作业与队列请求，补齐默认配置并做基础校验。
- **`volcano-controller-manager`**：包含 Job、PodGroup、Queue 子控制器，负责维护 `Queue` 状态并管理 `VolcanoJob` 生命周期；在 `VolcanoJob` 路径下，控制器先创建 `PodGroup`，**仅在 `PodGroup` 不再处于 `Pending` 后才同步/创建 Pod**，并在任务失败时按 `policies` 触发 `RestartJob`（整组重启）或 `AbortJob`（整组终止）<Cite id="volcano-job-podgroup" />。
- **`volcano-scheduler`**：每个周期基于快照执行配额判断、组级试分配、拓扑放置并写回 Binding。

### 2. 调度周期与核心概念

每个周期（`runOnce`）打开一份一致性 **`Session`** 快照，然后**按配置顺序**执行一组 **`Action`**——调度器本身不校验 action 顺序是否合理 <Cite id="volcano-scheduler-cycle" />：

```mermaid
flowchart LR
    Cache["Cache 快照<br/>(Session)"] --> Enq["1. enqueue<br/>入队过滤（默认）"]
    Enq --> Alloc["2. allocate<br/>主分配循环（默认）"]
    Alloc --> BF["3. backfill<br/>无请求任务回填（默认）"]
    Alloc -.可选配置.-> PR["preempt / reclaim<br/>抢占与回收（非默认）"]
    BF --> Bind["Binding<br/>写入 API Server"]
```

- **`Session`（会话快照）**：周期开始时拉取 Node、Pod、PodGroup、Queue 的内存快照，周期内所有试分配与回滚都作用于该快照，避免反复请求 API Server。
- **`Action`（执行阶段）**：v1.16.1 **默认配置仅为 `enqueue, allocate, backfill`**，并不默认启用 `preempt` 与 `reclaim` <Cite id="volcano-scheduler-cycle" />：
  - `enqueue`：检查 `minResources` 门槛，推进合格的 `PodGroup`；注意官方说明 `enqueue` 与 `preempt`/`reclaim` 存在冲突，组合启用需谨慎验证 <Cite id="volcano-actions-doc" />。
  - `allocate`：主分配循环，为待调度作业选节点。
  - `preempt / reclaim`（非默认）：`preempt` 处理同队列内低优先级资源让渡；`reclaim` 处理跨队列回收超出 `deserved` 权益的借用资源，涉及驱逐运行中任务（v1.15 引入 Alpha `gangPreempt`/`gangReclaim`；v1.16.1 普通 `preempt` 会跳过含 `networkTopology` 的 Job）<Cite id="volcano-preempt-reclaim" />。
  - `backfill`：仅挑选**既无普通资源 requests 也无 DRA claims** 的 task（不是泛指“轻量级任务”），并跳过带 `schedulingGate` 的 task <Cite id="volcano-backfill" />。
- **`Plugin`（策略插件）**：挂载在 `Action` 的扩展点上，决定队列/作业/任务排序、过滤、打分与组级约束校验。

### 3. 核心 Plugin 分类与依赖边界

下表按职责整理常用插件，并标注关键互斥、默认值或外部依赖（基于 Volcano `v1.16.1`）<Cite id="volcano-scheduler-cycle" /> <Cite id="volcano-queue-mgmt" />：

| 类别             | 插件                     | 解决什么问题                                                                                                               | 默认 / 互斥与依赖边界                                                                                                   |
| :--------------- | :----------------------- | :------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------- |
| **配额与借用**   | `proportion`             | 按权重分配队列份额，支持闲时借用与回收                                                                                     | 默认启用；**与 `capacity` 互斥** <Cite id="volcano-queue-mgmt" />                                                       |
| **配额与借用**   | `capacity`               | 为队列设置硬性的 `guarantee`/`deserved`/`capability`，支撑层级队列                                                         | 非默认；**与 `proportion` 互斥**；DRA 配额未覆盖 `allocationMode: All`/`FirstAvailable` <Cite id="volcano-dra-quota" /> |
| **配额与借用**   | `overcommit`             | 控制入队时的队列过承诺比例                                                                                                 | 默认启用；仅影响准入排队，不增加物理容量                                                                                |
| **公平与优先级** | `priority`               | 按作业/任务优先级排序并支撑抢占判定                                                                                        | 默认启用                                                                                                                |
| **公平与优先级** | `drf`                    | 主导资源公平（Dominant Resource Fairness），在 CPU/内存/GPU 多维间衡量占用                                                 | 默认启用                                                                                                                |
| **公平与优先级** | `fairshare`              | 按同 Queue 内各 namespace 衰减后的历史资源秒（默认半衰期 4 小时）排序 pending Job <Cite id="volcano-fairshare" />          | 非默认，需显式启用；仅影响 pending 排序或可选 `enqueue` 门控，不抢占运行中 Job                                          |
| **完整性保障**   | `gang`                   | 满足 `minMember` 才整体提交调度结果，降低单周期部分占位风险                                                                | 默认启用；运行期整组抢占保护依赖额外 `gangPreempt`/`gangReclaim`（Alpha）<Cite id="volcano-preempt-reclaim" />          |
| **筛选与共享**   | `predicates`             | 节点资格过滤（资源、污点、亲和等）                                                                                         | 默认启用                                                                                                                |
| **筛选与共享**   | `deviceshare`            | 支持软件 vGPU 与动态 MIG 等共享模式                                                                                        | 非默认；依赖外部 device plugin、节点模式与驱动                                                                          |
| **筛选与共享**   | `dra`                    | 对接 K8s DRA 按 `ResourceClaim` 过滤与分配异构设备                                                                         | 非默认；依赖 K8s DRA API、CDI 运行时与对应驱动 <Cite id="volcano-dra-quota" />                                          |
| **排布与拓扑**   | `nodeorder`              | 节点综合打分                                                                                                               | 默认启用                                                                                                                |
| **排布与拓扑**   | `binpack`                | 尽量集中放置以减少碎片、留出整机                                                                                           | 非默认，需显式配置                                                                                                      |
| **排布与拓扑**   | `network-topology-aware` | 按分层网络性能域 CRD **`HyperNode`**（可表达 NVLink/交换机/机柜等多级层级）聚拢作业 <Cite id="volcano-network-topology" /> | 非默认；自动发现支持 UFM 与节点标签，**文档明确当前不支持 RoCE 自动发现**                                               |

### 4. `allocate` 内部机制：`Statement` 单周期事务

在 `allocate` 阶段，Volcano 用 **`Statement`** 在当前 `Session` 快照内执行 `try - commit - rollback` <Cite id="volcano-allocate-statement" />：

```mermaid
flowchart TB
    PickQ["选 Queue（QueueOrder）<br/>proportion 或 capacity（互斥）"] --> PickJ["选 Job（JobOrder）<br/>priority / drf / fairshare"]
    PickJ --> PickT["选 Task（TaskOrder）<br/>priority"]
    PickT --> OpenStmt["为该 Job 开启 Statement（临时账本）"]
    OpenStmt --> Filter["节点过滤（Predicate）<br/>predicates / deviceshare / dra"]
    Filter --> Score["节点打分（NodeOrder）<br/>nodeorder / binpack / topology"]
    Score --> StmtAlloc["stmt.Allocate() 记入临时账本"]
    StmtAlloc -->|Job 内还有未分配 Task| Filter
    StmtAlloc -->|Task 尝试完毕| Check{"JobReady 校验<br/>gang / 配额 / HyperNode 拓扑"}
    Check -->|满足| Commit["stmt.Commit() 确认分配"]
    Check -->|不满足| Discard["stmt.Discard() 整组回滚"]
```

执行顺序为：

1. **逐层选优**：按插件顺序依次选出 `Queue`、`Job` 和 `Task`。
2. **临时试分配**：通过 `stmt.Allocate()` 把候选分配记入临时账本，不直接修改 `Session` 快照。
3. **整组校验与提交**：所有候选 Task 尝试完后统一检查 `JobReady`（含 `gang`、配额与 `HyperNode` 约束）；满足则 `stmt.Commit()` 落账并进入 Binding，不满足则 `stmt.Discard()` 回滚快照。

> **边界提醒**：`Statement` 回滚防止的是**单调度周期快照内的部分分配落账**，而不是承诺绝不会发生运行时失败。`ReadyTaskNum` 统计的是 `Allocated`、`Binding`、`Bound`、`Running`、`Succeeded` 等控制面内部状态 <Cite id="volcano-allocate-statement" />；提交 Binding 后若遇节点故障、镜像拉取失败或 NCCL 通信异常，仍需由控制器策略与执行层遥测处理。

## 五、路线二：Kueue（v0.21.2，接管决策层 A）

如果你的核心缺口主要在**决策层 A（多租户配额、排队、借用与公平）**，且希望继续保留原生 `kube-scheduler` 负责节点绑定与作业控制器生命周期，社区主流路线是 **Kueue**。

Kueue 不替换 `kube-scheduler`，而是在 **Pod 创建前**通过控制作业的 `suspend` 字段做准入与配额预留 <Cite id="kueue-core-concepts" />：

```mermaid
flowchart LR
    A["提交 Job<br/>(suspend=true)"] --> B["LocalQueue → ClusterQueue<br/>Cohort 借用 / 配额检查"]
    B --> C["可选 TAS 拓扑检查<br/>& AdmissionChecks"]
    C -->|全部 Ready：Admitted| D["取消 suspend<br/>Job Controller 创建 Pod"]
    D --> E["kube-scheduler<br/>选节点 / Binding"]
    E --> F["完成或驱逐确认<br/>释放 Quota"]
```

围绕核心对象，Kueue 把准入控制拆成四个关键环节：

- **队列与借用模型**：`Workload` 是准入单位；`LocalQueue` 是 namespace 入口；`ClusterQueue` 定义 `nominalQuota`（自有额度）、`borrowingLimit`/`lendingLimit`（借入/借出上限）和排队策略（默认 `BestEffortFIFO`，可选 `StrictFIFO`）；`Cohort` 组织跨队列借用；`ResourceFlavor` 把逻辑资源映射到节点标签与污点 <Cite id="kueue-core-concepts" />。
- **两阶段准入**：第一阶段检查配额（以及开启时的拓扑布局）；第二阶段等待所有 `AdmissionCheck` 就绪后才写入 `Admitted` 并放行创建 Pod <Cite id="kueue-admission" />。
- **公平与拓扑准入**：提供 Admission Fair Sharing（同 `ClusterQueue` 下按历史用量排序 `LocalQueue`）和基于 `ClusterQueue`/`Cohort` 份额的 Preemption Fair Sharing <Cite id="kueue-fair-sharing" />；TAS（Topology Aware Scheduling，拓扑感知调度）在准入阶段预检节点/拓扑域可行性，但最终绑定仍交由 `kube-scheduler` <Cite id="kueue-tas-aon" />。
- **启动超时兜底与已知限制**：
  - 部署并非“零成本”：需安装 CRD、Webhook 与控制器，并为目标作业类型启用集成与 `suspend`。
  - **逻辑配额与物理容量可能失配**：配额通过不保证物理节点当下可放得下全部 Pod（TAS 可缓解但不能替代执行层确认）<Cite id="kueue-core-concepts" /> <Cite id="kueue-tas-aon" />。
  - `waitForPodsReady` 默认启用（timeout 30m、`blockAdmission=false`），超时会取消准入并重排，但**不阻止部分 Pod 先行启动** <Cite id="kueue-wait-for-pods-ready" />。
  - 与 K8s 原生 WAS 存在同名对象（Kueue `Workload` 与 `scheduling.k8s.io` `Workload` 不同）及组合限制（Kueue 不读取 WAS `spec.scheduling`）<Cite id="kueue-was-interaction" />。

## 六、回到方法论：按层对照与选型判据

把两条路线放回第二节的四层框架里对称比较：

| 对比维度（所属层）          | 原生 `kube-scheduler`（v1.38.0）                          | Kueue（v0.21.2）                               | Volcano（v1.16.1）                                        |
| :-------------------------- | :-------------------------------------------------------- | :--------------------------------------------- | :-------------------------------------------------------- |
| **接管层级**                | 仅决策层 B（单 Pod 绑定）                                 | 决策层 A（Pod 创建前准入）                     | 决策层 A + B（整周期接管）                                |
| **多租户队列与借用（A）**   | 无（`ResourceQuota` 仅限 namespace 总量）                 | 原生强项：`ClusterQueue`/`Cohort`/Fair Sharing | 通过 `proportion` 或 `capacity`（互斥）+ `fairshare` 实现 |
| **整组调度与拓扑放置（B）** | 默认逐 Pod；WAS Beta 默认关闭                             | TAS 预检可行性 + `kube-scheduler` 最终绑定     | `Statement` 单周期试分配 + `gang` + `HyperNode`           |
| **抢占与回收确认（A/B）**   | 默认单节点 Pod 级抢占                                     | 标记 `Evicted` 后等待作业停止再释放配额        | 默认不启 `preempt`/`reclaim`；需配置且注意冲突            |
| **接入与运维代价**          | 无额外组件                                                | 需 CRD/Webhook/Job 集成，不替换调度器          | 需维护独立控制面与 `schedulerName` 分流及插件互斥         |
| **共同盲区（执行层）**      | 均无法仅靠调度状态证明 GPU 健康、通信正常或训练有有效进展 | 同左                                           | 同左                                                      |

据此，团队可以用四条判据做初步选型：

1. **只有单团队或无多租户借用，且负载以独立推理/开发为主**：优先保留原生 `kube-scheduler`，必要时关注 DRA 与后续 WAS 成熟度，避免过早引入额外控制面。
2. **核心痛点在跨团队配额、队列公平与借用，且可接受原生绑定或 TAS 预检边界**：优先评估 **Kueue**；上线前必须明确逻辑配额与物理容量失配的观测与告警方式。
3. **核心痛点强耦合“整组原子试分配 + 细粒度拓扑放置 + 队列/组级抢占”**：优先评估 **Volcano**；上线前显式验证 `actions` 顺序、插件互斥（`proportion` vs `capacity`、`enqueue` vs `preempt/reclaim`）及目标拓扑发现方式。
4. **任何路线都必须补齐执行层闭环**：把设备健康（DCGM/DRA）、通信建联、作业级 checkpoint 与释放确认纳入独立可观测与故障恢复契约，不能把调度器的 `Admitted` 或 `Bound` 当成训练成功。
````

---

## [提案｜未应用] 第二轮 Review 修复提案（聚焦 Volcano 主线 + 修复图/表/引用/术语全部禁止项）

> **状态**：未应用提案（遵守仓库 Agent authoring boundary，未直接修改 `zh.mdx` / `flow.md`）。本提案以 **Volcano 为主要示例**、**Kueue 仅作简短准入层对照**，保持精炼行文与 `业务语义 / K8s 控制面 / K8s 数据面` 分层术语，并逐项修复第二轮独立复审（`ec4c3c59-123c-4133-ac43-7b7209ad77d5`）的 13 项严格禁止项。
>
> **预检结果**（配合已同步更新的 `references.bib`）：
>
> - `articleSchema`: **PASS**（`type: argument`）
> - `TLDR`: **PASS**（`102 / 120` 语义单位）
> - `references.bib`: **PASS**（27 条加载 / 27 条全部引用 / 0 未使用 / 0 反斜杠转义）
> - `renderMermaidSvg`: **PASS**（5 / 5 均编译为有效非空 SVG）
> - 字符长度：`10742 / 18000`
> - 正文一级标题 `#`: 无
>
> **仍需人工决定/处理的事项**：
>
> - `content/blog/gpu-cluster-scheduler/research/` 目录移至仓库根目录 `research/gpu-cluster-scheduler/` 后，`npm run validate` 才能通过。
> - 旧版 `flow.md` 未同步（按用户此前说明暂不处理）。

````mdx
---
title: "原生 kube-scheduler 为何不适合 GPU 批调度：以 Volcano 为例拆解调度层接管"
description: "原生 kube-scheduler 的独立 Pod 假设难以直接应对多卡协同、多租户配额与硬件拓扑约束。本文先梳理业务负载与三层职责边界，再以 Volcano 为主要示例拆解调度层接管机制，并简述 Kueue 的准入层视角作为对照。"
type: argument
slug: gpu-cluster-scheduler
lang: zh
status: draft
date: "2026-12-07"
tags: [GPU, Kubernetes, Scheduling, Volcano, Kueue]
---

import { TLDR } from "@/components/blog/tldr";

<TLDR>

- 分析 GPU 调度：**先拆业务负载约束，再按业务语义、K8s 控制面与 K8s 数据面分层**。
- 原生 `kube-scheduler` 默认路径（不含默认关闭的 WAS 与需额外配置的 DRA）缺少组级协同、多租户配额与拓扑联合判断。
- 本文以 **Volcano** 为主线拆解调度层接管机制，并以 **Kueue** 的准入层控制作为对照视角。

</TLDR>

Kubernetes 原生调度器（`kube-scheduler`）是为无状态微服务设计的，它默认每个 Pod 相互独立、找到合适节点即可启动。面对多卡协同、异构拓扑与多租户共享的 GPU 算力集群，这套假设明显不够用。

本文聚焦单集群内训练与推理混部场景的机制分析（不涉及多集群或实测基准），源码与文档口径统一对齐 Kubernetes v1.38.0、Volcano v1.16.1 与 Kueue v0.21.2（详见文末参考文献）。

## 一、分析方法论：先看业务负载，再分层

面对 GPU 集群调度方案，常见误区是一上来就比组件和插件列表。更直接的顺序是：**先拆业务负载约束，再按业务语义、K8s 控制面、K8s 数据面分层**。

### 1. 业务负载与约束

不同 AI 负载的业务目标差异明显，先回答协同粒度（即 **Gang**，整组同时可放置才启动）、拓扑敏感度、中断恢复与多租户诉求四个问题：

| 负载类型     | 核心业务目标             | 协同粒度（Gang）                    | 拓扑敏感度                         | 中断与恢复                                                         | 多租户诉求               |
| :----------- | :----------------------- | :---------------------------------- | :--------------------------------- | :----------------------------------------------------------------- | :----------------------- |
| **训练**     | 完成时间、有效吞吐       | 多卡/多节点，通常要求整组同时可放置 | 高：同机互联或同机柜/交换机域      | 中至高容忍：可 checkpoint（检查点）与被抢占                        | 高：需配额、借用与回收   |
| **在线推理** | 延迟、可用性、发布稳定性 | 单 Pod 或副本集独立扩缩             | 低至中：多关注单机资源与可用区分散 | 低容忍：依赖 Readiness 与 PDB（PodDisruptionBudget，Pod 中断预算） | 中：常需预留保底容量     |
| **离线推理** | 吞吐、成本               | 多为独立批量任务                    | 低至中：对跨机通信不敏感           | 高容忍：可排队、可重试、适合低优先级抢占                           | 高：适合消费闲置借用配额 |
| **开发测试** | 交互性、启动速度、隔离   | 单卡或切分共享                      | 低：优先隔离与快速启动             | 中容忍：可随时中断重建，常辅以短时限制                             | 中：需防单个团队长期占用 |

> 注：上表为常见单机推理与多机分布式训练场景的定性归纳；多机并行大模型在线推理属于高拓扑敏感、需组级协同的例外。

仅从约束就能看出冲突：保留整机和同交换机域给多卡训练会容忍短期碎片空闲，而追求离线推理吞吐或开发交互速度则倾向尽早填满零碎空闲资源。

### 2. 分层边界：业务语义、K8s 控制面、K8s 数据面

GPU 集群调度通常按三层划分职责：

- **业务语义（上层业务平台）**：定义 SLO（Service Level Objective，服务等级目标）、优先级、配额与团队归属，把业务任务翻译为 `Job`、`Deployment` 或 `PodGroup`（表示需一起调度的 Pod 集合，常见如 Volcano 的 `PodGroup` CRD 或 K8s 的组级调度对象）等对象。
- **K8s 控制面**：回答**能不能给、给谁、放哪里、何时回收**（准入与配额、Gang 启动、DRA（Dynamic Resource Allocation，动态资源分配）设备声明与调度过滤、拓扑放置、抢占回收）。
- **K8s 数据面**：回答**资源是否可用、任务是否在跑**（`kubelet`、device plugin 与 DRA driver / CDI（Container Device Interface）运行时注入、MIG（Multi-Instance GPU，多实例 GPU）/ MPS（Multi-Process Service，多进程服务）共享、RDMA（远程直接内存访问）/ NCCL（集合通信库）网络、DCGM（GPU 遥测管理）遥测）。

## 二、原生 `kube-scheduler` 差在哪里？

原生调度器内部按 **Scheduling Cycle**（串行选节点）→ **Binding Cycle**（异步绑定）逐个处理 Pod <Cite id="k8s-schedule-one" /> <Cite id="k8s-scheduling-queue" /> <Cite id="k8s-scheduling-algorithm" />：

```mermaid
flowchart LR
    Q["调度队列<br/>activeQ / backoffQ / unschedulableEntities"] --> PF["PreFilter & Filter"]
    PF -->|无可行节点| PostF["PostFilter / 抢占"] --> Q
    PF -->|有可行节点| Score["PreScore & Score / NormalizeScore"]
    Score --> Res["Reserve / Permit"]
    Res -->|approve| Bind["PreBind → Bind → PostBind"]
    Res -->|deny| Q
```

这套机制适合微服务，但在 GPU 集群面前存在结构性短板：

| 能力           | 原生 `kube-scheduler` 现状（默认路径）                                                                                        | GPU 集群需求                                                                      |
| :------------- | :---------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------- |
| **队列与配额** | 单一内部待调度队列（`ResourceQuota` 仅限 namespace 总量）<Cite id="k8s-scheduling-queue" /> <Cite id="k8s-resource-quotas" /> | 层级队列、借用回收、公平排序                                                      |
| **组级调度**   | 默认逐个 Pod 调度（WAS（Workload-Aware Scheduling，工作负载感知调度）Beta 默认关闭）<Cite id="k8s-was-blog" />                | Gang Scheduling，整组可放置才启动                                                 |
| **拓扑与设备** | 节点级资源请求与基础约束；DRA 需额外配置 <Cite id="k8s-dra" />                                                                | GPU 型号、MIG、NVLink/NUMA（Non-Uniform Memory Access，非统一内存访问）/Rack 拓扑 |
| **抢占与回收** | Pod 级、单节点抢占（启用 WAS 后支持跨节点组级抢占，默认关闭）<Cite id="k8s-pod-preemption" /> <Cite id="k8s-was-blog" />      | 跨节点组级抢占，等待释放确认                                                      |

面对这些缺口，下文以 **Volcano**（调度层接管）为主要示例拆解控制面机制，最后再以 **Kueue**（准入层控制）作为对照视角。

## 三、主要示例：Volcano（调度层接管）

### 1. 整体架构与组件作用

Volcano 在集群中通过 `schedulerName: volcano` 与原生 `kube-scheduler` 并存分流，核心由控制面的多个组件协同工作 <Cite id="volcano-architecture" />：

```mermaid
flowchart TB
    User["用户 / 作业提交"] -->|提交 VolcanoJob| API["API Server<br/>(VolcanoJob / PodGroup / Queue / Pod)"]

    subgraph Volcano 控制面
        VA["volcano-admission<br/>(Webhook 校验 / 默认值注入)"]
        VC["volcano-controller-manager<br/>(Job / PodGroup / Queue Controller)"]
        VS["volcano-scheduler<br/>(Session / Action / Plugin)"]
    end

    API <-->|Mutating / Validating Webhook| VA
    API -->|watch| VC
    VC -->|创建 PodGroup；非 Pending 后创建 Pod| API
    API -->|watch| VS
    VS -->|推进 PodGroup 状态 / 写入 Binding| API
    API -->|watch| KL["kubelet / 容器运行时"]
```

> 注：上图以 `VolcanoJob` 路径为例；原生 `Job` 仍由 `kube-controller-manager` 创建 Pod，并可按 `schedulerName` 与原生 `kube-scheduler` 分流并存。

- **`volcano-admission`（准入控制器）**：由 API Server 通过 Mutating/Validating Webhook 回调拦截提交的作业和队列请求，自动补齐默认配置（如队列名、默认 `schedulerName`），并做基础校验。
- **`volcano-controller-manager`（生命周期管理）**：内含多个子控制器。它负责为 `VolcanoJob` 创建 `PodGroup`，并在 `volcano-scheduler` 的 `enqueue` 阶段将 `PodGroup` 推进离开 `Pending` 后再创建多角色 `Pod`（如 `master`/`worker`）；同时维护 `Queue` 状态（`Open`/`Closing`/`Closed`），并在 Worker 失败时按 `policies` 触发重启（`RestartJob`）或终止（`AbortJob`）<Cite id="volcano-job-podgroup" />。
- **`volcano-scheduler`（核心调度器）**：监听待调度的 `PodGroup` 和 `Pod`，计算队列配额、拓扑约束和节点打分，最终将 Binding 结果写回 API Server。

### 2. 粗粒度调度流程与核心概念

Volcano 调度器的每个调度周期按配置的 `Action` 顺序推进（默认仅为 `enqueue, allocate, backfill`）<Cite id="volcano-scheduler-cycle" />：

```mermaid
flowchart LR
    Cache["Cache 快照<br/>(Session)"] --> Enq["1. enqueue<br/>入队过滤（默认）"]
    Enq --> Alloc["2. allocate<br/>主分配循环（默认）"]
    Alloc -->|整组提交| Bind["Binding<br/>写入 API Server"]
    Alloc --> BF["3. backfill<br/>无请求任务回填（默认）"]
    BF --> Bind
    Alloc -.非默认 / 与 enqueue 冲突.-> PR["preempt / reclaim<br/>抢占与回收"]
    PR -.驱逐并等待释放后下周期重排.-> Cache
```

流程中涉及三个核心概念：

- **`Session`（会话快照）**：每个调度周期开始时，从内存 Cache 拉取当前的 Node、Pod、PodGroup、Queue 形成一份一致性快照。本周期内所有的配额计算、试分配和回滚都在这份快照上进行，避免频繁访问 API Server。
- **`Action`（动作/阶段）**：决定**“按什么顺序做什么”**（调度器不校验顺序是否合理），核心 `Action` 包括：
  - `enqueue`：粗粒度准入，只有满足 `minResources` 门槛的作业才能进入后续分配（官方提示与 `preempt`/`reclaim` 存在冲突）<Cite id="volcano-actions-doc" />；
  - `allocate`：主分配循环，为待调度作业挑选节点；
  - `preempt / reclaim`（非默认）：资源不足时，触发同队列低优先级任务**抢占（`preempt`）**，或跨队列**回收（`reclaim`）**其他队列借用的超额资源（普通 `preempt` 会跳过含 `networkTopology` 的 Job）<Cite id="volcano-preempt-reclaim" /> <Cite id="volcano-reclaim" />；
  - `backfill`：把既无普通资源 requests 也无 DRA 资源声明（`ResourceClaim`）的 `Task` 回填到现有节点缝隙中 <Cite id="volcano-backfill" />。
- **`Plugin`（插件）**：决定**“每一步具体怎么判”**，挂载在各 `Action` 的扩展点上（如队列排序、作业排序、节点过滤、节点打分、约束校验等）。策略逻辑全部下沉到插件中，按需插拔。

### 3. 核心 Plugin 一览

Volcano 的核心调度能力主要由以下插件组合而成 <Cite id="volcano-scheduler-cycle" />：

<table>
  <thead>
    <tr>
      <th>类别</th>
      <th>插件</th>
      <th>解决什么问题（业务视角）</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <th scope="rowgroup" rowSpan={3}>
        配额与借用
      </th>
      <td>
        <code>proportion</code>
      </td>
      <td>
        按权重给团队“分蛋糕”，允许闲时借用（跨队列回收需启用非默认{" "}
        <code>reclaim</code> action）
      </td>
    </tr>
    <tr>
      <td>
        <code>capacity</code>
      </td>
      <td>
        给团队划定硬性的“保底额度”和“使用上限”，并支持按{" "}
        <code>DeviceClass</code> 计入 DRA 队列配额{" "}
        <Cite id="volcano-dra-quota" />
      </td>
    </tr>
    <tr>
      <td>
        <code>overcommit</code>
      </td>
      <td>允许系统先多接一点单排上队，提高集群整体排队饱和度</td>
    </tr>
    <tr>
      <th scope="rowgroup" rowSpan={3}>
        公平与优先级
      </th>
      <td>
        <code>priority</code>
      </td>
      <td>
        区分任务轻重缓急：紧急任务优先排序（运行期驱逐需启用非默认{" "}
        <code>preempt</code> action）
      </td>
    </tr>
    <tr>
      <td>
        <code>drf</code>
      </td>
      <td>
        主导资源公平（Dominant Resource Fairness）：在 CPU/内存/GPU
        多维资源间算总账，避免单维资源占满卡住其他业务
      </td>
    </tr>
    <tr>
      <td>
        <code>fairshare</code>
      </td>
      <td>
        看历史“欠账”情况（按衰减资源秒），谁之前用得少，接下来优先照顾谁{" "}
        <Cite id="volcano-fairshare" />
      </td>
    </tr>
    <tr>
      <th scope="row">完整性保障</th>
      <td>
        <code>gang</code>
      </td>
      <td>
        保证多机多卡任务“同进同退”：人齐了一起开工，避免单周期部分占位死锁
      </td>
    </tr>
    <tr>
      <th scope="rowgroup" rowSpan={2}>
        筛选与共享
      </th>
      <td>
        <code>predicates</code>
      </td>
      <td>
        资格审查，排除资源或污点不匹配的节点；可通过参数开启 DRA 设备过滤{" "}
        <Cite id="volcano-how-to-enable-dra" />
      </td>
    </tr>
    <tr>
      <td>
        <code>deviceshare</code>
      </td>
      <td>
        支持单卡切分共享（软件 vGPU / 动态 MIG），依赖外部 device plugin
        与节点驱动配置 <Cite id="volcano-deviceshare" />
      </td>
    </tr>
    <tr>
      <th scope="rowgroup" rowSpan={3}>
        排布与拓扑
      </th>
      <td>
        <code>nodeorder</code>
      </td>
      <td>给合格的节点打综合分，挑选最适合当前任务的落脚点</td>
    </tr>
    <tr>
      <td>
        <code>binpack</code>
      </td>
      <td>
        装箱策略：尽量把任务往同一台机器上“凑满”，减少碎片，为大任务留出整机{" "}
        <Cite id="volcano-binpack" />
      </td>
    </tr>
    <tr>
      <td>
        <code>network-topology-aware</code>
      </td>
      <td>
        按分层网络域 CRD <code>HyperNode</code>{" "}
        尽量把同一训练任务的“队友”聚拢放置，以降低跨网通信开销为目标{" "}
        <Cite id="volcano-network-topology" />
      </td>
    </tr>
  </tbody>
</table>

> 注：上表仅汇总常用插件；`proportion`（默认）与 `capacity` 互斥 <Cite id="volcano-queue-mgmt" />；`capacity` / `fairshare` / `deviceshare` / `binpack` / `network-topology-aware` 均为非默认启用。DRA 过滤与配额分别通过 `predicates` 参数和 `capacity` 插件启用，且与 `deviceshare` 一样依赖外部驱动/插件/CDI 运行时；`network-topology-aware` 不支持 RoCE 自动发现。

### 4. 关键步骤内部流程：`allocate` 与 `Statement` 事务

在宏观流水线的 `allocate` 阶段，Volcano 通过 **`Statement`** 临时账本（类似数据库事务的 **`try - commit - rollback`**），在单调度周期快照内避免了部分占位落账 <Cite id="volcano-allocate-statement" />：

```mermaid
flowchart TB
    PickQ["选 Queue（QueueOrder）<br/>proportion / capacity"] --> PickJ["选 Job（JobOrder）<br/>priority / drf / fairshare"]
    PickJ --> OpenStmt["为该 Job 开启 Statement（临时账本）"]
    OpenStmt --> PickT["选 Task（TaskOrder）<br/>priority"]
    PickT --> Filter["节点过滤（Predicate）<br/>predicates（含可选 DRA）/ deviceshare"]
    Filter -->|有可行节点| Score["节点打分（NodeOrder）<br/>nodeorder / binpack / network-topology-aware"]
    Filter -->|无可行节点| Check{"JobReady 校验<br/>gang / 配额 / HyperNode 拓扑"}
    Score --> StmtAlloc["stmt.Allocate() 记入临时账本"]
    StmtAlloc -->|Job 内还有未分配 Task| PickT
    StmtAlloc -->|Task 尝试完毕| Check
    Check -->|满足| Commit["stmt.Commit() 确认分配"]
    Check -->|不满足| Discard["stmt.Discard() 整组回滚"]
```

1. **逐层选优并开启事务**：先按队列策略选出 `Queue` 与 `Job` 并为其开启 `Statement`，再循环选出待调度的 `Task`。
2. **临时试分配**：不直接修改 `Session` 快照里的真实资源，而是通过 `stmt.Allocate()` 将候选节点记在临时账本中。
3. **整组校验与提交/回滚**：当该 Job 的 `Task` 尝试完毕后，统一校验 `gang`（`minMember`）、队列配额与 `HyperNode` 拓扑约束；全部满足则 `stmt.Commit()` 落账并下发 Binding，否则 `stmt.Discard()` 整组回滚（运行时故障仍需控制器与执行层处理）。

## 四、对照视角：Kueue（准入层控制）

本文以 Volcano 为主线；作为对照，社区还有一条不替换调度器的准入层思路：**Kueue** <Cite id="kueue-overview" />。

Kueue 用 **`Workload`** 作为准入单位（注意区别于 K8s WAS 中的同名 `Workload` 对象），并在 **`ClusterQueue`** 中管理配额与排队 <Cite id="kueue-workload" /> <Cite id="kueue-core-concepts" />。在 **Pod 创建之前**，Kueue 通过控制 Job 的 `suspend` 字段完成配额预留及可选的 `AdmissionCheck` / TAS（Topology Aware Scheduling，拓扑感知调度）拓扑预检 <Cite id="kueue-admission" /> <Cite id="kueue-tas-aon" />；全部通过后才将 `Workload` 标为 **`Admitted`** 并放行创建 Pod，后续节点绑定仍交给原生 `kube-scheduler`。

```mermaid
flowchart LR
    A["提交 Job<br/>(suspend=true)"] --> B["Kueue 准入检查<br/>Workload / ClusterQueue"]
    B -->|配额不足| A
    B -->|Admitted 取消 suspend| C["Job Controller<br/>创建 Pod"]
    C --> D["kube-scheduler<br/>选节点 / Binding"]
    D --> E["完成 / 释放 Quota"]
```

与 Volcano 在调度层接管配额和放置不同，Kueue 把节点绑定保留给原生 `kube-scheduler`。代价是需要额外维护 Kueue CRD/webhook 并接入作业 `suspend`，且逻辑配额通过后仍可能与物理节点可用容量失配。
````

---

## [提案｜未应用] 终版精简提案（同步 PR #176 ELK Mermaid + 奥卡姆剃刀精简）

> **状态**：未应用提案（遵守仓库 Agent authoring boundary，未直接修改 `zh.mdx` / `flow.md`）。本提案基于 `origin/main`（`70142fa`，PR #176），合入奥卡姆剃刀精简与 5 张 Mermaid 图的 `title`/`caption` meta，并已通过 Playwright + Chromium 在 `740px` 桌面栏宽与 `390px` 移动端实测截图复核。
>
> **预检结果**（配合已同步更新的 `references.bib`）：
>
> - `articleSchema`: **PASS**（`type: argument`）
> - `TLDR`: **PASS**（`102 / 120` 语义单位）
> - `references.bib`: **PASS**（27 条加载 / 27 条全部引用 / 0 未使用 / 0 反斜杠转义）
> - 字符长度：`10428 / 18000`（较 `zh-v3.mdx` 的 `10742` 再精简 314 字符）
> - 正文一级标题 `#`: 无
> - `renderMermaidSvg` + Playwright 实测截图（ELK 引擎）：**5 / 5** 均渲染清晰，桌面 `740px` 栏宽 **0 / 5 溢出**，无丢边/丢节点、无布局倒置、无标签重叠

````mdx
---
title: "原生 kube-scheduler 为何不适合 GPU 批调度：以 Volcano 为例拆解调度层接管"
description: "原生 kube-scheduler 的独立 Pod 假设难以直接应对多卡协同、多租户配额与硬件拓扑约束。本文先梳理业务负载与三层职责边界，再以 Volcano 为主要示例拆解调度层接管机制，并简述 Kueue 的准入层视角作为对照。"
type: argument
slug: gpu-cluster-scheduler
lang: zh
status: draft
date: "2026-12-07"
tags: [GPU, Kubernetes, Scheduling, Volcano, Kueue]
---

import { TLDR } from "@/components/blog/tldr";

<TLDR>

- 分析 GPU 调度：**先拆业务负载约束，再按业务语义、K8s 控制面与 K8s 数据面分层**。
- 原生 `kube-scheduler` 默认路径（不含默认关闭的 WAS 与需额外配置的 DRA）缺少组级协同、多租户配额与拓扑联合判断。
- 本文以 **Volcano** 为主线拆解调度层接管机制，并以 **Kueue** 的准入层控制作为对照视角。

</TLDR>

Kubernetes 原生调度器（`kube-scheduler`）是为无状态微服务设计的，它默认每个 Pod 相互独立、找到合适节点即可启动。面对多卡协同、异构拓扑与多租户共享的 GPU 算力集群，这套假设明显不够用。

本文聚焦单集群内训练与推理混部场景的机制分析（不涉及多集群或实测基准），源码与文档口径统一对齐 Kubernetes v1.38.0、Volcano v1.16.1 与 Kueue v0.21.2（详见文末参考文献）。

## 一、分析方法论：先看业务负载，再分层

直接对比插件列表容易迷失在实现细节里：先拆负载约束，再划三层边界，才能看清每个组件究竟补哪一块。

### 1. 业务负载与约束

不同 AI 负载的业务目标差异明显，先回答协同粒度（即 **Gang**，整组同时可放置才启动）、拓扑敏感度、中断恢复与多租户诉求四个问题：

| 负载类型     | 核心业务目标             | 协同粒度（Gang）                    | 拓扑敏感度                         | 中断与恢复                                                         | 多租户诉求               |
| :----------- | :----------------------- | :---------------------------------- | :--------------------------------- | :----------------------------------------------------------------- | :----------------------- |
| **训练**     | 完成时间、有效吞吐       | 多卡/多节点，通常要求整组同时可放置 | 高：同机互联或同机柜/交换机域      | 中至高容忍：可 checkpoint（检查点）与被抢占                        | 高：需配额、借用与回收   |
| **在线推理** | 延迟、可用性、发布稳定性 | 单 Pod 或副本集独立扩缩             | 低至中：多关注单机资源与可用区分散 | 低容忍：依赖 Readiness 与 PDB（PodDisruptionBudget，Pod 中断预算） | 中：常需预留保底容量     |
| **离线推理** | 吞吐、成本               | 多为独立批量任务                    | 低至中：对跨机通信不敏感           | 高容忍：可排队、可重试、适合低优先级抢占                           | 高：适合消费闲置借用配额 |
| **开发测试** | 交互性、启动速度、隔离   | 单卡或切分共享                      | 低：优先隔离与快速启动             | 中容忍：可随时中断重建，常辅以短时限制                             | 中：需防单个团队长期占用 |

> 注：上表为常见单机推理与多机分布式训练场景的定性归纳；多机并行大模型在线推理属于高拓扑敏感、需组级协同的例外。

仅从约束就能看出冲突：保留整机和同交换机域给多卡训练会容忍短期碎片空闲，而追求离线推理吞吐或开发交互速度则倾向尽早填满零碎空闲资源。

### 2. 分层边界：业务语义、K8s 控制面、K8s 数据面

GPU 集群调度通常按三层划分职责：

- **业务语义（上层业务平台）**：定义 SLO（服务等级目标）、优先级、配额与团队归属，把业务任务翻译为 `Job`、`Deployment` 或 `PodGroup`（成组调度的 Pod 集合）等对象。
- **K8s 控制面**：回答**能不能给、给谁、放哪里、何时回收**（准入与配额、Gang 启动、DRA（Dynamic Resource Allocation，动态资源分配）设备声明与调度过滤、拓扑放置、抢占回收）。
- **K8s 数据面**：回答**资源是否可用、任务是否在跑**（`kubelet`、device plugin 与 DRA 驱动注入、GPU 切分共享（如 MIG，多实例 GPU）、高速互联网络与设备遥测）。

## 二、原生 `kube-scheduler` 差在哪里？

原生调度器内部按 **Scheduling Cycle**（串行选节点）→ **Binding Cycle**（异步绑定）逐个处理 Pod <Cite id="k8s-schedule-one" /> <Cite id="k8s-scheduling-queue" /> <Cite id="k8s-scheduling-algorithm" />：

```mermaid title="原生 kube-scheduler 单 Pod 调度周期" caption="图 1：原生 kube-scheduler 串行 Scheduling Cycle 与异步 Binding Cycle；无可行节点或 Permit 拒绝时返回队列重试。"
flowchart LR
    Q["调度队列<br/>activeQ / backoffQ / unschedulableEntities"] --> PF["PreFilter & Filter"]
    PF -->|无可行节点| PostF["PostFilter / 抢占"] --> Q
    PF -->|有可行节点| Score["PreScore & Score / NormalizeScore"]
    Score --> Res["Reserve / Permit"]
    Res -->|approve| Bind["PreBind → Bind → PostBind"]
    Res -->|deny| Q
```

这套机制适合微服务，但在 GPU 集群面前存在结构性短板：

| 能力           | 原生 `kube-scheduler` 现状（默认路径）                                                                                        | GPU 集群需求                                                                      |
| :------------- | :---------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------- |
| **队列与配额** | 单一内部待调度队列（`ResourceQuota` 仅限 namespace 总量）<Cite id="k8s-scheduling-queue" /> <Cite id="k8s-resource-quotas" /> | 层级队列、借用回收、公平排序                                                      |
| **组级调度**   | 默认逐个 Pod 调度（WAS（Workload-Aware Scheduling，工作负载感知调度）Beta 默认关闭）<Cite id="k8s-was-blog" />                | Gang Scheduling，整组可放置才启动                                                 |
| **拓扑与设备** | 节点级资源请求与基础约束；DRA 需额外配置 <Cite id="k8s-dra" />                                                                | GPU 型号、MIG、NVLink/NUMA（Non-Uniform Memory Access，非统一内存访问）/Rack 拓扑 |
| **抢占与回收** | Pod 级、单节点抢占（启用 WAS 后支持跨节点组级抢占，默认关闭）<Cite id="k8s-pod-preemption" /> <Cite id="k8s-was-blog" />      | 跨节点组级抢占，等待释放确认                                                      |

面对这些缺口，下文以 **Volcano** 为主线拆解调度层接管，最后简述 **Kueue** 作对照。

## 三、主要示例：Volcano（调度层接管）

### 1. 整体架构与组件作用

Volcano 通过 `schedulerName: volcano` 与原生 `kube-scheduler` 并存分流，控制面包含三个核心组件 <Cite id="volcano-architecture" />：

```mermaid title="Volcano 控制面与 Kubernetes 组件协作架构" caption="图 2：以 VolcanoJob 路径为例；原生 Job 仍由 kube-controller-manager 创建 Pod，并可按 schedulerName 与原生 kube-scheduler 分流并存。"
flowchart TB
    User["用户 / 作业提交"] -->|提交 VolcanoJob| API["API Server<br/>(VolcanoJob / PodGroup / Queue / Pod)"]

    subgraph Volcano 控制面
        VA["volcano-admission<br/>(Webhook 校验 / 默认值注入)"]
        VC["volcano-controller-manager<br/>(Job / PodGroup / Queue Controller)"]
        VS["volcano-scheduler<br/>(Session / Action / Plugin)"]
    end

    API <-->|Webhook 校验/注入| VA
    API -->|watch| VC
    VC -->|建 PodGroup / 非 Pending 后建 Pod| API
    API -->|watch| VS
    VS -->|推进状态 / 写 Binding| API
    API -->|watch| KL["kubelet / 容器运行时"]
```

- `volcano-admission` 由 API Server 通过 Mutating/Validating Webhook 回调触发，补齐默认配置（如队列名、`schedulerName`）并做基础校验。
- `volcano-controller-manager` 为 `VolcanoJob` 创建 `PodGroup`，等 `enqueue` 将其推出 `Pending` 后再创建多角色 `Pod`。它还维护 `Queue` 状态（`Open`/`Closing`/`Closed`），并在 Worker 失败时按 `policies` 触发 `RestartJob` 或 `AbortJob` <Cite id="volcano-job-podgroup" />。

### 2. 粗粒度调度流程与核心概念

每个调度周期按配置的 `Action` 顺序推进，默认仅为 `enqueue, allocate, backfill` <Cite id="volcano-scheduler-cycle" />：

```mermaid title="Volcano 单周期 Session 与 Action 流水线" caption="图 3：默认仅启用 enqueue、allocate、backfill；preempt/reclaim 为非默认配置且与 enqueue 存在冲突。"
flowchart LR
    Cache["Cache 快照<br/>(Session)"] --> Enq["1. enqueue<br/>入队过滤（默认）"]
    Enq --> Alloc["2. allocate<br/>主分配循环（默认）"]
    Alloc -->|整组提交| Bind["Binding<br/>写入 API Server"]
    Alloc --> BF["3. backfill<br/>无请求任务回填（默认）"]
    BF --> Bind
    Alloc -.->|非默认 / 与 enqueue 冲突| PR["preempt / reclaim<br/>抢占与回收"]
    PR -.->|驱逐等待释放| Cache
```

流程中涉及三个核心概念：

- **`Session`（会话快照）**：周期开始时从内存 Cache 拉取 Node、Pod、PodGroup、Queue 形成一致性快照；本周期配额计算、试分配和回滚均在其上进行，避免频繁访问 API Server。
- **`Action`（动作/阶段）**：决定**“按什么顺序做什么”**（调度器不校验顺序是否合理），核心 `Action` 包括：
  - `enqueue`：检查 `minResources` 门槛（官方提示与 `preempt`/`reclaim` 存在冲突）<Cite id="volcano-actions-doc" />；
  - `allocate`：主分配循环，为待调度作业挑选节点；
  - `preempt / reclaim`（非默认）：同队列低优先级**抢占（`preempt`）**，或跨队列**回收（`reclaim`）**借用的超额资源（普通 `preempt` 会跳过含 `networkTopology` 的 Job）<Cite id="volcano-preempt-reclaim" /> <Cite id="volcano-reclaim" />；
  - `backfill`：把既无普通资源 requests 也无 DRA 资源声明（`ResourceClaim`）的 `Task` 回填到节点缝隙中 <Cite id="volcano-backfill" />。
- **`Plugin`（插件）**：决定**“每一步具体怎么判”**，挂载在各 `Action` 的扩展点上按需插拔。

### 3. 核心 Plugin 一览

Volcano 的核心调度能力由以下常用插件组合而成 <Cite id="volcano-scheduler-cycle" />：

<table>
  <thead>
    <tr>
      <th>类别</th>
      <th>插件</th>
      <th>解决什么问题（业务视角）</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <th scope="rowgroup" rowSpan={3}>
        配额与借用
      </th>
      <td>
        <code>proportion</code>
      </td>
      <td>按权重给团队“分蛋糕”，允许闲时借用</td>
    </tr>
    <tr>
      <td>
        <code>capacity</code>
      </td>
      <td>
        划定硬性的“保底额度”和“使用上限”，并支持按 <code>DeviceClass</code> 计入
        DRA 队列配额
      </td>
    </tr>
    <tr>
      <td>
        <code>overcommit</code>
      </td>
      <td>允许系统先多接一点单排上队，提高集群整体排队饱和度</td>
    </tr>
    <tr>
      <th scope="rowgroup" rowSpan={3}>
        公平与优先级
      </th>
      <td>
        <code>priority</code>
      </td>
      <td>区分任务轻重缓急：紧急任务优先排序</td>
    </tr>
    <tr>
      <td>
        <code>drf</code>
      </td>
      <td>
        主导资源公平（Dominant Resource Fairness）：在 CPU/内存/GPU
        多维资源间算总账，避免单维占满卡住其他业务
      </td>
    </tr>
    <tr>
      <td>
        <code>fairshare</code>
      </td>
      <td>
        看历史“欠账”（按衰减资源秒），谁之前用得少接下来优先照顾谁{" "}
        <Cite id="volcano-fairshare" />
      </td>
    </tr>
    <tr>
      <th scope="row">完整性保障</th>
      <td>
        <code>gang</code>
      </td>
      <td>
        保证多机多卡任务“同进同退”：人齐了一起开工，避免单周期部分占位死锁
      </td>
    </tr>
    <tr>
      <th scope="rowgroup" rowSpan={2}>
        筛选与共享
      </th>
      <td>
        <code>predicates</code>
      </td>
      <td>资格审查，排除资源或污点不匹配的节点；可通过参数开启 DRA 设备过滤</td>
    </tr>
    <tr>
      <td>
        <code>deviceshare</code>
      </td>
      <td>支持单卡切分共享（软件 vGPU / 动态 MIG）</td>
    </tr>
    <tr>
      <th scope="rowgroup" rowSpan={3}>
        排布与拓扑
      </th>
      <td>
        <code>nodeorder</code>
      </td>
      <td>给合格节点打综合分，挑选最适合当前任务的落脚点</td>
    </tr>
    <tr>
      <td>
        <code>binpack</code>
      </td>
      <td>
        装箱策略：尽量凑满同一台机器减少碎片，为大任务留出整机{" "}
        <Cite id="volcano-binpack" />
      </td>
    </tr>
    <tr>
      <td>
        <code>network-topology-aware</code>
      </td>
      <td>
        尽量把同一训练任务的 Pod 聚拢在同一网络域 CRD <code>HyperNode</code>{" "}
        内，减少跨交换机通信 <Cite id="volcano-network-topology" />
      </td>
    </tr>
  </tbody>
</table>

> - **默认与互斥**：`proportion`（默认）与 `capacity` 互斥 <Cite id="volcano-queue-mgmt" />；`capacity` / `fairshare` / `deviceshare` / `binpack` / `network-topology-aware` 均为非默认启用。`proportion` 跨队列回收依赖非默认 `reclaim` action，`priority` 运行期驱逐依赖非默认 `preempt` action。
> - **外部依赖与限制**：DRA 过滤与队列配额分别通过 `predicates` 参数 <Cite id="volcano-how-to-enable-dra" /> 和 `capacity` 插件 <Cite id="volcano-dra-quota" /> 启用；与 `deviceshare` <Cite id="volcano-deviceshare" /> 一样依赖外部驱动、插件或 CDI 运行时。`network-topology-aware` 不支持 RoCE 自动发现。

### 4. 关键步骤内部流程：`allocate` 与 `Statement` 事务

在 `allocate` 阶段，Volcano 用 **`Statement`** 临时账本（类似数据库的 `try - commit - rollback`）避免单周期快照内的部分占位落账 <Cite id="volcano-allocate-statement" />：

```mermaid title="Volcano allocate 阶段与 Statement 事务流程" caption="图 4：Statement 在单调度周期内存快照内做 try-commit-rollback；提交 Binding 后的运行时故障仍由控制器与数据面处理。"
flowchart TB
    PickQ["选 Queue（QueueOrder）<br/>proportion / capacity"] --> PickJ["选 Job（JobOrder）<br/>priority / drf / fairshare"]
    PickJ --> OpenStmt["为该 Job 开启 Statement（临时账本）"]
    OpenStmt --> PickT["选 Task（TaskOrder）<br/>priority"]
    PickT --> Filter["节点过滤（Predicate）<br/>predicates（含可选 DRA）/ deviceshare"]
    Filter -->|有可行节点| Score["节点打分（NodeOrder）<br/>nodeorder / binpack / network-topology-aware"]
    Filter -->|无可行节点| Check{"JobReady 校验<br/>gang / 配额 / HyperNode 拓扑"}
    Score --> StmtAlloc["stmt.Allocate() 记入临时账本"]
    StmtAlloc -->|Job 内还有未分配 Task| PickT
    StmtAlloc -->|Task 尝试完毕| Check
    Check -->|满足| Commit["stmt.Commit() 确认分配"]
    Check -->|不满足| Discard["stmt.Discard() 整组回滚"]
```

每个被选中的 `Job` 先在 `Statement` 中逐个 `Task` 试分配，全部尝试完毕后再统一校验 `gang`（`minMember`）、队列配额与 `HyperNode` 拓扑约束：满足才 `stmt.Commit()` 落账并下发 Binding，否则 `stmt.Discard()` 整组回滚。提交 Binding 后的运行时故障仍由控制器策略与数据面处理。

## 四、对照视角：Kueue（准入层控制）

与调度层接管不同，**Kueue** 不替换 `kube-scheduler` <Cite id="kueue-overview" />。它以 **`Workload`** 为准入单位（区别于 K8s WAS 中的同名 `Workload` 对象），在 **`ClusterQueue`** 中管理配额与排队 <Cite id="kueue-workload" /> <Cite id="kueue-core-concepts" />。在 Pod 创建前，Kueue 通过 Job 的 `suspend` 字段完成配额预留及可选的 `AdmissionCheck` / TAS（Topology Aware Scheduling，拓扑感知调度）拓扑预检 <Cite id="kueue-admission" /> <Cite id="kueue-tas-aon" />；全部通过后才标为 **`Admitted`** 放行创建 Pod，后续节点绑定仍由原生 `kube-scheduler` 完成。

```mermaid title="Kueue 准入层控制流程" caption="图 5：Kueue 在 Pod 创建前通过 suspend 完成配额与可选 TAS/AdmissionCheck 预检，放行后仍由原生 kube-scheduler 绑定节点。"
flowchart LR
    A["提交 Job<br/>(suspend=true)"] --> B["Kueue 准入检查<br/>Workload / ClusterQueue"]
    B -->|配额不足| A
    B -->|Admitted 取消 suspend| C["Job Controller<br/>创建 Pod"]
    C --> D["kube-scheduler<br/>选节点 / Binding"]
    D --> E["完成 / 释放 Quota"]
```

相比 Volcano 少了一次调度器替换，但仍需维护 Kueue CRD/webhook 并接入作业 `suspend`，且逻辑配额通过后仍可能与物理节点容量失配。
````

---

## [提案｜未应用] 清爽顺滑版提案（zh-v5：砍过细细节 + 清突兀概念）

> **状态**：未应用提案（遵守仓库 Agent authoring boundary，未修改 `zh.mdx` / `flow.md` / `references.bib`）。本提案在 `zh-v4.mdx` 基础上砍除过细源码补丁与长 `caption`，清除后文不用的缩写与抢跑概念，恢复顺畅直白的阅读节奏，并保留全部硬事实修复与新 ELK Mermaid 渲染修复。
>
> **预检结果**：
>
> - `articleSchema`: **PASS**（`type: argument`）
> - `TLDR`: **PASS**（`91 / 120` 语义单位）
> - `validateCitations`: **PASS**（`25 / 27` 引用命中，`0` 未定义；若应用此版，可顺手清理 `references.bib` 中未引用的 `k8s-resource-quotas` 与 `kueue-tas-aon`）
> - 字符长度：`8630 / 18000`（较 `zh-v4.mdx` 的 `10428` 精简 **1798 字符**，比原稿 `8938` 更短）
> - 正文一级标题 `#`: 无
> - `renderMermaidSvg` + Playwright 截图（ELK 引擎）：**5 / 5** 渲染清晰，桌面 `740px` **0 / 5 溢出**（图 4 在 `390px` 移动端亦 `0` 溢出）

````mdx
---
title: "原生 kube-scheduler 为何不适合 GPU 批调度：以 Volcano 为例拆解调度层接管"
description: "原生 kube-scheduler 的独立 Pod 假设难以直接应对多卡协同、多租户配额与硬件拓扑约束。本文先拆业务负载与三层职责边界，再以 Volcano 为主线拆解调度层接管机制，并简述 Kueue 作为准入层对照。"
type: argument
slug: gpu-cluster-scheduler
lang: zh
status: draft
date: "2026-12-07"
tags: [GPU, Kubernetes, Scheduling, Volcano, Kueue]
---

import { TLDR } from "@/components/blog/tldr";

<TLDR>

- 分析 GPU 调度：**先拆业务负载约束，再按业务语义、K8s 控制面与 K8s 数据面分层**。
- 原生 `kube-scheduler` 默认按单 Pod 独立调度，缺少组级协同、多租户配额与硬件拓扑联合判断。
- 本文以 **Volcano** 为主线拆解调度层接管机制，并以 **Kueue** 的准入层控制作为对照。

</TLDR>

Kubernetes 原生调度器（`kube-scheduler`）是为无状态微服务设计的，它默认每个 Pod 相互独立、找到合适节点即可启动。但在多卡协同训练、硬件拓扑约束和多租户共享同时出现的 GPU 集群里，这套假设明显不够用。

## 一、分析方法论：先看业务负载，再分层

直接对比各路调度器的插件列表很容易迷失在细节里。更清晰的顺序是先拆业务负载的硬约束，再把职责划到三层，看清每个组件究竟补哪一块。

### 1. 业务负载与约束

不同 AI 负载的目标差异很大；其中多卡任务常需要整组同时启动，即 **Gang 调度**。先从四个维度梳理约束：

| 负载类型     | 核心业务目标             | 协同粒度（Gang）                    | 拓扑敏感度                             | 中断与恢复                                  | 多租户诉求               |
| :----------- | :----------------------- | :---------------------------------- | :------------------------------------- | :------------------------------------------ | :----------------------- |
| **训练**     | 完成时间、有效吞吐       | 多卡/多节点，通常要求整组同时可放置 | 高：同机互联或同机柜/交换机域          | 中至高容忍：可 checkpoint（检查点）与被抢占 | 高：需配额、借用与回收   |
| **在线推理** | 延迟、可用性、发布稳定性 | 单 Pod 或副本集独立扩缩             | 低至中：单机为主（多机大模型推理例外） | 低容忍：要求高可用、少中断                  | 中：常需预留保底容量     |
| **离线推理** | 吞吐、成本               | 多为独立批量任务                    | 低至中：对跨机通信不敏感               | 高容忍：可排队、可重试、适合低优先级抢占    | 高：适合消费闲置借用配额 |
| **开发测试** | 交互性、启动速度、隔离   | 单卡或切分共享                      | 低：优先隔离与快速启动                 | 中容忍：可随时中断重建                      | 中：需防单个团队长期占用 |

仅从约束就能看出冲突：保留整机和同交换机域给多卡训练会容忍短期碎片空闲，而追求离线推理吞吐或开发交互速度则倾向尽早填满零碎空闲资源。

### 2. 分层边界：业务语义、K8s 控制面、K8s 数据面

GPU 集群调度通常按三层划分职责：

- **业务语义（上层业务平台）**：定义服务等级目标（SLO）、优先级、配额与团队归属，把业务任务翻译成 Kubernetes 作业对象。
- **K8s 控制面**：回答**能不能给、给谁、放哪里、何时回收**（队列准入、整组调度、设备与拓扑放置、抢占回收）。
- **K8s 数据面**：回答**资源是否可用、任务是否在跑**（`kubelet`、设备驱动与卡切分共享、高速互联网络与健康遥测）。

## 二、原生 `kube-scheduler` 差在哪里？

原生调度器每次只从队列取出单个 Pod，串行过滤、打分后异步绑定到节点 <Cite id="k8s-schedule-one" /> <Cite id="k8s-scheduling-algorithm" />：

```mermaid title="原生 kube-scheduler 单 Pod 调度流程" caption="图 1：原生调度器每次只取单个 Pod 过滤、打分并绑定；放不下时仅在单节点触发抢占。"
flowchart LR
    Q["待调度队列<br/>(单个 Pod)"] --> F["过滤节点<br/>(Filter)"]
    F -->|有可行节点| S["节点打分<br/>(Score)"]
    S --> B["绑定节点<br/>(Bind)"]
    F -->|无可行节点| P["单节点抢占<br/>(PostFilter)"]
    P --> Q
```

这套机制适合微服务，但在 GPU 集群面前存在结构性短板：

| 能力           | 原生 `kube-scheduler` 现状（默认路径）                                | GPU 集群需求                        |
| :------------- | :-------------------------------------------------------------------- | :---------------------------------- |
| **队列与配额** | 单一内部队列，缺乏跨团队配额与借用 <Cite id="k8s-scheduling-queue" /> | 层级队列、借用回收、公平排序        |
| **组级调度**   | 默认逐 Pod 调度（原生组级扩展仍非默认）<Cite id="k8s-was-blog" />     | Gang 调度，整组可放置才启动         |
| **拓扑与设备** | 默认只看节点级资源与基础约束 <Cite id="k8s-dra" />                    | GPU 型号、卡切分、机内/跨机拓扑感知 |
| **抢占与回收** | 默认仅做单节点、Pod 级抢占 <Cite id="k8s-pod-preemption" />           | 跨节点组级抢占，等待释放确认        |

面对这些缺口，下文以 **Volcano** 为主线拆解调度层接管机制，最后简述 **Kueue** 作准入层对照。

## 三、主要示例：Volcano（调度层接管）

### 1. 整体架构与组件作用

为了让多卡任务的多个 Pod 作为一个整体参与调度，Volcano 引入了 **`PodGroup`**（成组调度的 Pod 集合），并通过 `schedulerName: volcano` 与原生 `kube-scheduler` 并存分流 <Cite id="volcano-architecture" />：

```mermaid title="Volcano 控制面与 Kubernetes 组件协作架构" caption="图 2：VolcanoJob 调度路径；原生 Job 仍由 kube-controller-manager 创建 Pod。"
flowchart TB
    User["用户 / 作业提交"] -->|提交 VolcanoJob| API["API Server<br/>(VolcanoJob / PodGroup / Queue / Pod)"]

    subgraph Volcano 控制面
        VA["volcano-admission<br/>(Webhook 校验 / 默认值注入)"]
        VC["volcano-controller-manager<br/>(Job / PodGroup / Queue Controller)"]
        VS["volcano-scheduler<br/>(Session / Action / Plugin)"]
    end

    API <-->|Webhook 校验/注入| VA
    API -->|watch| VC
    VC -->|创建 PodGroup 与 Pod| API
    API -->|watch| VS
    VS -->|推进状态 / 写 Binding| API
    API -->|watch| KL["kubelet / 容器运行时"]
```

- `volcano-admission` 由 API Server 通过 Webhook 回调触发，补齐默认队列和 `schedulerName` 并做基础校验。
- `volcano-controller-manager` 负责把 `VolcanoJob` 展开为 `PodGroup` 与多角色 `Pod`（等 `PodGroup` 通过调度器准入后再创建 Pod），同时维护队列状态与失败后的重启/终止策略 <Cite id="volcano-job-podgroup" />。

### 2. 粗粒度调度流程与核心概念

每个调度周期按配置的 `Action` 顺序推进，默认仅为 `enqueue, allocate, backfill` <Cite id="volcano-scheduler-cycle" />：

```mermaid title="Volcano 单周期 Session 与 Action 流水线" caption="图 3：默认执行 enqueue → allocate → backfill；preempt / reclaim 需显式启用。"
flowchart LR
    Cache["Cache 快照<br/>(Session)"] --> Enq["1. enqueue<br/>入队过滤（默认）"]
    Enq --> Alloc["2. allocate<br/>主分配循环（默认）"]
    Alloc -->|整组提交| Bind["Binding<br/>写入 API Server"]
    Alloc --> BF["3. backfill<br/>无请求任务回填（默认）"]
    BF --> Bind
    Alloc -.->|非默认| PR["preempt / reclaim<br/>抢占与回收"]
    PR -.->|驱逐等待释放| Cache
```

流程中涉及三个核心概念：

- **`Session`**：周期开始时拉取 Node、Pod、PodGroup、Queue 内存快照，本周期所有试分配与回滚都在快照上完成。
- **`Action`**：决定“按什么顺序做什么”：
  - `enqueue`：准入过滤，检查作业资源门槛并推进 `PodGroup` 离开等待态（与抢占/回收存在配置冲突）<Cite id="volcano-actions-doc" />；
  - `allocate`：主分配循环，为待调度作业挑选节点；
  - `preempt / reclaim`（非默认）：资源不足时触发同队列低优先级**抢占**或跨队列**回收**借用资源 <Cite id="volcano-preempt-reclaim" /> <Cite id="volcano-reclaim" />；
  - `backfill`：把无需申请普通资源或动态设备的任务回填到节点缝隙中 <Cite id="volcano-backfill" />。
- **`Plugin`**：决定“每一步具体怎么判”，挂载在各 `Action` 的扩展点上按需插拔。

### 3. 核心 Plugin 一览

Volcano 围绕 GPU 批调度的核心插件如下 <Cite id="volcano-scheduler-cycle" />：

<table>
  <thead>
    <tr>
      <th>类别</th>
      <th>插件</th>
      <th>解决什么问题（业务视角）</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <th scope="rowgroup" rowSpan={2}>
        配额与借用
      </th>
      <td>
        <code>proportion</code>
      </td>
      <td>按权重给团队“分蛋糕”，允许闲时借用</td>
    </tr>
    <tr>
      <td>
        <code>capacity</code>
      </td>
      <td>
        划定硬性的保底额度与使用上限，并支持动态设备队列配额{" "}
        <Cite id="volcano-dra-quota" />
      </td>
    </tr>
    <tr>
      <th scope="rowgroup" rowSpan={3}>
        公平与优先级
      </th>
      <td>
        <code>priority</code>
      </td>
      <td>区分任务轻重缓急：紧急任务优先排序</td>
    </tr>
    <tr>
      <td>
        <code>drf</code>
      </td>
      <td>
        主导资源公平（Dominant Resource Fairness）：在 CPU/内存/GPU
        多维资源间算总账，避免单维占满卡住其他业务
      </td>
    </tr>
    <tr>
      <td>
        <code>fairshare</code>
      </td>
      <td>
        看历史“欠账”（按衰减资源秒），谁之前用得少接下来优先照顾谁{" "}
        <Cite id="volcano-fairshare" />
      </td>
    </tr>
    <tr>
      <th scope="row">完整性保障</th>
      <td>
        <code>gang</code>
      </td>
      <td>
        保证多机多卡任务“同进同退”：人齐了一起开工，避免单周期部分占位死锁
      </td>
    </tr>
    <tr>
      <th scope="rowgroup" rowSpan={2}>
        筛选与共享
      </th>
      <td>
        <code>predicates</code>
      </td>
      <td>
        资格审查，排除资源或污点不匹配的节点；可通过参数开启 DRA 动态设备过滤{" "}
        <Cite id="volcano-how-to-enable-dra" />
      </td>
    </tr>
    <tr>
      <td>
        <code>deviceshare</code>
      </td>
      <td>
        支持单卡切分共享（软件 vGPU / 动态 MIG）
        <Cite id="volcano-deviceshare" />
      </td>
    </tr>
    <tr>
      <th scope="rowgroup" rowSpan={2}>
        排布与拓扑
      </th>
      <td>
        <code>binpack</code>
      </td>
      <td>
        装箱策略：尽量凑满同一台机器减少碎片，为大任务留出整机{" "}
        <Cite id="volcano-binpack" />
      </td>
    </tr>
    <tr>
      <td>
        <code>network-topology-aware</code>
      </td>
      <td>
        按层级网络域对象 <code>HyperNode</code>
        （抽象机柜或交换机层级）把同一训练任务的 Pod 聚拢放置，减少跨交换机通信{" "}
        <Cite id="volcano-network-topology" />
      </td>
    </tr>
  </tbody>
</table>

> 注：`proportion`（默认）与 `capacity` 互斥 <Cite id="volcano-queue-mgmt" />；`capacity`、`fairshare`、`deviceshare`、`binpack`、`network-topology-aware` 均为非默认启用，跨队列回收与运行期抢占分别依赖非默认 `reclaim` / `preempt` action。

### 4. 关键步骤内部流程：`allocate` 与 `Statement` 事务

在 `allocate` 阶段，Volcano 用 **`Statement`** 临时账本（类似数据库的 `try - commit - rollback`）避免单周期快照内的部分占位落账 <Cite id="volcano-allocate-statement" />：

```mermaid title="Volcano allocate 阶段与 Statement 事务流程" caption="图 4：先在单周期快照内逐个 Task 试分配，全部满足约束再整体提交，否则整组回滚。"
flowchart TB
    PickQ["选 Queue（QueueOrder）<br/>proportion / capacity"] --> PickJ["选 Job（JobOrder）<br/>priority / drf / fairshare"]
    PickJ --> OpenStmt["为该 Job 开启 Statement（临时账本）"]
    OpenStmt --> PickT["选 Task（TaskOrder）<br/>priority"]
    PickT --> Filter["节点过滤（Predicate）<br/>predicates / deviceshare"]
    Filter -->|有可行节点| Score["节点打分（NodeOrder）<br/>binpack / network-topology-aware"]
    Filter -->|无可行节点| Check{"JobReady 校验<br/>gang / 配额 / HyperNode 拓扑"}
    Score --> StmtAlloc["stmt.Allocate() 记入临时账本"]
    StmtAlloc -->|Job 内还有未分配 Task| PickT
    StmtAlloc -->|Task 尝试完毕| Check
    Check -->|满足| Commit["stmt.Commit() 确认分配"]
    Check -->|不满足| Discard["stmt.Discard() 整组回滚"]
```

每个被选中的 `Job` 先在 `Statement` 中逐个 `Task` 试分配，全部尝试完毕后再统一校验 `gang`、配额与 `HyperNode` 拓扑约束：满足才 `stmt.Commit()` 落账并下发 Binding，否则 `stmt.Discard()` 整组回滚。提交 Binding 后的运行时故障仍由控制器策略与数据面处理。

## 四、对照视角：Kueue（准入层控制）

与 Volcano 在调度层接管放置不同，**Kueue** 不替换 `kube-scheduler` <Cite id="kueue-overview" />。它用 **`Workload`** 表示待准入作业，在 **`ClusterQueue`** 中管理配额与排队 <Cite id="kueue-workload" /> <Cite id="kueue-core-concepts" />：在 Pod 创建前先保持作业 `suspend`（暂停），等配额预留通过后再放行创建 Pod，后续节点绑定仍交由原生调度器完成 <Cite id="kueue-admission" />。

```mermaid title="Kueue 准入层控制流程" caption="图 5：Kueue 在 Pod 创建前通过 suspend 预留配额，放行后仍由原生 kube-scheduler 绑定节点。"
flowchart LR
    A["提交 Job<br/>(suspend=true)"] --> B["Kueue 准入检查<br/>Workload / ClusterQueue"]
    B -->|配额不足| A
    B -->|通过并取消 suspend| C["Job Controller<br/>创建 Pod"]
    C --> D["kube-scheduler<br/>选节点 / 绑定"]
    D --> E["完成 / 释放配额"]
```

这条路线省去了替换调度器的改造成本，但需要额外维护 Kueue 控制面并接入作业暂停机制；而且逻辑配额通过后，仍可能与物理节点的实时拓扑容量失配。
````

---

## [提案｜未应用] 终稿精简提案（zh-v6：删除独立 Kueue 章节，前文一笔带过 + 收束回扣方法论）

> **状态**：未应用提案（遵守仓库 Agent authoring boundary，未修改 `zh.mdx` / `flow.md` / `references.bib`）。本提案删除独立的第四章 Kueue 与图 5，在第二章末尾用两条并列路线顺带点出 Kueue（准入层控制，不引入 `Workload`/`ClusterQueue`/`suspend` 术语），聚焦 `## 三、调度层接管：以 Volcano 为例`，并在结尾用 3 行回扣开头的分析顺序。
>
> **预检结果**：
>
> - `articleSchema`: **PASS**（`type: argument`）
> - `TLDR`: **PASS**（`98 / 120` 语义单位）
> - `validateCitations`: **PASS**（`23 / 27` 命中，`0` 未定义；若应用此版，可清理 `references.bib` 中未引用的 `k8s-resource-quotas`、`kueue-core-concepts`、`kueue-workload`、`kueue-tas-aon`）
> - 字符长度：`8244 / 18000`（较 `zh-v5.mdx` 的 `8630` 再精简 **386 字符**）
> - 正文一级标题 `#`: 无
> - `renderMermaidSvg`: **4 / 4** 全部通过（图 1–4 与 `zh-v5.mdx` Playwright 复核结果完全一致）

````mdx
---
title: "原生 kube-scheduler 为何不适合 GPU 批调度：以 Volcano 为例拆解调度层接管"
description: "原生 kube-scheduler 的独立 Pod 假设难以直接应对多卡协同、多租户配额与硬件拓扑约束。本文先拆业务负载与三层职责边界，再以 Volcano 为例拆解调度层接管的核心机制。"
type: argument
slug: gpu-cluster-scheduler
lang: zh
status: draft
date: "2026-12-07"
tags: [GPU, Kubernetes, Scheduling, Volcano, Kueue]
---

import { TLDR } from "@/components/blog/tldr";

<TLDR>

- 分析 GPU 调度：**先拆业务负载约束，再按业务语义、K8s 控制面与 K8s 数据面分层**。
- 原生 `kube-scheduler` 默认按单 Pod 独立调度，缺少组级协同、多租户配额与硬件拓扑联合判断。
- 社区分出准入层控制（如 **Kueue**）与调度层接管（如 **Volcano**）两条路线；下文以 Volcano 为例拆解调度层机制。

</TLDR>

Kubernetes 原生调度器（`kube-scheduler`）是为无状态微服务设计的，它默认每个 Pod 相互独立、找到合适节点即可启动。但在多卡协同训练、硬件拓扑约束和多租户共享同时出现的 GPU 集群里，这套假设明显不够用。

## 一、分析方法论：先看业务负载，再分层

直接对比各路调度器的插件列表很容易迷失在细节里。更清晰的顺序是先拆业务负载的硬约束，再把职责划到三层，看清每个组件究竟补哪一块。

### 1. 业务负载与约束

不同 AI 负载的目标差异很大；其中多卡任务常需要整组同时启动，即 **Gang 调度**。先从四个维度梳理约束：

| 负载类型     | 核心业务目标             | 协同粒度（Gang）                    | 拓扑敏感度                             | 中断与恢复                                  | 多租户诉求               |
| :----------- | :----------------------- | :---------------------------------- | :------------------------------------- | :------------------------------------------ | :----------------------- |
| **训练**     | 完成时间、有效吞吐       | 多卡/多节点，通常要求整组同时可放置 | 高：同机互联或同机柜/交换机域          | 中至高容忍：可 checkpoint（检查点）与被抢占 | 高：需配额、借用与回收   |
| **在线推理** | 延迟、可用性、发布稳定性 | 单 Pod 或副本集独立扩缩             | 低至中：单机为主（多机大模型推理例外） | 低容忍：要求高可用、少中断                  | 中：常需预留保底容量     |
| **离线推理** | 吞吐、成本               | 多为独立批量任务                    | 低至中：对跨机通信不敏感               | 高容忍：可排队、可重试、适合低优先级抢占    | 高：适合消费闲置借用配额 |
| **开发测试** | 交互性、启动速度、隔离   | 单卡或切分共享                      | 低：优先隔离与快速启动                 | 中容忍：可随时中断重建                      | 中：需防单个团队长期占用 |

仅从约束就能看出冲突：保留整机和同交换机域给多卡训练会容忍短期碎片空闲，而追求离线推理吞吐或开发交互速度则倾向尽早填满零碎空闲资源。

### 2. 分层边界：业务语义、K8s 控制面、K8s 数据面

按常见系统的归属，GPU 集群调度可一眼划成三层：

| 层级                       | 常见系统 / 组件                                           | 核心职责                                                                 |
| :------------------------- | :-------------------------------------------------------- | :----------------------------------------------------------------------- |
| **业务语义**               | 训练平台（Kubeflow / Ray / 自研平台）、推理网关           | 定义服务等级目标（SLO）、优先级与团队配额，把业务任务翻译成 K8s 作业对象 |
| **K8s 控制面（本文聚焦）** | `kube-scheduler`、Kueue、Volcano                          | 决定作业能不能准入、按什么顺序跑、放哪台机、资源不够时抢占谁             |
| **K8s 数据面**             | `kubelet`、Device Plugin / MIG 切分、NCCL 通信、DCGM 监控 | 负责节点侧设备挂载与切分、多卡通信和健康遥测，把分配决定变成真实算力     |

本文聚焦中间的 **K8s 控制面**——先看原生 `kube-scheduler` 为什么兜不住上一节的四类负载约束。

## 二、原生 `kube-scheduler` 差在哪里？

在 **K8s 控制面**这一层，原生 `kube-scheduler` 每次只从队列取出单个 Pod，串行过滤、打分后异步绑定到节点 <Cite id="k8s-schedule-one" /> <Cite id="k8s-scheduling-algorithm" />：

```mermaid title="原生 kube-scheduler 单 Pod 调度流程" caption="图 1：原生调度器每次只取单个 Pod 过滤、打分并绑定；放不下时仅在单节点触发抢占。"
flowchart LR
    Q["待调度队列<br/>(单个 Pod)"] --> F["过滤节点<br/>(Filter)"]
    F -->|有可行节点| S["节点打分<br/>(Score)"]
    S --> B["绑定节点<br/>(Bind)"]
    F -->|无可行节点| P["单节点抢占<br/>(PostFilter)"]
    P --> Q
```

这套机制适合微服务，但在 GPU 集群面前存在结构性短板：

| 业务负载约束（对应第一章） | 原生 `kube-scheduler` 现状（默认路径）                                | 在 GPU 集群里的具体缺口                                           |
| :------------------------- | :-------------------------------------------------------------------- | :---------------------------------------------------------------- |
| **协同粒度（Gang）**       | 默认逐 Pod 独立调度（原生组级扩展仍非默认）<Cite id="k8s-was-blog" /> | 多卡任务容易先占部分卡却凑不齐整组，引发部分占位死锁              |
| **拓扑敏感度**             | 默认只看节点级资源与基础约束 <Cite id="k8s-dra" />                    | 数据面暴露的卡型、切分与机内/跨机互联拓扑，控制面默认无法联合感知 |
| **中断与恢复**             | 默认仅做单节点、Pod 级抢占 <Cite id="k8s-pod-preemption" />           | 无法把多卡作业当作整体做跨节点抢占，也缺少作业级释放确认          |
| **多租户诉求**             | 单一内部队列，缺乏跨团队配额与借用 <Cite id="k8s-scheduling-queue" /> | 无法把业务语义层的团队额度、闲时借用和公平排序落到调度决策        |

为了补齐这些缺口，社区演化出两条主流路线：

- **准入层控制（如 Kueue）**：不替换 `kube-scheduler`，在 Pod 创建前先暂停作业、完成多租户配额预留后再放行，后续节点绑定仍交由原生调度器完成 <Cite id="kueue-overview" /> <Cite id="kueue-admission" />。
- **调度层接管（如 Volcano）**：引入独立的批调度器，把配额、整组调度、拓扑放置与抢占放进同一调度周期协同决策。

下文以 **Volcano** 为例，拆解调度层接管的架构与核心机制。

## 三、调度层接管：以 Volcano 为例

### 1. 整体架构与组件作用

为了让多卡任务的多个 Pod 作为一个整体参与调度，Volcano 引入了 **`PodGroup`**（成组调度的 Pod 集合），并通过 `schedulerName: volcano` 与原生 `kube-scheduler` 并存分流 <Cite id="volcano-architecture" />：

```mermaid title="Volcano 控制面与 Kubernetes 组件协作架构" caption="图 2：VolcanoJob 调度路径；原生 Job 仍由 kube-controller-manager 创建 Pod。"
flowchart TB
    User["用户 / 作业提交"] -->|提交 VolcanoJob| API["API Server<br/>(VolcanoJob / PodGroup / Queue / Pod)"]

    subgraph Volcano 控制面
        VA["volcano-admission<br/>(Webhook 校验 / 默认值注入)"]
        VC["volcano-controller-manager<br/>(Job / PodGroup / Queue Controller)"]
        VS["volcano-scheduler<br/>(Session / Action / Plugin)"]
    end

    API <-->|Webhook 校验/注入| VA
    API -->|watch| VC
    VC -->|创建 PodGroup 与 Pod| API
    API -->|watch| VS
    VS -->|推进状态 / 写 Binding| API
    API -->|watch| KL["kubelet / 容器运行时"]
```

- `volcano-admission` 由 API Server 通过 Webhook 回调触发，补齐默认队列和 `schedulerName` 并做基础校验。
- `volcano-controller-manager` 负责把 `VolcanoJob` 展开为 `PodGroup` 与多角色 `Pod`（等 `PodGroup` 通过调度器准入后再创建 Pod），同时维护队列状态与失败后的重启/终止策略 <Cite id="volcano-job-podgroup" />。

### 2. 粗粒度调度流程与核心概念

每个调度周期按配置的 `Action` 顺序推进，默认仅为 `enqueue, allocate, backfill` <Cite id="volcano-scheduler-cycle" />：

```mermaid title="Volcano 单周期 Session 与 Action 流水线" caption="图 3：默认执行 enqueue → allocate → backfill；preempt / reclaim 需显式启用。"
flowchart LR
    Cache["Cache 快照<br/>(Session)"] --> Enq["1. enqueue<br/>入队过滤（默认）"]
    Enq --> Alloc["2. allocate<br/>主分配循环（默认）"]
    Alloc -->|整组提交| Bind["Binding<br/>写入 API Server"]
    Alloc --> BF["3. backfill<br/>无请求任务回填（默认）"]
    BF --> Bind
    Alloc -.->|非默认| PR["preempt / reclaim<br/>抢占与回收"]
    PR -.->|驱逐等待释放| Cache
```

流程中涉及三个核心概念：

- **`Session`**：周期开始时拉取 Node、Pod、PodGroup、Queue 内存快照，本周期所有试分配与回滚都在快照上完成。
- **`Action`**：决定“按什么顺序做什么”：
  - `enqueue`：准入过滤，检查作业资源门槛并推进 `PodGroup` 离开等待态（与抢占/回收存在配置冲突）<Cite id="volcano-actions-doc" />；
  - `allocate`：主分配循环，为待调度作业挑选节点；
  - `preempt / reclaim`（非默认）：资源不足时触发同队列低优先级**抢占**或跨队列**回收**借用资源 <Cite id="volcano-preempt-reclaim" /> <Cite id="volcano-reclaim" />；
  - `backfill`：把无需申请普通资源或动态设备的任务回填到节点缝隙中 <Cite id="volcano-backfill" />。
- **`Plugin`**：决定“每一步具体怎么判”，挂载在各 `Action` 的扩展点上按需插拔。

### 3. 核心 Plugin 一览

按单次分配的决策顺序，Volcano 围绕 GPU 批调度的核心插件可分为五类 <Cite id="volcano-scheduler-cycle" />：

<table>
  <thead>
    <tr>
      <th>决策环节</th>
      <th>插件</th>
      <th>解决什么问题（业务视角）</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <th scope="rowgroup" rowSpan={2}>
        队列配额
      </th>
      <td>
        <code>proportion</code>
      </td>
      <td>按权重给团队“分蛋糕”，允许闲时借用</td>
    </tr>
    <tr>
      <td>
        <code>capacity</code>
      </td>
      <td>
        划定硬性的保底额度与使用上限，并支持动态设备队列配额{" "}
        <Cite id="volcano-dra-quota" />
      </td>
    </tr>
    <tr>
      <th scope="rowgroup" rowSpan={3}>
        作业排序
      </th>
      <td>
        <code>priority</code>
      </td>
      <td>区分任务轻重缓急：紧急任务优先排序</td>
    </tr>
    <tr>
      <td>
        <code>drf</code>
      </td>
      <td>
        主导资源公平（Dominant Resource Fairness）：在 CPU/内存/GPU
        多维资源间算总账，避免单维占满卡住其他业务
      </td>
    </tr>
    <tr>
      <td>
        <code>fairshare</code>
      </td>
      <td>
        看历史“欠账”（按衰减资源秒），谁之前用得少接下来优先照顾谁{" "}
        <Cite id="volcano-fairshare" />
      </td>
    </tr>
    <tr>
      <th scope="rowgroup" rowSpan={2}>
        过滤与设备
      </th>
      <td>
        <code>predicates</code>
      </td>
      <td>
        资格审查，排除资源或污点不匹配的节点；可通过参数开启 DRA 动态设备过滤{" "}
        <Cite id="volcano-how-to-enable-dra" />
      </td>
    </tr>
    <tr>
      <td>
        <code>deviceshare</code>
      </td>
      <td>
        支持单卡切分共享（软件 vGPU / 动态 MIG）
        <Cite id="volcano-deviceshare" />
      </td>
    </tr>
    <tr>
      <th scope="rowgroup" rowSpan={2}>
        打分与拓扑
      </th>
      <td>
        <code>binpack</code>
      </td>
      <td>
        装箱策略：尽量凑满同一台机器减少碎片，为大任务留出整机{" "}
        <Cite id="volcano-binpack" />
      </td>
    </tr>
    <tr>
      <td>
        <code>network-topology-aware</code>
      </td>
      <td>
        按层级网络域对象 <code>HyperNode</code>
        （抽象机柜或交换机层级）把同一训练任务的 Pod 聚拢放置，减少跨交换机通信{" "}
        <Cite id="volcano-network-topology" />
      </td>
    </tr>
    <tr>
      <th scope="row">组级约束</th>
      <td>
        <code>gang</code>
      </td>
      <td>
        保证多机多卡任务“同进同退”：人齐了一起开工，避免单周期部分占位死锁
      </td>
    </tr>
  </tbody>
</table>

> 注：`proportion`（默认）与 `capacity` 互斥 <Cite id="volcano-queue-mgmt" />；`capacity`、`fairshare`、`deviceshare`、`binpack`、`network-topology-aware` 均为非默认启用，跨队列回收与运行期抢占分别依赖非默认 `reclaim` / `preempt` action。

### 4. 关键步骤内部流程：`allocate` 与 `Statement` 事务

在 `allocate` 阶段，Volcano 用 **`Statement`** 临时账本（类似数据库的 `try - commit - rollback`）避免单周期快照内的部分占位落账 <Cite id="volcano-allocate-statement" />：

```mermaid title="Volcano allocate 阶段与 Statement 事务流程" caption="图 4：先在单周期快照内逐个 Task 试分配，全部满足约束再整体提交，否则整组回滚。"
flowchart TB
    PickQ["选 Queue（QueueOrder）<br/>proportion / capacity"] --> PickJ["选 Job（JobOrder）<br/>priority / drf / fairshare"]
    PickJ --> OpenStmt["为该 Job 开启 Statement（临时账本）"]
    OpenStmt --> PickT["选 Task（TaskOrder）<br/>priority"]
    PickT --> Filter["节点过滤（Predicate）<br/>predicates / deviceshare"]
    Filter -->|有可行节点| Score["节点打分（NodeOrder）<br/>binpack / network-topology-aware"]
    Filter -->|无可行节点| Check{"JobReady 校验<br/>gang / 配额 / HyperNode 拓扑"}
    Score --> StmtAlloc["stmt.Allocate() 记入临时账本"]
    StmtAlloc -->|Job 内还有未分配 Task| PickT
    StmtAlloc -->|Task 尝试完毕| Check
    Check -->|满足| Commit["stmt.Commit() 确认分配"]
    Check -->|不满足| Discard["stmt.Discard() 整组回滚"]
```

每个被选中的 `Job` 先在 `Statement` 中逐个 `Task` 试分配，全部尝试完毕后再统一校验 `gang`、配额与 `HyperNode` 拓扑约束：满足才 `stmt.Commit()` 落账并下发 Binding，否则 `stmt.Discard()` 整组回滚。提交 Binding 后的运行时故障仍由控制器策略与数据面处理。

---

回到开头的分析顺序：判断要不要引入 Volcano 这类调度层接管方案，先看业务负载是否真要求整组协同、拓扑感知与抢占联动。若核心痛点仅是多租户配额排队，留在准入层控制（如 Kueue）往往改造代价更小；只有当放置与配额必须在同一周期联合决策时，才值得承受维护独立调度层的复杂度。
````

---

## [提案｜未应用] 终稿修订提案（zh-v7：响应 4 条行内批注）

> **状态**：未应用提案（遵守仓库 Agent authoring boundary，未修改 `zh.mdx` / `flow.md` / `references.bib`）。本提案逐项落实 4 条行内批注：
>
> 1. 表 1 删除“多机大模型推理例外”，拆分为 `在线推理（单机）` 与 `在线推理（多机并行）` 两行（共 5 行）；
> 2. 在 `### 2. 分层边界` 新增三层整体架构图（图 1，后续顺延为图 2–5），标出 `kube-scheduler` 的位置及 Kueue（准入层控制 suspend）与 Volcano（调度层接管调度）切入点；
> 3. 表 3 全部 10 个插件描述改为具体场景化痛点说明（保留 5 类决策链分组）；
> 4. 删除文末 `---` 与 `回到开头的分析顺序：...` 段落。
>
> **预检结果**：
>
> - `articleSchema`: **PASS**（`type: argument`）
> - `TLDR`: **PASS**（`98 / 120` 语义单位）
> - `validateCitations`: **PASS**（`23 / 27` 命中，`0` 未定义）
> - 字符长度：`9341 / 18000`；正文一级标题 `#`: 无
> - `renderMermaidSvg` + Playwright 实测截图：**5 / 5** 全部通过；新图 1（`442×757`）在桌面 `740px` 与移动 `390px` 下均 **`0` 溢出**，对称整齐、无重叠、无断线

````mdx
---
title: "原生 kube-scheduler 为何不适合 GPU 批调度：以 Volcano 为例拆解调度层接管"
description: "原生 kube-scheduler 的独立 Pod 假设难以直接应对多卡协同、多租户配额与硬件拓扑约束。本文先拆业务负载与三层职责边界，再以 Volcano 为例拆解调度层接管的核心机制。"
type: argument
slug: gpu-cluster-scheduler
lang: zh
status: draft
date: "2026-12-07"
tags: [GPU, Kubernetes, Scheduling, Volcano, Kueue]
---

import { TLDR } from "@/components/blog/tldr";

<TLDR>

- 分析 GPU 调度：**先拆业务负载约束，再按业务语义、K8s 控制面与 K8s 数据面分层**。
- 原生 `kube-scheduler` 默认按单 Pod 独立调度，缺少组级协同、多租户配额与硬件拓扑联合判断。
- 社区分出准入层控制（如 **Kueue**）与调度层接管（如 **Volcano**）两条路线；下文以 Volcano 为例拆解调度层机制。

</TLDR>

Kubernetes 原生调度器（`kube-scheduler`）是为无状态微服务设计的，它默认每个 Pod 相互独立、找到合适节点即可启动。但在多卡协同训练、硬件拓扑约束和多租户共享同时出现的 GPU 集群里，这套假设明显不够用。

## 一、分析方法论：先看业务负载，再分层

直接对比各路调度器的插件列表很容易迷失在细节里。更清晰的顺序是先拆业务负载的硬约束，再把职责划到三层，看清每个组件究竟补哪一块。

### 1. 业务负载与约束

不同 AI 负载的目标差异很大；其中多卡任务常需要整组同时启动，即 **Gang 调度**。先从四个维度梳理约束：

| 负载类型                 | 核心业务目标           | 协同粒度（Gang）                    | 拓扑敏感度                    | 中断与恢复                                  | 多租户诉求               |
| :----------------------- | :--------------------- | :---------------------------------- | :---------------------------- | :------------------------------------------ | :----------------------- |
| **训练**                 | 完成时间、有效吞吐     | 多卡/多节点，通常要求整组同时可放置 | 高：同机互联或同机柜/交换机域 | 中至高容忍：可 checkpoint（检查点）与被抢占 | 高：需配额、借用与回收   |
| **在线推理（单机）**     | 延迟、高可用、发布稳定 | 单 Pod 或副本集独立扩缩             | 低：单机内完成，无需跨机亲和  | 低容忍：要求高可用、少中断                  | 中：常需预留保底容量     |
| **在线推理（多机并行）** | 延迟、吞吐、高可用     | 多卡/多节点，需整组协同启动         | 高：对机内/跨机互联拓扑敏感   | 低容忍：不可随意抢占，需平滑切换            | 高：常需独占保底配额     |
| **离线推理**             | 吞吐、成本             | 多为独立批量任务                    | 低至中：对跨机通信不敏感      | 高容忍：可排队、可重试、适合低优先级抢占    | 高：适合消费闲置借用配额 |
| **开发测试**             | 交互性、启动速度、隔离 | 单卡或切分共享                      | 低：优先隔离与快速启动        | 中容忍：可随时中断重建                      | 中：需防单个团队长期占用 |

仅从约束就能看出冲突：保留整机和同交换机域给多卡训练会容忍短期碎片空闲，而追求离线推理吞吐或开发交互速度则倾向尽早填满零碎空闲资源。

### 2. 分层边界：业务语义、K8s 控制面、K8s 数据面

按常见系统的归属，GPU 集群调度可一眼划成三层：

| 层级                       | 常见系统 / 组件                                           | 核心职责                                                                 |
| :------------------------- | :-------------------------------------------------------- | :----------------------------------------------------------------------- |
| **业务语义**               | 训练平台（Kubeflow / Ray / 自研平台）、推理网关           | 定义服务等级目标（SLO）、优先级与团队配额，把业务任务翻译成 K8s 作业对象 |
| **K8s 控制面（本文聚焦）** | `kube-scheduler`、Kueue、Volcano                          | 决定作业能不能准入、按什么顺序跑、放哪台机、资源不够时抢占谁             |
| **K8s 数据面**             | `kubelet`、Device Plugin / MIG 切分、NCCL 通信、DCGM 监控 | 负责节点侧设备挂载与切分、多卡通信和健康遥测，把分配决定变成真实算力     |

```mermaid title="原生 Kubernetes GPU 集群调度三层架构" caption="图 1：原生 Kubernetes 三层架构，以及数据面向上报卡、控制面绑定、节点侧挂载运行的完整闭环。"
flowchart TB
    subgraph L1["业务语义"]
        Plat["训练 / 推理平台<br/>(Kubeflow / Ray / 网关)"]
    end

    subgraph L2["K8s 控制面（本文聚焦）"]
        API["API Server<br/>(状态中心)"]
        JC["Job Controller<br/>(监听 Job / 创建 Pod)"]
        KS["kube-scheduler<br/>(选节点 / 写 Binding)"]
    end

    subgraph L3["K8s 数据面（节点侧）"]
        KL["kubelet"]
        DP["Device Plugin / 驱动<br/>(发现卡 / MIG 切分 / 分配参数)"]
        Pod["容器运行时 & 业务 Pod<br/>(挂载 GPU / NCCL 通信)"]
    end

    Plat -->|提交 Job| API
    API -->|watch Job| JC
    JC -->|创建 Pod| API
    API -->|watch Pod| KS
    KS -->|写入 Binding| API
    DP -->|注册卡与分配参数| KL
    KL -->|上报节点 GPU 容量| API
    API -->|watch 本节点 Pod| KL
    KL -->|拉起容器并挂载 GPU| Pod
```

本文聚焦中间的 **K8s 控制面**——先看原生 `kube-scheduler` 为什么兜不住上一节的负载约束。

## 二、原生 `kube-scheduler` 差在哪里？

在 **K8s 控制面**这一层，原生 `kube-scheduler` 每次只从队列取出单个 Pod，串行过滤、打分后异步绑定到节点 <Cite id="k8s-schedule-one" /> <Cite id="k8s-scheduling-algorithm" />：

```mermaid title="原生 kube-scheduler 单 Pod 调度流程" caption="图 2：原生调度器每次只取单个 Pod 过滤、打分并绑定；放不下时仅在单节点触发抢占。"
flowchart LR
    Q["待调度队列<br/>(单个 Pod)"] --> F["过滤节点<br/>(Filter)"]
    F -->|有可行节点| S["节点打分<br/>(Score)"]
    S --> B["绑定节点<br/>(Bind)"]
    F -->|无可行节点| P["单节点抢占<br/>(PostFilter)"]
    P --> Q
```

这套机制适合微服务，但在 GPU 集群面前存在结构性短板：

| 业务负载约束（对应第一章） | 原生 `kube-scheduler` 现状（默认路径）                                | 在 GPU 集群里的具体缺口                                           |
| :------------------------- | :-------------------------------------------------------------------- | :---------------------------------------------------------------- |
| **协同粒度（Gang）**       | 默认逐 Pod 独立调度（原生组级扩展仍非默认）<Cite id="k8s-was-blog" /> | 多卡任务容易先占部分卡却凑不齐整组，引发部分占位死锁              |
| **拓扑敏感度**             | 默认只看节点级资源与基础约束 <Cite id="k8s-dra" />                    | 数据面暴露的卡型、切分与机内/跨机互联拓扑，控制面默认无法联合感知 |
| **中断与恢复**             | 默认仅做单节点、Pod 级抢占 <Cite id="k8s-pod-preemption" />           | 无法把多卡作业当作整体做跨节点抢占，也缺少作业级释放确认          |
| **多租户诉求**             | 单一内部队列，缺乏跨团队配额与借用 <Cite id="k8s-scheduling-queue" /> | 无法把业务语义层的团队额度、闲时借用和公平排序落到调度决策        |

为了补齐这些缺口，社区演化出两条主流路线：

- **准入层控制（如 Kueue）**：不替换 `kube-scheduler`，在 Pod 创建前先暂停作业、完成多租户配额预留后再放行，后续节点绑定仍交由原生调度器完成 <Cite id="kueue-overview" /> <Cite id="kueue-admission" />。
- **调度层接管（如 Volcano）**：引入独立的批调度器，把配额、整组调度、拓扑放置与抢占放进同一调度周期协同决策。

下文以 **Volcano** 为例，拆解调度层接管的架构与核心机制。

## 三、调度层接管：以 Volcano 为例

### 1. 整体架构与组件作用

为了让多卡任务的多个 Pod 作为一个整体参与调度，Volcano 引入了 **`PodGroup`**（成组调度的 Pod 集合），并通过 `schedulerName: volcano` 与原生 `kube-scheduler` 并存分流 <Cite id="volcano-architecture" />：

```mermaid title="Volcano 控制面与 Kubernetes 组件协作架构" caption="图 3：VolcanoJob 调度路径；原生 Job 仍由 kube-controller-manager 创建 Pod。"
flowchart TB
    User["用户 / 作业提交"] -->|提交 VolcanoJob| API["API Server<br/>(VolcanoJob / PodGroup / Queue / Pod)"]

    subgraph Volcano 控制面
        VA["volcano-admission<br/>(Webhook 校验 / 默认值注入)"]
        VC["volcano-controller-manager<br/>(Job / PodGroup / Queue Controller)"]
        VS["volcano-scheduler<br/>(Session / Action / Plugin)"]
    end

    API <-->|Webhook 校验/注入| VA
    API -->|watch| VC
    VC -->|创建 PodGroup 与 Pod| API
    API -->|watch| VS
    VS -->|推进状态 / 写 Binding| API
    API -->|watch| KL["kubelet / 容器运行时"]
```

- `volcano-admission` 由 API Server 通过 Webhook 回调触发，补齐默认队列和 `schedulerName` 并做基础校验。
- `volcano-controller-manager` 负责把 `VolcanoJob` 展开为 `PodGroup` 与多角色 `Pod`（等 `PodGroup` 通过调度器准入后再创建 Pod），同时维护队列状态与失败后的重启/终止策略 <Cite id="volcano-job-podgroup" />。

### 2. 粗粒度调度流程与核心概念

每个调度周期按配置的 `Action` 顺序推进，默认仅为 `enqueue, allocate, backfill` <Cite id="volcano-scheduler-cycle" />：

```mermaid title="Volcano 单周期 Session 与 Action 流水线" caption="图 4：默认执行 enqueue → allocate → backfill；preempt / reclaim 需显式启用。"
flowchart LR
    Cache["Cache 快照<br/>(Session)"] --> Enq["1. enqueue<br/>入队过滤（默认）"]
    Enq --> Alloc["2. allocate<br/>主分配循环（默认）"]
    Alloc -->|整组提交| Bind["Binding<br/>写入 API Server"]
    Alloc --> BF["3. backfill<br/>无请求任务回填（默认）"]
    BF --> Bind
    Alloc -.->|非默认| PR["preempt / reclaim<br/>抢占与回收"]
    PR -.->|驱逐等待释放| Cache
```

流程中涉及三个核心概念：

- **`Session`**：周期开始时拉取 Node、Pod、PodGroup、Queue 内存快照，本周期所有试分配与回滚都在快照上完成。
- **`Action`**：决定“按什么顺序做什么”：
  - `enqueue`：准入过滤，检查作业资源门槛并推进 `PodGroup` 离开等待态（与抢占/回收存在配置冲突）<Cite id="volcano-actions-doc" />；
  - `allocate`：主分配循环，为待调度作业挑选节点；
  - `preempt / reclaim`（非默认）：资源不足时触发同队列低优先级**抢占**或跨队列**回收**借用资源 <Cite id="volcano-preempt-reclaim" /> <Cite id="volcano-reclaim" />；
  - `backfill`：把无需申请普通资源或动态设备的任务回填到节点缝隙中 <Cite id="volcano-backfill" />。
- **`Plugin`**：决定“每一步具体怎么判”，挂载在各 `Action` 的扩展点上按需插拔。

### 3. 核心 Plugin 一览

按单次分配的决策顺序，Volcano 围绕 GPU 批调度的核心插件可分为五类 <Cite id="volcano-scheduler-cycle" />：

<table>
  <thead>
    <tr>
      <th>决策环节</th>
      <th>插件</th>
      <th>解决什么问题（业务视角）</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <th scope="rowgroup" rowSpan={2}>
        队列配额
      </th>
      <td>
        <code>proportion</code>
      </td>
      <td>
        团队 A 算力闲置时，让团队 B 先借卡跑离线任务；A
        提交新任务后再按权重拿回份额
      </td>
    </tr>
    <tr>
      <td>
        <code>capacity</code>
      </td>
      <td>
        核心训练团队必须保底 32 卡不被饿死，同时给实验队列设 64
        卡上限防吃光集群（支持动态设备配额）
        <Cite id="volcano-dra-quota" />
      </td>
    </tr>
    <tr>
      <th scope="rowgroup" rowSpan={3}>
        作业排序
      </th>
      <td>
        <code>priority</code>
      </td>
      <td>线上模型紧急微调或高优评测插队先跑，低优离线任务靠后等待</td>
    </tr>
    <tr>
      <td>
        <code>drf</code>
      </td>
      <td>
        某业务把节点 CPU 吃满导致同机空闲 GPU
        用不出去时，按多维主导资源占比算公平总账
      </td>
    </tr>
    <tr>
      <td>
        <code>fairshare</code>
      </td>
      <td>
        某团队昨天刚占满整池跑完大任务，今天排队时让近期用卡少的团队优先拿到资源{" "}
        <Cite id="volcano-fairshare" />
      </td>
    </tr>
    <tr>
      <th scope="rowgroup" rowSpan={2}>
        过滤与设备
      </th>
      <td>
        <code>predicates</code>
      </td>
      <td>
        自动剔除卡型不对、显存/内存不够、带专用污点或不满足 DRA
        动态设备要求的节点 <Cite id="volcano-how-to-enable-dra" />
      </td>
    </tr>
    <tr>
      <td>
        <code>deviceshare</code>
      </td>
      <td>
        开发调试或小模型推理用不满整张大卡时，单卡切分（软件 vGPU / 动态
        MIG）共享给多个任务 <Cite id="volcano-deviceshare" />
      </td>
    </tr>
    <tr>
      <th scope="rowgroup" rowSpan={2}>
        打分与拓扑
      </th>
      <td>
        <code>binpack</code>
      </td>
      <td>
        避免把零散 1 卡小任务撒到每台 8
        卡机上打碎整机，尽量凑满同一台机给多卡训练留出整机{" "}
        <Cite id="volcano-binpack" />
      </td>
    </tr>
    <tr>
      <td>
        <code>network-topology-aware</code>
      </td>
      <td>
        16 卡训练尽量落进同一 <code>HyperNode</code>
        （机柜或交换机层级域），避免跨交换机通信拖慢训练步速{" "}
        <Cite id="volcano-network-topology" />
      </td>
    </tr>
    <tr>
      <th scope="row">组级约束</th>
      <td>
        <code>gang</code>
      </td>
      <td>
        集群只剩 12 卡时让 16 卡训练整组原地等待，避免先占 12
        卡卡死自己、又挡住别的 8 卡任务
      </td>
    </tr>
  </tbody>
</table>

> 注：`proportion`（默认）与 `capacity` 互斥 <Cite id="volcano-queue-mgmt" />；`capacity`、`fairshare`、`deviceshare`、`binpack`、`network-topology-aware` 均为非默认启用，跨队列回收与运行期抢占分别依赖非默认 `reclaim` / `preempt` action。

### 4. 插件如何协同：一次 `allocate` 分配全流程

前面拆了流水线和五类插件，下面把它们串进最核心的 `allocate` 主分配阶段，看一个多卡任务如何依次经过五类插件完成整组分配 <Cite id="volcano-allocate-statement" />：

```mermaid title="Volcano allocate 阶段五类插件协同流程" caption="图 5：一次 allocate 中五类插件按顺序接力；先在临时账本试分配，全部 Task 过整组校验才提交绑定。"
flowchart TB
    S1["1. 队列配额（QueueOrder）<br/>proportion / capacity"] --> S2["2. 作业排序（JobOrder / TaskOrder）<br/>priority / drf / fairshare"]
    S2 --> S3["3. 过滤与设备（Predicate）<br/>predicates / deviceshare"]
    S3 -->|有可行节点| S4["4. 打分与拓扑（NodeOrder）<br/>binpack / network-topology-aware"]
    S3 -->|无可行节点| S5{"5. 组级约束（JobReady）<br/>gang / 配额 / HyperNode 拓扑"}
    S4 --> Temp["记入临时试分配账本"]
    Temp -->|Job 内还有未分配 Task| S3
    Temp -->|全部 Task 尝试完毕| S5
    S5 -->|满足| Commit["统一提交并写入 Binding"]
    S5 -->|不满足| Discard["整组回滚（释放临时占位）"]
```

整个分配按“选队列 → 选作业与 Task → 逐个过滤与打分 → 整组校验”串联五类插件。为避免前几个 Task 占卡、后面凑不齐导致死锁，Volcano 借助临时账本（`Statement`）先在当前快照内试分配，全部满足 `gang` 与拓扑约束才统一提交绑定，否则整组回滚；绑定后的运行时故障仍由控制器策略与数据面处理。
````

---

## [提案｜未应用] 终稿增补提案（zh-v8：补第四章业务负载到 Volcano 配置映射）

状态：**未应用**（待作者明确授权 `可以 apply 到 content/blog/gpu-cluster-scheduler/zh.mdx` 后写入正文）。

完整未应用增补文件：[zh-v8.mdx](file:///home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v8.mdx)

增补说明：

- 在 `zh-v7.mdx` 末尾（不改前 243 行）新增第四章 `## 四、回到业务负载：不同场景如何组合 Volcano 配置`，行序与第一章表 1 完全一致（训练 / 在线推理（单机） / 在线推理（多机并行） / 离线推理 / 开发测试）。
- 明确说明同一 Volcano 调度器实例共享一套 `actions` 与 `plugins` 配置，不同负载靠 `schedulerName` 分流及队列、优先级、作业字段叠加生效。
- 核验修正细节：
  - `离线推理` 的 `preempt` / `reclaim` 写明是资源紧张时靠集群启用机制回收，避免误读为低优离线任务去抢占他人；
  - `开发测试` 的 `backfill` 注明仅回填无资源请求任务（对应源码 `volcano-backfill`）；
  - 三条边界覆盖 `proportion` 与 `capacity` 互斥、`enqueue` 与 `preempt` / `reclaim` 配置冲突、按 `schedulerName` 分流。

拟追加正文：

```markdown
## 四、回到业务负载：不同场景如何组合 Volcano 配置

同一 Volcano 调度器实例共享一套 `actions` 与 `plugins` 配置；不同负载通过 `schedulerName` 分流，并借助队列、优先级和作业字段（如 `minAvailable`、`networkTopology`）叠加生效。把第一章的五类业务负载映射回第三章的机制，各自依赖的组合如下：

| 负载类型（对应第一章）   | 调度器分流            | 依赖的 `Action` / `Plugin` 组合                                                                                                                                                                | 组合意图                                                                                                        |
| :----------------------- | :-------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------- |
| **训练**                 | Volcano               | `Action`：`enqueue`、`allocate`（跨队回收再启 `reclaim`）<br/>`Plugin`：`capacity`（或 `proportion`）+ `priority` / `fairshare` + `predicates` + `binpack` + `network-topology-aware` + `gang` | `gang` 防部分占位死锁，`binpack` 留整机，`network-topology-aware` 聚拢同 `HyperNode`；需要硬保底时选 `capacity` |
| **在线推理（单机）**     | 原生 `kube-scheduler` | 保持默认 `schedulerName`                                                                                                                                                                       | 单 Pod 独立扩缩、无 Gang 与跨机拓扑诉求，分流可降低控制面侵入与发布风险                                         |
| **在线推理（多机并行）** | Volcano               | `Action`：`enqueue`、`allocate`<br/>`Plugin`：`capacity` + `priority`（高优）+ `predicates` + `network-topology-aware` + `gang`                                                                | 同样需要整组启动与拓扑亲和，靠高优先级与保底额度降低被中断风险                                                  |
| **离线推理**             | Volcano               | `Action`：`enqueue`、`allocate`（资源紧张时靠集群启用的 `preempt` / `reclaim` 回收）<br/>`Plugin`：`proportion`（或 `capacity` 借用）+ `priority`（低优）+ `drf` + `predicates` + `binpack`    | 放进低优、可回收队列消费闲置借用配额；`drf` 避免单维资源吃满卡住同机任务                                        |
| **开发测试**             | 按需走 Volcano        | `Action`：默认 `enqueue`、`allocate`（`backfill` 仅回填无资源请求任务）<br/>`Plugin`：`capacity`（设上限）+ `predicates` + `deviceshare` + `binpack`                                           | `deviceshare` 支持单卡切分共享，`capacity` 限制上限防长期占卡，`binpack` 避免打碎整机                           |

落地配置时有三条关键边界需要注意：

- **`proportion` 与 `capacity` 互斥**：二选一；偏权重弹性借用选 `proportion`，需要硬保底、硬上限或层级队列则必须切到 `capacity` <Cite id="volcano-queue-mgmt" />。
- **`enqueue` 与 `preempt` / `reclaim` 存在配置冲突**：默认只启 `enqueue`、`allocate`、`backfill`；一旦引入抢占或跨队列回收，必须结合业务策略核对 `enqueue` 门控与 `Action` 顺序，不能直接全开 <Cite id="volcano-actions-doc" /> <Cite id="volcano-reclaim" /> <Cite id="volcano-preempt-reclaim" />。
- **按 `schedulerName` 分流而非一刀切**：让 Volcano 专注多卡协同与批队列负载，单机在线推理留在原生 `kube-scheduler`，能有效控制升级与故障影响面。
```

---

## [提案｜未应用] 终稿更新提案（zh-v9：合并表 1 在线推理行 + 统一 Volcano 插件配置第四章）

状态：**未应用**（待作者明确授权 `可以 apply 到 content/blog/gpu-cluster-scheduler/zh.mdx` 后写入正文）。

完整未应用提案文件：[zh-v9.mdx](file:///home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v9.mdx)

变更说明（基于 `zh-v7.mdx`，取代 `zh-v8`）：

1. **第一章表 1**：合并 `在线推理（单机）` 与 `在线推理（多机并行）` 为一行 **`在线推理`**，仅在存在差异的三列（协同粒度、拓扑敏感度、多租户诉求）内用 `<br/>` 分点说明。
2. **新增第四章**：改为围绕**统一单套 `volcano-scheduler`** 的插件配置基座展开，不再拆分 `kube-scheduler` 也不展开 `Action`，先列出五类共享插件基座，再用表格映射四类负载的队列与作业侧配置，最后附三条边界说明。

拟替换表 1 行：

```markdown
| **在线推理** | 延迟、吞吐、高可用、发布稳定 | 单机：单 Pod 或副本集独立扩缩<br/>多机并行：多卡/多节点，需整组协同启动 | 单机：低，单机内完成<br/>多机并行：高，对机内/跨机互联拓扑敏感 | 低容忍：要求高可用、不可随意抢占，需平滑切换 | 单机：中，常需预留保底容量<br/>多机并行：高，常需独占保底配额 |
```

拟追加第四章正文：

```markdown
## 四、回到业务负载：统一 Volcano 下的 Plugin 配置

如果整个 GPU 集群统一交由一套 `volcano-scheduler` 接管，所有负载共用一份全局插件配置，再通过各自的队列、优先级和作业字段触发所需能力。对照第三章的五类插件，混跑集群通常先搭一套共享基座：

- **队列配额**：选 **`capacity`**（而非默认的 `proportion`），同时覆盖保底（`guarantee`）、权益（`deserved`）与上限（`capability`）<Cite id="volcano-queue-mgmt" />；
- **作业排序**：开 **`priority`** + **`drf`**，需要抑制单团队长期占卡时再加 **`fairshare`** <Cite id="volcano-fairshare" />；
- **过滤与设备**：开 **`predicates`**（如需 DRA 再打开其 DRA 开关）+ **`deviceshare`** <Cite id="volcano-how-to-enable-dra" /> <Cite id="volcano-deviceshare" />；
- **打分与拓扑**：开 **`binpack`** + **`network-topology-aware`** <Cite id="volcano-binpack" /> <Cite id="volcano-network-topology" />；
- **组级约束**：开 **`gang`**。

在此基础上，第一章的四类业务负载各自通过队列与作业侧配置“接上”这套插件：

| 负载类型（对应第一章） | 核心生效插件                                                                                           | 队列与作业侧怎么配                                                                                                                                                                                                       | 解决的业务问题                                                                                   |
| :--------------------- | :----------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :----------------------------------------------------------------------------------------------- |
| **训练**               | `capacity`、`priority` / `fairshare`、`predicates`、`binpack`、`network-topology-aware`、`gang`        | 独立队列设 `deserved` 与 `guarantee`（允许闲时借用）；作业配中高优先级、`minAvailable`（或 `PodGroup.minMember`）与 `networkTopology`（`HyperNode` 域）                                                                  | 整组可放置才启动并聚拢到同网络域；`binpack` 为大作业留出整机，团队间按历史用量公平排队           |
| **在线推理**           | `capacity`、`priority`、`predicates`、`binpack`<br/>多机并行额外触发：`network-topology-aware`、`gang` | 高优队列设硬保底 `guarantee`、高 `PriorityClass` 与不可回收（`reclaimable: false`）<br/>单机：按单 Pod 独立调度（不声明多卡 `minAvailable` 与 `networkTopology`）<br/>多机并行：补齐 `minAvailable` 与 `networkTopology` | 靠硬保底与高优先级守住线上可用性；单机只走基础过滤与紧致装箱，多机并行自动获得整组启动与拓扑亲和 |
| **离线推理**           | `capacity`、`priority`、`drf`、`predicates`、`binpack`                                                 | 低优队列设低/零 `guarantee` 与可回收（`reclaimable: true`）；作业挂低 `PriorityClass`，不设强拓扑约束                                                                                                                    | 消费其他队列闲置借用配额；`drf` 防止单维资源吃满卡住同机任务，`binpack` 减少整机碎片             |
| **开发测试**           | `capacity`、`priority`、`predicates`、`deviceshare`、`binpack`                                         | 开发队列设硬上限 `capability`；Pod 按需申请软件 vGPU 或动态 MIG 切分资源，使用中低优先级                                                                                                                                 | `deviceshare` 让小任务共享单卡提效，`capability` 封顶防单个团队长期占卡，`binpack` 避免打碎整机  |

统一配插件时有三条边界需要记牢：

- **`capacity` 与 `proportion` 互斥**：只要集群里同时存在“在线保底”或“开发封顶”需求，就必须统一选 `capacity`；只有全集群全是权重弹性批任务时，才适合沿用更轻量的默认 `proportion` <Cite id="volcano-queue-mgmt" />。
- **全局开启不等于全量加约束**：`deviceshare`、`network-topology-aware` 和 `gang` 都是“全局注册、按作业声明触发”——不申请切分就不切卡，不写 `networkTopology` 就不做 `HyperNode` 约束，单 Pod 任务也不会被 `gang` 拦住，四类负载因此能共用同一套插件基座。
- **排序插件各管各的账**：`priority` 决定业务等级，`drf` 管多维资源占比，`fairshare` 管同队列内历史用量公平——其中 `fairshare` 只影响等待队列排序，不会抢占已经在跑的任务 <Cite id="volcano-fairshare" />。
```

---

## [提案｜未应用] 终稿精简提案（zh-v10：去冗余全开列表，聚焦四类负载差异化配置）

状态：**未应用**（待作者明确授权 `可以 apply 到 content/blog/gpu-cluster-scheduler/zh.mdx` 后写入正文）。

完整未应用提案文件：[zh-v10.mdx](file:///home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v10.mdx)

变更说明（基于 `zh-v7.mdx`，保留 `zh-v9` 表 1 合并行，取代 `zh-v9` 第四章）：

- 去掉“五类共享基座插件清单”（避免看起来像全部开启），改为点明“按需启用、无需全开”。
- 表格去掉重复罗列的“核心生效插件”列，换成 **`策略重点 | 队列与优先级配置 | 作业声明与关键插件`**，直说四类负载怎么区分配置。
- 底部边界压缩为两条：`capacity` 与 `proportion` 互斥；插件按需启用、声明即生效（且 `fairshare` 不抢占运行中任务）。

拟追加第四章正文：

```markdown
## 四、回到业务负载：统一 Volcano 下的差异化配置

如果整个 GPU 集群统一走一套 `volcano-scheduler`，集群级只需启用实际需要的插件（混跑场景通常把配额插件切到 `capacity`，再按业务需要打开拓扑、共享或历史公平插件），无需全开。真正让四类负载走出不同策略的，是**队列参数、优先级与作业侧声明**的差异化配置：

| 负载类型（对应第一章） | 策略重点                           | 队列与优先级配置                                                                                                | 作业声明与关键插件                                                                                                     |
| :--------------------- | :--------------------------------- | :-------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------- |
| **训练**               | 整组拿齐、拓扑聚拢、团队公平       | `capacity` 队列设 `guarantee` 与 `deserved`（允许闲时借用）；中高 `PriorityClass`；多团队共用队列加 `fairshare` | 声明 `minAvailable`（触发 `gang`）与 `networkTopology`（触发 `network-topology-aware`），配合 `binpack` 留出整机       |
| **在线推理**           | 硬保底、禁回收；单机轻量、多机整组 | `capacity` 独立队列设高 `guarantee` 与 `reclaimable: false`；最高 `PriorityClass`                               | 单机：不配整组与拓扑，按单 Pod 放行（副本分散靠反亲和保高可用）<br/>多机并行：补齐 `minAvailable` 与 `networkTopology` |
| **离线推理**           | 消费闲置借用、随时让路、防单维卡死 | `capacity` 低优队列设低/零 `guarantee` 与 `reclaimable: true`；最低 `PriorityClass`                             | 不设强拓扑，靠 `drf` 平衡多维资源占比、`binpack` 填缝减少整机碎片                                                      |
| **开发测试**           | 封顶防占卡、单卡共享、不打碎整机   | `capacity` 开发队列设硬上限 `capability`；中低 `PriorityClass`                                                  | Pod 申请软件 vGPU 或动态 MIG（触发 `deviceshare`），靠 `binpack` 集中到少数节点                                        |

落地时只需注意两条边界：

- **`capacity` 与 `proportion` 互斥**：混跑集群只要同时需要“在线保底（`guarantee`）”或“开发封顶（`capability`）”，就统一选 `capacity`；仅在全集群全是权重弹性批任务时沿用默认 `proportion` <Cite id="volcano-queue-mgmt" />。
- **插件按需启用、声明即生效**：`deviceshare`、`network-topology-aware`、`gang` 都只对做了对应声明的作业生效，不声明不会产生额外限制；另外 `fairshare` 只影响等待队列排序，不会抢占已经在跑的任务 <Cite id="volcano-fairshare" />。
```

---

## [提案｜未应用] 终稿混部提案（zh-v11：四类负载同集群混部配置）

状态：**未应用**（待作者明确授权 `可以 apply 到 content/blog/gpu-cluster-scheduler/zh.mdx` 后写入正文）。

完整未应用提案文件：[zh-v11.mdx](file:///home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v11.mdx)

变更说明（基于 `zh-v7.mdx`，保留 `zh-v9`/`zh-v10` 表 1 合并行，取代 `zh-v10` 第四章）：

- 在 `references.bib` 补充 `volcano-nodegroup`（来源：`research/volcano/sources.md` S17，无 `\_` 转义）。
- 第四章围绕“四类负载同集群混部”的四组矛盾组织：队列层（保底/借用/封顶）、资源池层（`nodegroup` 或标签/污点节点池隔离与借用）、放置层（`binpack` 留整机 vs 在线反亲和打散）、作业层（声明即触发），再用表格映射四类负载的具体配置。
- 边界提示明确：`fairshare` 不抢占运行中任务；本文“混部”指同集群同调度器共享，而非把在线推理与训练塞进同一张 GPU 卡。

拟追加第四章正文：

```markdown
## 四、回到业务负载：四类负载同集群混部怎么配 Volcano

第一章末尾提到四类负载的约束天然冲突——训练要整机与高速互联，在线推理要保底与高可用，离线推理要吃闲置，开发测试要共享与隔离。如果整个 GPU 集群统一走一套 `volcano-scheduler` 做**四类负载混部**，无需把所有插件一股脑全开，核心是围绕四组混部矛盾做差异化配置：

1. **保底、借用与封顶（队列层）**：配额插件用 `capacity` 替代默认 `proportion`（二者互斥）<Cite id="volcano-queue-mgmt" />，用不同队列的 `guarantee`（保底）、`deserved`（权益）、`capability`（上限）与 `reclaimable`（是否可回收）拆清资源归属。
2. **节点池隔离与借用（资源池层）**：混部不是所有节点一锅炖——可用 `nodegroup` 插件（将队列与节点组做亲和/反亲和绑定）<Cite id="volcano-nodegroup" /> 或节点标签/污点划分节点池，把高速互联 8 卡池优先留给训练与多机推理、切分池留给开发，再让离线推理借用空闲节点。
3. **装箱留整机 vs 在线打散（放置层）**：打分侧用 `binpack` 把零散的离线和开发任务塞向少数节点、给多卡任务留整机；单机在线推理则靠 Kubernetes 副本反亲和约束（`predicates` 过滤）强制分散到不同节点，避免被装箱聚到同一台故障域。
4. **按作业声明触发专属能力（作业层）**：`gang`、`network-topology-aware`、`deviceshare` 均只在作业显式声明时生效，未声明的负载不受额外限制。

把这四层落到第一章的四类负载，对应配置如下：

| 负载类型（对应第一章） | 混部角色与策略                     | 队列与节点池配置                                                                                                              | 作业侧声明与关键插件                                                                                          |
| :--------------------- | :--------------------------------- | :---------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------ |
| **训练**               | 整组拿齐、拓扑聚拢、团队公平       | `capacity` 队列设 `guarantee` + `deserved`（可借用），中高 `PriorityClass`，多团队共用加 `fairshare`；亲和高速互联 8 卡节点池 | 声明 `minAvailable`（`gang`）与 `networkTopology`（`network-topology-aware`），靠 `binpack` 留出整机          |
| **在线推理**           | 硬保底、禁回收；单机打散、多机整组 | 独立队列设高 `guarantee` + `reclaimable: false`，最高 `PriorityClass`；固定或优先绑定高可用推理节点池                         | 单机：不配整组与拓扑，靠 Pod 反亲和跨节点打散<br/>多机并行：补齐 `minAvailable`（`gang`）与 `networkTopology` |
| **离线推理**           | 吃闲置借用、随时让路、防单维卡死   | 低优队列设低/零 `guarantee` + `reclaimable: true`，最低 `PriorityClass`；借用训练/推理池空闲节点                              | 不设强拓扑，靠 `drf` 平衡多维资源占比、`binpack` 填缝降碎片                                                   |
| **开发测试**           | 硬封顶防占卡、单卡共享、不打碎整机 | 开发队列设硬上限 `capability`，中低 `PriorityClass`；隔离到共享切分节点池                                                     | Pod 申请软件 vGPU 或动态 MIG（`deviceshare`），靠 `binpack` 集中到少数节点                                    |

> 边界提示：`fairshare` 只调整等待队列内的排序，不会抢占已经在跑的任务 <Cite id="volcano-fairshare" />；这里的“混部”指四类负载共享同一套 GPU 集群与调度器，而非把在线推理与训练硬塞在同一张 GPU 卡上。
```

---

## [提案｜未应用] 终稿混部治理提案（zh-v12：补齐四级作用域、多队列关系与优先级治理边界）

状态：**未应用**（待作者明确授权 `可以 apply 到 content/blog/gpu-cluster-scheduler/zh.mdx` 后写入正文）。

完整未应用提案文件：[zh-v12.mdx](file:///home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v12.mdx)

变更说明（基于 `zh-v7.mdx`，保留表 1 合并行，取代 `zh-v11` 第四章）：

- 在 `references.bib` 补充 `volcano-hierarchical-queue`（来源：`research/volcano/sources.md` S7，标题无转义下划线）。
- 将四级作用域（调度器 → 节点池 → 队列 → 作业）自然收进第四章导语，并据此调整 1–4 序号顺序（先节点池再队列）。
- 在第 2 条顺势说明多队列平级/层级树（`parent`）、闲置借用与跨队回收（`reclaim`）及与同队抢占（`preempt`）的分工。
- 在底部边界中补入“防优先级滥用需由业务语义层注入 + K8s 控制面准入校验与 `ResourceQuota` 限额 + Volcano 先队列后作业兜底”，以及“队列管配额不管安全”。

拟追加第四章正文：

```markdown
## 四、回到业务负载：四类负载同集群混部怎么配 Volcano

第一章末尾提到四类负载的约束天然冲突——训练要整机与高速互联，在线推理要保底与高可用，离线推理要吃闲置，开发测试要共享与隔离。如果整个 GPU 集群统一走一套 `volcano-scheduler` 做**四类负载混部**，无需把插件一股脑全开；配置按**调度器（集群共享）→ 节点池 → 队列 → 作业**四级作用域逐层隔离生效，围绕四组混部矛盾做差异化设置：

1. **节点池隔离与借用（节点池级）**：混部不是所有节点一锅炖——可用 `nodegroup` 插件（将队列与节点组做亲和/反亲和绑定）<Cite id="volcano-nodegroup" /> 或节点标签/污点划分节点池，把高速互联 8 卡池优先留给训练与多机推理、切分池留给开发，再让离线推理借用空闲节点。
2. **保底、借用与多队列关系（队列级）**：配额插件用 `capacity` 替代默认 `proportion`（二者互斥）<Cite id="volcano-queue-mgmt" />，通过 `guarantee`（保底）、`deserved`（权益/回收线）、`capability`（上限）与 `reclaimable`（是否可回收）拆清归属。多个队列既可平级并列，也可通过 `parent` 组成层级树（父队列封顶子队列总和，兄弟队列优先互借）<Cite id="volcano-hierarchical-queue" />；一队闲置的 `deserved` 可借给其他队列，原队列有新任务时再按策略跨队回收（`reclaim`），与同队列内抢占（`preempt`）各司其职。
3. **装箱留整机 vs 在线打散（集群打分 + Pod 过滤）**：调度器全局打分偏向 `binpack`，把零散的离线和开发任务塞向少数节点、给多卡任务留整机；单机在线推理则靠作业侧 Kubernetes 副本反亲和约束（`predicates` 过滤）强制分散到不同节点，避免落入同一故障域。
4. **按作业声明触发专属能力（作业级）**：`gang`、`network-topology-aware`、`deviceshare` 均只在作业显式声明时生效，未声明负载不受额外限制。

把这四级配置落到第一章的四类负载，对应做法如下：

| 负载类型（对应第一章） | 混部角色与策略                     | 队列与节点池配置                                                                                                              | 作业侧声明与关键插件                                                                                          |
| :--------------------- | :--------------------------------- | :---------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------ |
| **训练**               | 整组拿齐、拓扑聚拢、团队公平       | `capacity` 队列设 `guarantee` + `deserved`（可借用），中高 `PriorityClass`，多团队共用加 `fairshare`；亲和高速互联 8 卡节点池 | 声明 `minAvailable`（`gang`）与 `networkTopology`（`network-topology-aware`），靠 `binpack` 留出整机          |
| **在线推理**           | 硬保底、禁回收；单机打散、多机整组 | 独立队列设高 `guarantee` + `reclaimable: false`，最高 `PriorityClass`；固定或优先绑定高可用推理节点池                         | 单机：不配整组与拓扑，靠 Pod 反亲和跨节点打散<br/>多机并行：补齐 `minAvailable`（`gang`）与 `networkTopology` |
| **离线推理**           | 吃闲置借用、随时让路、防单维卡死   | 低优队列设低/零 `guarantee` + `reclaimable: true`，最低 `PriorityClass`；借用训练/推理池空闲节点                              | 不设强拓扑，靠 `drf` 平衡多维资源占比、`binpack` 填缝降碎片                                                   |
| **开发测试**           | 硬封顶防占卡、单卡共享、不打碎整机 | 开发队列设硬上限 `capability`，中低 `PriorityClass`；隔离到共享切分节点池                                                     | Pod 申请软件 vGPU 或动态 MIG（`deviceshare`），靠 `binpack` 集中到少数节点                                    |

落地时还要守住三条治理边界：

- **防优先级滥用不能只靠调度器**：调度器只认字段、不鉴权。生产上通常由**业务语义层**（训练/推理平台）按业务类型自动注入 `Queue` 与 `PriorityClass`；若允许直连集群，则在 **K8s 控制面**配合准入校验与原生 `ResourceQuota` 按优先级限额拦截越权提交 <Cite id="k8s-resource-quotas" />。同时 Volcano 遵循“先选队列、再排作业”，受限队列里的任务就算标成高优也只能在队内插队，冲不破本队列 `capability` 上限，也抢不走高优队列的 `guarantee` 保底。
- **队列管配额不管安全**：`Queue` 只做资源配额隔离，租户权限与可见性隔离仍由 Namespace、RBAC 等机制承担；另注意 `fairshare` 只影响等待队列排序，不会抢占已经在跑的任务 <Cite id="volcano-fairshare" />。
- **明确“混部”的物理边界**：这里的混部指四类负载共享同一套 GPU 集群与调度器，而非把在线推理与训练硬塞在同一张 GPU 卡上。
```

---

## [提案｜未应用] 终稿双表提案（zh-v13：引入四级作用域表，拆分 4.1 作用域与 4.2 负载配置及边界）

状态：**未应用**（待作者明确授权 `可以 apply 到 content/blog/gpu-cluster-scheduler/zh.mdx` 后写入正文）。

完整未应用提案文件：[zh-v13.mdx](file:///home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v13.mdx)

变更说明（基于 `zh-v7.mdx`，保留表 1 合并行，取代 `zh-v12` 第四章）：

- 将 `zh-v12` 的四条编号项替换为 `4.1 四级作用域：配置按什么隔离生效` 表格，清晰列出 `作用域 | 配置载体 | 隔离 / 生效什么`。
- `4.2 四类负载的混部配置与治理边界` 承接四类负载映射表及三条治理边界，与 4.1 无重复。

拟追加第四章正文：

```markdown
## 四、回到业务负载：四类负载同集群混部怎么配 Volcano

第一章末尾提到四类负载的约束天然冲突——训练要整机与高速互联，在线推理要保底与高可用，离线推理要吃闲置，开发测试要共享与隔离。如果整个 GPU 集群统一走一套 `volcano-scheduler` 做**四类负载混部**，无需把插件一股脑全开，关键是理清配置按哪几级作用域隔离生效，再给四类负载落出差异化策略。

### 1. 四级作用域：配置按什么隔离生效

在统一 Volcano 集群里，配置从全局到单个任务按四级作用域逐层生效：

| 作用域                      | 配置载体                                                      | 隔离 / 生效什么                                                                                                                                                                                                                                                           |
| :-------------------------- | :------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **调度器级（集群共享）**    | `volcano-scheduler` ConfigMap                                 | 插件开关（混跑通常用 `capacity` 替代默认 `proportion`，二者互斥 <Cite id="volcano-queue-mgmt" />）与全局打分倾向（如 `binpack` 给多卡任务留整机）；同一套调度器的负载共用，仅当全局策略彻底冲突时再按 `schedulerName` 拆分                                                |
| **节点池级（物理分组）**    | 节点标签 / 污点 + `NodeGroup` <Cite id="volcano-nodegroup" /> | 划分不同硬件池（高速 8 卡池、推理池、切分开发池），通过亲和/反亲和决定哪个队列落在哪些节点，以及空闲池可否借用                                                                                                                                                            |
| **队列级（资源治理）**      | `Queue` CRD（集群级对象）                                     | 隔离配额、保底、上限、可回收性与队列优先级（`guarantee` / `deserved` / `capability` / `reclaimable` / `priority`）；多队列可平级并列或按 `parent` 组成层级树 <Cite id="volcano-hierarchical-queue" />，支持闲置借用与跨队回收（`reclaim`），与同队列抢占（`preempt`）分开 |
| **作业 / Pod 级（单任务）** | `VolcanoJob` / `PodGroup` / `Pod`                             | 指定归属队列，并按需触发 `gang`（`minAvailable`）、`network-topology-aware`（`networkTopology`）、`deviceshare`（vGPU / 动态 MIG）、`PriorityClass` 及单机在线推理的 Pod 反亲和打散                                                                                       |

### 2. 四类负载的混部配置与治理边界

把四级作用域落回第一章的四类业务负载，差异化做法如下：

| 负载类型（对应第一章） | 混部角色与策略                     | 队列与节点池配置                                                                                                              | 作业侧声明与关键插件                                                                                          |
| :--------------------- | :--------------------------------- | :---------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------ |
| **训练**               | 整组拿齐、拓扑聚拢、团队公平       | `capacity` 队列设 `guarantee` + `deserved`（可借用），中高 `PriorityClass`，多团队共用加 `fairshare`；亲和高速互联 8 卡节点池 | 声明 `minAvailable`（`gang`）与 `networkTopology`（`network-topology-aware`），靠 `binpack` 留出整机          |
| **在线推理**           | 硬保底、禁回收；单机打散、多机整组 | 独立队列设高 `guarantee` + `reclaimable: false`，最高 `PriorityClass`；固定或优先绑定高可用推理节点池                         | 单机：不配整组与拓扑，靠 Pod 反亲和跨节点打散<br/>多机并行：补齐 `minAvailable`（`gang`）与 `networkTopology` |
| **离线推理**           | 吃闲置借用、随时让路、防单维卡死   | 低优队列设低/零 `guarantee` + `reclaimable: true`，最低 `PriorityClass`；借用训练/推理池空闲节点                              | 不设强拓扑，靠 `drf` 平衡多维资源占比、`binpack` 填缝降碎片                                                   |
| **开发测试**           | 硬封顶防占卡、单卡共享、不打碎整机 | 开发队列设硬上限 `capability`，中低 `PriorityClass`；隔离到共享切分节点池                                                     | Pod 申请软件 vGPU 或动态 MIG（`deviceshare`），靠 `binpack` 集中到少数节点                                    |

落地时还要守住三条治理边界：

- **队列只做资源配额隔离，不做权限与安全隔离**：限制“谁能往哪个队列提作业、不能越权看别人任务”仍靠 Namespace + RBAC + Admission 策略 + 上层业务平台；另注意 `fairshare` 只影响等待队列排序，不会抢占已经在跑的任务 <Cite id="volcano-fairshare" />。
- **防优先级滥用不能只靠调度器**：调度器只认字段、不鉴权。生产上通常由**业务语义层**（训练/推理平台）按业务类型自动注入 `Queue` 与 `PriorityClass`；若允许直连集群，则在 **K8s 控制面**配合准入校验与原生 `ResourceQuota` 按优先级限额拦截越权提交 <Cite id="k8s-resource-quotas" />。同时 Volcano 遵循“先选队列、再排作业”，受限队列里的任务就算标成高优也只能在队内插队，冲不破本队列 `capability` 上限，也抢不走高优队列的 `guarantee` 保底。
- **明确“混部”的物理边界**：这里的混部指四类负载共享同一套 GPU 集群与调度器，而非把在线推理与训练硬塞在同一张 GPU 卡上。
```

---

## [提案｜未应用] 终稿精简作用域提案（zh-v14：精简 4.1 表格、补充配置责任方与跨队列/队内优先级区分）

状态：**未应用**（待作者明确授权 `可以 apply 到 content/blog/gpu-cluster-scheduler/zh.mdx` 后写入正文）。

完整未应用提案文件：[zh-v14.mdx](file:///home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v14.mdx)

变更说明（基于 `zh-v7.mdx`，保留表 1 合并行，取代 `zh-v13` 第四章）：

- 精简 `4.1` 表格文案，新增 `谁来配` 列明确分工（集群运维/平台 Infra → 集群管理员/算力平台 → 业务平台注入 + 业务方声明）。
- 在 `4.1` 与 `4.2` 统一区分**跨队列优先级**（`Queue`）与**队内优先级**（`PriorityClass`），并收紧底部三条治理边界。

拟追加第四章正文：

```markdown
## 四、回到业务负载：四类负载同集群混部怎么配 Volcano

第一章末尾提到四类负载的约束天然冲突——训练要整机与高速互联，在线推理要保底与高可用，离线推理要吃闲置，开发测试要共享与隔离。如果整个 GPU 集群统一走一套 `volcano-scheduler` 做**四类负载混部**，无需把插件一股脑全开，关键是理清配置按哪几级作用域生效、由谁来配，再给四类负载落出差异化策略。

### 1. 四级作用域：谁来配、按什么隔离生效

在统一 Volcano 集群里，配置从基础设施到单个任务按四级分工、逐层生效：

| 作用域            | 配置载体                                                      | 谁来配                    | 隔离 / 生效什么                                                                                                                                                 |
| :---------------- | :------------------------------------------------------------ | :------------------------ | :-------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **调度器级**      | `volcano-scheduler` ConfigMap                                 | 集群运维 / 平台 Infra     | 插件开关（混跑用 `capacity` 替代默认 `proportion`，二者互斥 <Cite id="volcano-queue-mgmt" />）与全局打分（如 `binpack`）；整套调度器共用                        |
| **节点池级**      | 节点标签 / 污点 + `NodeGroup` <Cite id="volcano-nodegroup" /> | 集群运维 / 平台 Infra     | 划分硬件池（高速 8 卡池、推理池、切分开发池），限制队列落点与空闲池借用                                                                                         |
| **队列级**        | `Queue` CRD                                                   | 集群管理员 / 算力平台     | 管各业务线配额（保底 / 权益 / 上限 / 可回收）与**跨队列优先级**；支持 `parent` 层级树 <Cite id="volcano-hierarchical-queue" />、闲置借用与跨队回收（`reclaim`） |
| **作业 / Pod 级** | `VolcanoJob` / `PodGroup` / `Pod`                             | 业务平台注入 + 业务方声明 | 平台注入归属队列与**队内优先级**（`PriorityClass`）；业务方按需声明 `gang`、拓扑、卡切分或副本反亲和                                                            |

### 2. 四类负载的混部配置与治理边界

把四级配置落回第一章的四类业务负载，差异化做法如下：

| 负载类型（对应第一章） | 混部角色与策略                     | 队列与节点池配置                                                                                              | 作业侧声明与关键插件                                                                                                                   |
| :--------------------- | :--------------------------------- | :------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------------------------------------------- |
| **训练**               | 整组拿齐、拓扑聚拢、团队公平       | 队列设保底 `guarantee` + 权益 `deserved`（可借用）、中高队列优先级，多团队共用加 `fairshare`；亲和高速 8 卡池 | 按任务紧急度配队内 `PriorityClass`；声明 `minAvailable`（`gang`）与 `networkTopology`（`network-topology-aware`），靠 `binpack` 留整机 |
| **在线推理**           | 硬保底、禁回收；单机打散、多机整组 | 独立队列设高 `guarantee`、禁回收（`reclaimable: false`）与最高队列优先级；绑定高可用推理池                    | 单机：不配整组与拓扑，靠 Pod 反亲和跨节点打散<br/>多机并行：补齐 `minAvailable`（`gang`）与 `networkTopology`                          |
| **离线推理**           | 吃闲置借用、随时让路、防单维卡死   | 低优队列设低/零 `guarantee`、可回收（`reclaimable: true`）；借用训练/推理池空闲节点                           | 不设强拓扑，靠 `drf` 平衡多维资源占比、`binpack` 填缝降碎片                                                                            |
| **开发测试**           | 硬封顶防占卡、单卡共享、不打碎整机 | 开发队列设硬上限 `capability`、中低队列优先级；隔离到共享切分池                                               | Pod 申请软件 vGPU 或动态 MIG（`deviceshare`），靠 `binpack` 集中到少数节点                                                             |

落地时还要守住三条治理边界：

- **队列只做资源配额隔离，不做安全隔离**：限制“谁能往哪个队列提作业、不能越权看别人任务”靠 Namespace、RBAC 与 Admission 策略；另注意 `fairshare` 只影响等待队列排序，不会抢占已经在跑的任务 <Cite id="volcano-fairshare" />。
- **防优先级滥用不能只靠调度器**：调度器只认字段、不鉴权。除上表由业务平台统一注入队列与 `PriorityClass` 外，若允许直连集群，还需在 **K8s 控制面**配准入校验与原生 `ResourceQuota` 按优先级限额 <Cite id="k8s-resource-quotas" />；同时 Volcano“先队列、后作业”——低优或封顶队列里的任务就算标成高优也只能在队内插队，冲不破本队列 `capability` 上限，也抢不走高优队列的 `guarantee` 保底。
- **明确“混部”的物理边界**：这里的混部指四类负载共享同一套 GPU 集群与调度器，而非把在线推理与训练硬塞在同一张 GPU 卡上。
```

---

## [提案｜未应用] 角色口径微调（zh-v15：统一为算力平台管理员 / 业务团队管理员 / 业务团队普通用户）

状态：**未应用**（待作者明确授权 `可以 apply 到 content/blog/gpu-cluster-scheduler/zh.mdx` 后写入正文）。

完整未应用提案文件：[zh-v15.mdx](file:///home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v15.mdx)

变更说明（基于 `zh-v14.mdx`，仅调整角色口径）：

- `4.1` 表格 `谁来配` 列与 `4.2` 治理边界第 2 条统一使用三个角色：**算力平台管理员**、**业务团队管理员**、**业务团队普通用户**。

---

## [提案｜未应用] 表格去术语与分点优化（zh-v16）

状态：**未应用**（待作者明确授权 `可以 apply 到 content/blog/gpu-cluster-scheduler/zh.mdx` 后写入正文）。

完整未应用提案文件：[zh-v16.mdx](file:///home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v16.mdx)

变更说明（基于已应用的 `zh.mdx` / `zh-v15`）：

- 去掉第四章表格中的原始 YAML/CRD 字段名（`guarantee` / `deserved` / `capability` / `reclaimable` / `parent` / `minAvailable` / `networkTopology` / `PriorityClass`），改用中文语义 + 第三章核心插件名。
- 为表 1 `在线推理` 分点、表 4.1 与表 4.2 的多要点单元格统一加上 `• ` 分点换行（`<br/>`）。
- 表 4.2 首列表头精简为 `负载类型`。

拟替换第四章正文：

```markdown
## 四、回到业务负载：四类负载同集群混部怎么配 Volcano

第一章末尾提到四类负载的约束天然冲突——训练要整机与高速互联，在线推理要保底与高可用，离线推理要吃闲置，开发测试要共享与隔离。如果整个 GPU 集群统一走一套 `volcano-scheduler` 做**四类负载混部**，无需把插件一股脑全开，关键是理清配置按哪几级作用域生效、由谁来配，再给四类负载落出差异化策略。

### 1. 四级作用域：谁来配、管什么

在统一 Volcano 集群里，配置从基础设施到单个任务按四级分工、逐层生效：

| 作用域       | 配置对象                                                        | 谁来配                                                                | 管什么                                                                                                                                                    |
| :----------- | :-------------------------------------------------------------- | :-------------------------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **调度器级** | 调度器全局配置                                                  | 算力平台管理员                                                        | • 选配额插件：混跑用 `capacity` 替代默认 `proportion`（二者互斥）<Cite id="volcano-queue-mgmt" /><br/>• 定全局打分倾向：如开启 `binpack` 给多卡任务留整机 |
| **节点池级** | 节点标签 / 污点<br/>`NodeGroup` <Cite id="volcano-nodegroup" /> | 算力平台管理员                                                        | • 划分硬件池：高速 8 卡池、推理池、切分开发池<br/>• 限定各队列的落点池及空闲池借用关系                                                                    |
| **队列级**   | 队列（`Queue`）                                                 | • 算力平台管理员（顶层队列）<br/>• 业务团队管理员（子队列）           | • 定配额边界：保底、权益、上限与是否可回收<br/>• 定跨队列优先级，支持父子层级树 <Cite id="volcano-hierarchical-queue" /> 与闲置借还                       |
| **作业级**   | 作业 / Pod                                                      | • 业务团队管理员（定优先级规则）<br/>• 业务团队普通用户（提任务声明） | • 平台按规则注入所属队列与队内作业优先级<br/>• 用户按需声明整组启动、拓扑亲和、单卡切分或副本反亲和                                                       |

### 2. 四类负载的混部配置与治理边界

把四级配置落回第一章的四类业务负载，差异化做法如下：

| 负载类型     | 策略重点                                                 | 队列与节点池怎么配                                                                                                | 作业与插件怎么配                                                                                                              |
| :----------- | :------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------- |
| **训练**     | • 整组拿齐再跑<br/>• 同互联域聚拢<br/>• 团队间公平       | • 设硬保底与权益配额，允许闲时借用<br/>• 队列设中高优先级；多团队共用加 `fairshare`<br/>• 亲和高速互联 8 卡节点池 | • 按任务紧急度配队内优先级<br/>• 声明整组启动（`gang`）与网络拓扑约束（`network-topology-aware`）<br/>• 靠 `binpack` 留出整机 |
| **在线推理** | • 硬保底、禁回收<br/>• 单机高可用打散<br/>• 多机整组协同 | • 独立高优队列，设高保底且禁止跨队回收<br/>• 绑定高可用推理节点池                                                 | • 单机：不设整组与拓扑，靠副本反亲和跨节点打散<br/>• 多机并行：补齐整组启动（`gang`）与网络拓扑约束                           |
| **离线推理** | • 吃闲置借用算力<br/>• 忙时随时让路<br/>• 防单维资源卡死 | • 低优弹性队列，低/零保底且允许回收<br/>• 借用训练或推理池的空闲节点                                              | • 不设强拓扑约束<br/>• 靠 `drf` 平衡多维资源占比<br/>• 靠 `binpack` 填缝降碎片                                                |
| **开发测试** | • 封顶防长期占卡<br/>• 单卡切分共享<br/>• 不打碎大卡整机 | • 开发队列设硬上限、中低优先级<br/>• 隔离到共享切分节点池                                                         | • 按需申请单卡切分（`deviceshare`）<br/>• 靠 `binpack` 集中塞进少数节点                                                       |

落地时还要守住三条治理边界：

- **队列只做资源配额隔离，不做安全隔离**：限制“谁能往哪个队列提作业、不能越权看别人任务”靠命名空间（Namespace）、权限控制（RBAC）与准入校验；另注意 `fairshare` 只影响等待队列排序，不会抢占已经在跑的任务 <Cite id="volcano-fairshare" />。
- **防优先级滥用不能只靠调度器**：调度器只认字段、不鉴权。生产上由**算力平台**按**业务团队管理员**设定的规则自动注入队列与作业优先级，不让**业务团队普通用户**任意手填；若允许直连集群，则在 **K8s 控制面**配合准入校验与原生资源配额（`ResourceQuota`）按优先级限额拦截越权提交 <Cite id="k8s-resource-quotas" />。同时 Volcano 遵循“先选队列、再排作业”——低优或封顶队列里的任务就算标成高优也只能在队内插队，冲不破本队列硬上限，也抢不走高优队列的保底资源。
- **明确“混部”的物理边界**：这里的混部指四类负载共享同一套 GPU 集群与调度器，而非把在线推理与训练硬塞在同一张 GPU 卡上。
```

---

## [提案｜未应用] 精简表 4.2 并新增第四章全景图（zh-v17）

状态：**未应用**（待作者明确授权 `可以 apply 到 content/blog/gpu-cluster-scheduler/zh.mdx` 后写入正文）。

完整未应用提案文件：[zh-v17.mdx](file:///home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v17.mdx)

变更说明（基于 `zh-v16.mdx`，含其表 1 `• ` 分点及第四章去术语分点改动）：

- 表 4.2 删除“不需要设置”的冗余表述（在线推理单机删去「不设整组与拓扑，」、离线推理删去「• 不设强拓扑约束」）。
- 第四章末尾新增 `### 3. 全景示意：多团队共用一套集群` 与图 6，展示团队 A/B（团队管理员 + 普通用户）、算力平台管理员、四级配置与单一物理 GPU 集群的协作关系。
- 将「注入队列与优先级」收进 `S1` 子图标题，去掉两条跨层行内边标签以减少折线拐点（最大顶点数由 8 降至 6，尺寸 `568×707`）。

拟追加小节正文：

````markdown
### 3. 全景示意：多团队共用一套集群

下面用一张图把多团队角色、四级配置与单一物理 GPU 集群的协作关系串起来：

```mermaid title="多团队与平台管理员共用一套 Volcano GPU 集群示意" caption="图 6：多团队混部示意，展示三类角色如何分层配置统一 Volcano 调度器并共享同一物理 GPU 集群（团队与节点池按典型场景简化）。"
flowchart TB
    subgraph S1["1. 作业级（业务团队 · 平台注入队列与队内优先级）"]
        TA["团队 A（训练 / 在线推理）<br/>团队管理员：定队内优先级规则<br/>普通用户：声明 gang / 拓扑 / 反亲和"]
        TB["团队 B（离线推理 / 开发测试）<br/>团队管理员：定队内优先级规则<br/>普通用户：声明单卡切分等诉求"]
    end

    subgraph S2["2. 队列级（层级队列树 · capacity）"]
        RQ["算力平台管理员 · 顶层队列<br/>定团队保底、上限、跨队列优先级与借还"]
        QA["团队 A 子队列（团队 A 管理员）<br/>在线：高保底、禁回收<br/>训练：保底 + 权益可借用"]
        QB["团队 B 子队列（团队 B 管理员）<br/>离线：低优、可回收（借闲置）<br/>开发：硬上限封顶"]
        RQ --> QA
        RQ --> QB
    end

    subgraph S3["3. 调度器级（算力平台管理员统一配置）"]
        VS["统一 volcano-scheduler<br/>全局：capacity 配额 + binpack 装箱<br/>按声明生效：gang / 拓扑 / 切分 / drf / fairshare"]
    end

    subgraph S4["4. 节点池级 · 单一物理 GPU 集群（算力平台管理员划池）"]
        P1["高速 8 卡池<br/>训练 / 多机推理优先<br/>空闲供离线借用"]
        P2["高可用推理池<br/>在线推理保底打散"]
        P3["共享切分池<br/>开发测试单卡切分隔离"]
    end

    TA --> QA
    TB --> QB
    QA --> VS
    QB --> VS
    VS --> P1
    VS --> P2
    VS --> P3
```
````

---

## [提案｜未应用] 图 6 改用 3 个典型业务团队并对齐三层架构（zh-v18）

状态：**未应用**（待作者明确授权 `可以 apply 到 content/blog/gpu-cluster-scheduler/zh.mdx` 后写入正文）。

完整未应用提案文件：[zh-v18.mdx](file:///home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v18.mdx)

变更说明（基于 `zh-v17.mdx`，包含其表 1 `• ` 分点、表 4.1/4.2 去术语分点与表 4.2 冗余删减）：

- `4.1` 导语明确为“按搭建与权限下放顺序分四级生效（从平台管理员搭底座到普通用户提任务）”。
- 图 6 去掉与表 4.1 倒置的 `1/2/3/4` 编号，对齐第一章三层架构（`业务语义` → `K8s 控制面 · 统一 Volcano` → `K8s 数据面 · 单一物理 GPU 集群`），改为 **3 个典型业务团队**（模型研发团队 / 线上推理团队 / 数据与离线团队）水平扩展示意。
- 实测图 6 尺寸 `694×643`（桌面端 `740px` 列 1:1 渲染不缩放），`Q1→RQ` 与 `RQ→VS` 为 2 顶点直线，其余 8 条边均为 4 顶点。

拟追加小节正文：

````markdown
### 3. 全景示意：多团队共用一套集群

下面沿第一章的三层视角，把三类角色的分层配置、作业调度流向与单一物理 GPU 集群串成一张图：

```mermaid title="多业务团队与平台管理员共用一套 Volcano GPU 集群示意" caption="图 6：多团队混部架构示意（以 3 个典型业务团队为例，可按团队数水平扩展）。箭头表示作业调度流向；各框标注对应层级的配置归属。"
flowchart TB
    subgraph BIZ["业务语义 · 典型业务团队（平台按团队管理员规则注入队列与队内优先级）"]
        T1["模型研发团队<br/>管理员：定队内优先级<br/>用户：提训练 / 开发任务"]
        T2["线上推理团队<br/>管理员：定队内优先级<br/>用户：提单机 / 多机推理"]
        T3["数据与离线团队<br/>管理员：定队内优先级<br/>用户：提离线批任务 / 开发"]
    end

    subgraph CTL["K8s 控制面 · 统一 Volcano（队列层级治理 + 全局调度器）"]
        Q1["研发子队列（团队管理员）<br/>训练：保底 + 权益可借用<br/>开发：硬上限封顶"]
        Q2["推理子队列（团队管理员）<br/>在线：高保底、禁回收"]
        Q3["离线子队列（团队管理员）<br/>离线：低优、可回收<br/>开发：硬上限封顶"]
        RQ["顶层队列（算力平台管理员）<br/>汇集各团队子队列：定跨队保底、上限、优先级与闲置借还"]
        VS["统一 volcano-scheduler（算力平台管理员配全局插件）<br/>全局：capacity 配额 + binpack 装箱<br/>按作业声明生效：gang / 拓扑 / 切分 / drf / fairshare"]
        Q1 --> RQ
        Q2 --> RQ
        Q3 --> RQ
        RQ --> VS
    end

    subgraph PHY["K8s 数据面 · 单一物理 GPU 集群（算力平台管理员划节点池）"]
        P1["高速 8 卡池<br/>训练 / 多机推理优先<br/>空闲供离线借用"]
        P2["高可用推理池<br/>在线推理保底打散"]
        P3["共享切分池<br/>开发测试单卡切分隔离"]
    end

    T1 --> Q1
    T2 --> Q2
    T3 --> Q3
    VS --> P1
    VS --> P2
    VS --> P3
```
````

---

## [提案｜未应用] 图 6 改为作业流与队列规则并行汇入调度器（zh-v19）

状态：**未应用**（待作者明确授权 `可以 apply 到 content/blog/gpu-cluster-scheduler/zh.mdx` 后写入正文）。

完整未应用提案文件：[zh-v19.mdx](file:///home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v19.mdx)

变更说明（基于 `zh-v18.mdx`）：

- 将 `队列治理规则（Queue CRD · capacity）` 移至旁路，以虚线输入 **`volcano-scheduler`**，3 个典型业务团队的作业流以实线直达 **`volcano-scheduler`**，避免误解为串在调度器前面的 Kueue 式前置准入网关。
- 实测图 6 尺寸 **`793×557`**（在 `740px` 桌面正文列约按 `93%` 等比显示，无裁切重叠），`RQ -.-> SQ` 为 2 顶点直线，其余 7 条边均为 4 顶点，无交叉绕线。

拟替换小节正文：

````markdown
### 3. 全景示意：多团队共用一套集群

下面把多业务团队的作业流、层级队列规则、统一 `volcano-scheduler` 与单一物理 GPU 集群串成一张全景图（在 Volcano 中，`Queue` 是调度器读取的治理规则对象，而非串在调度器前面的独立网关）：

```mermaid title="多业务团队与平台管理员共用一套 Volcano GPU 集群示意" caption="图 6：多团队混部架构示意（以 3 个典型业务团队为例，可按团队数水平扩展）。实线表示作业调度流向，虚线表示层级队列规则输入给统一调度器。"
flowchart TB
    subgraph BIZ["业务语义 · 典型业务团队（管理员定队内优先级 · 用户提声明）"]
        T1["模型研发团队<br/>训练（gang / 拓扑）<br/>与开发任务"]
        T2["线上推理团队<br/>单机反亲和打散<br/>与多机并行推理"]
        T3["数据与离线团队<br/>离线批任务<br/>与单卡切分开发"]
    end

    subgraph GOV["队列治理规则（Queue CRD · capacity）"]
        RQ["顶层队列（算力平台管理员）<br/>跨队保底、上限、优先级与借还"]
        SQ["团队子队列（各团队管理员）<br/>研发：训练保底 / 开发封顶<br/>推理：高保底、禁回收<br/>离线：低优可回收（借闲置）"]
        RQ -.-> SQ
    end

    subgraph CTL["K8s 控制面 · 统一调度引擎"]
        VS["统一 volcano-scheduler（算力平台管理员配全局插件）<br/>全局：capacity 配额 + binpack 装箱<br/>按作业声明生效：gang / 拓扑 / 切分 / drf / fairshare"]
    end

    subgraph PHY["K8s 数据面 · 单一物理 GPU 集群（算力平台管理员划节点池）"]
        P1["高速 8 卡池<br/>训练 / 多机推理优先<br/>空闲供离线借用"]
        P2["高可用推理池<br/>在线推理保底打散"]
        P3["共享切分池<br/>开发测试单卡切分隔离"]
    end

    T1 --> VS
    T2 --> VS
    T3 --> VS
    SQ -.-> VS
    VS --> P1
    VS --> P2
    VS --> P3
```
````

---

## [提案｜未应用] 图 6 拆开各子队列与全局插件配置（zh-v20）

状态：**未应用**（待作者明确授权 `可以 apply 到 content/blog/gpu-cluster-scheduler/zh.mdx` 后写入正文）。

完整未应用提案文件：[zh-v20.mdx](file:///home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v20.mdx)

变更说明（基于 `zh-v19.mdx`）：

- 图 6 改为 `flowchart LR`，将原本合并的 `团队子队列` 拆为 **`研发子队列` / `推理子队列` / `离线子队列`** 三个独立节点（均由 `顶层队列` 虚线分出），并将 **`全局插件配置`** 独立成节点，与 3 个业务团队、`统一 volcano-scheduler` 和 3 个物理节点池并列展开。
- 实测图 6 尺寸 **`968×694`**（桌面 `740px` 列约按 `76%` 等比缩放，与既有图 3 `965px` 基本一致），**13 条边零交叉**（`RQ -.-> Q2` 为 2 顶点直线，其余 12 条均为 4 顶点平行折线）。

拟替换小节正文：

````markdown
### 3. 全景示意：多团队共用一套集群

下面把多业务团队的作业流、独立拆开的层级队列与全局插件配置、统一 `volcano-scheduler` 以及单一物理 GPU 集群串成一张全景图（在 Volcano 中，队列和全局插件配置都是调度器读取的治理规则，而非串在调度器前面的独立网关）：

```mermaid title="多业务团队与算力平台管理员共用一套 Volcano GPU 集群示意" caption="图 6：多团队混部架构示意（以 3 个典型业务团队为例，可按团队数水平扩展；“平台管理员”即算力平台管理员）。实线表示作业调度流向，虚线表示队列树与全局插件配置输入给统一调度器。"
flowchart LR
    subgraph BIZ["业务团队（作业级）"]
        T1["模型研发团队<br/>管理员定队内优先级<br/>用户提训练 / 开发"]
        T2["线上推理团队<br/>管理员定队内优先级<br/>用户提单机 / 多机推理"]
        T3["数据与离线团队<br/>管理员定队内优先级<br/>用户提离线 / 开发"]
    end

    subgraph GOV["层级队列（队列级 · Queue CRD）"]
        RQ["顶层队列（平台管理员）<br/>跨队保底 / 上限<br/>优先级与闲置借还"]
        Q1["研发子队列（团队管理员）<br/>训练保底可借 · 开发封顶"]
        Q2["推理子队列（团队管理员）<br/>在线高保底 · 禁回收"]
        Q3["离线子队列（团队管理员）<br/>低优可回收 · 借闲置"]
        RQ -.-> Q1
        RQ -.-> Q2
        RQ -.-> Q3
    end

    SC["全局插件配置（平台管理员）<br/>capacity + binpack<br/>按需启 gang / 拓扑 / 切分<br/>drf / fairshare"]

    VS["统一<br/>volcano-scheduler<br/>读取作业与治理规则<br/>统一调度并写 Binding"]

    subgraph PHY["单一物理 GPU 集群（平台管理员划池）"]
        P1["高速 8 卡池<br/>训练 / 多机推理优先<br/>空闲供离线借用"]
        P2["高可用推理池<br/>在线推理保底打散"]
        P3["共享切分池<br/>开发单卡切分隔离"]
    end

    T1 --> VS
    T2 --> VS
    T3 --> VS
    Q1 -.-> VS
    Q2 -.-> VS
    Q3 -.-> VS
    SC -.-> VS
    VS --> P1
    VS --> P2
    VS --> P3
```
````

---

## [提案｜未应用] 图 6 按形状区分角色、配置、组件与资源池（zh-v21）

状态：**未应用**（待作者明确授权 `可以 apply 到 content/blog/gpu-cluster-scheduler/zh.mdx` 后写入正文）。

完整未应用提案文件：[zh-v21.mdx](file:///home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v21.mdx)

变更说明（基于 `zh-v20.mdx`）：

- 按四类形状区分语义：**胶囊形** = 人员角色（新增独立 `算力平台管理员` 节点 + 3 个业务团队）、**圆角矩形** = 配置与队列规则（`全局插件配置`、`顶层队列` 与 3 个子队列）、**直角矩形** = 调度引擎（`统一 volcano-scheduler`）、**圆柱** = 物理 GPU 节点池。
- 收紧节点文案，将图 6 宽度由 `1148px` 压至 **`888×694`**（桌面 `740px` 列约按 **`83%`** 显示，比图 3 更清晰），**15 条边零交叉**（`RQ -.-> Q2` 为 2 顶点直线，其余 14 条均为 4 顶点）。

拟替换小节正文：

````markdown
### 3. 全景示意：多团队共用一套集群

下面把人员角色、独立拆开的层级队列与全局插件配置、统一 `volcano-scheduler` 以及单一物理 GPU 集群串成一张全景图（在 Volcano 中，队列和全局插件配置都是调度器读取的治理规则，而非串在调度器前面的独立网关）：

```mermaid title="多业务团队与算力平台管理员共用一套 Volcano GPU 集群示意" caption="图 6：多团队混部架构示意（以 3 个典型业务团队为例，可按团队数水平扩展）。胶囊形表示人员角色，圆角矩形表示配置与队列规则，直角矩形表示调度引擎，圆柱表示物理节点池；实线为作业调度流向，虚线为治理规则与配置输入（算力平台管理员同时负责物理集群划池；各业务团队管理员负责队内优先级规则与本团队子队列，普通用户提交作业声明）。"
flowchart LR
    subgraph BIZ["业务团队（管理员与普通用户）"]
        T1(["  模型研发团队  <br/>  训练 / 开发  "])
        T2(["  线上推理团队  <br/>  单机 / 多机推理  "])
        T3(["  数据与离线团队  <br/>  离线 / 开发  "])
    end

    Admin(["  算力平台  <br/>  管理员  "])

    SC("全局插件配置<br/>capacity + binpack<br/>按需启 gang / 拓扑<br/>切分 / drf / fairshare")

    subgraph GOV["层级队列（团队管理员配子队列）"]
        RQ("顶层队列<br/>跨队保底/上限<br/>优先级与借还")
        Q1("研发子队列<br/>训练保底可借<br/>开发硬上限")
        Q2("推理子队列<br/>在线高保底<br/>禁止跨队回收")
        Q3("离线子队列<br/>低优可回收<br/>借用闲置算力")
        RQ -.-> Q1
        RQ -.-> Q2
        RQ -.-> Q3
    end

    VS["统一<br/>volcano-scheduler<br/>读取作业与规则<br/>统一调度绑定"]

    subgraph PHY["单一物理 GPU 集群"]
        P1[("高速 8 卡池<br/>训练优先 · 闲时借离线")]
        P2[("高可用推理池<br/>在线保底打散")]
        P3[("共享切分池<br/>开发单卡切分")]
    end

    T1 --> VS
    T2 --> VS
    T3 --> VS
    Admin -.-> SC
    Admin -.-> RQ
    SC -.-> VS
    Q1 -.-> VS
    Q2 -.-> VS
    Q3 -.-> VS
    VS --> P1
    VS --> P2
    VS --> P3
```
````

---

## [提案｜未应用] 第四章顺序调整与细节精简（zh-v22）

状态：**未应用**（待作者明确授权 `可以 apply 到 content/blog/gpu-cluster-scheduler/zh.mdx` 后写入正文）。

完整未应用提案文件：[zh-v22.mdx](file:///home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v22.mdx)

变更说明（基于 `zh-v21.mdx`）：

1. **图 6 前置到第四章开头**：形成「全景图 → 四级作用域分工 → 四类负载差异化表 → 三条治理边界」的总分阅读顺序，图注缩短约一半。
2. **去重复**：将全局插件（`capacity` / `binpack` / `drf`）提至表 4.2 导语统一交代，删去训练与开发测试单元格中重复出现的 `binpack`。
3. **拆开拼盘边界**：把原第 1 条末尾拼接的 `fairshare` 说明移至第 3 条，使三条边界各管一个主题（配额 vs 安全 / 防优先级滥用 / 公平与混部边界）。
4. 保持图 6 经验证的四形状、`888×694`、15 边零交叉布局不变。

---

## [提案｜未应用] 图 6 补齐作业级配置与团队-队列关联（zh-v23）

状态：**未应用**（待作者明确授权 `可以 apply 到 content/blog/gpu-cluster-scheduler/zh.mdx` 后写入正文）。

完整未应用提案文件：[zh-v23.mdx](file:///home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v23.mdx)

变更说明（基于 `zh-v22.mdx`，保留图 6 前置顺序）：

- 新增 `J1 / J2 / J3` 三个独立**作业级配置**节点，展示各团队对应的负载声明（`gang`、拓扑约束、副本反亲和、队内优先级、单卡切分）。
- 每个业务团队同时以**实线**连向本团队作业配置、以**虚线**连向本团队子队列，补齐团队与队列的直接关联。
- 每个子队列框内写明对应负载的队列策略（保底、权益借用、硬上限、禁回收、最高/最低优先级、`fairshare` 等）。
- 实测图 6 尺寸 **`910×689`**（桌面 `740px` 列约按 **`81%`** 显示），4 条水平泳道顺序正确，**19 条边含 5 条 2 顶点直线、14 条 4 顶点折线**（无 6/8 顶点绕线）；汇入 `volcano-scheduler` 处的实/虚线呈 90° 垂直交叉，线型清晰可追踪。

拟替换图 6：

````markdown
```mermaid title="多业务团队与算力平台管理员共用一套 Volcano GPU 集群示意" caption="图 6：多团队混部架构示意（以 3 个典型业务团队为例，可水平扩展）。胶囊形为角色，圆角矩形为作业、队列与全局配置，直角矩形为调度引擎，圆柱为物理节点池；实线为作业提交与调度流向，虚线为管理员的队列与插件配置输入。"
flowchart LR
    T1(["  模型研发团队  <br/>  管理员 · 普通用户  "])
    J1("研发作业配置（训练/开发）<br/>声明 gang + 拓扑约束<br/>队内优先级 · 单卡切分")
    Q1("研发子队列（团队管理员）<br/>训练保底可借 · 开发硬上限<br/>中高优 · 共用加 fairshare")

    T2(["  线上推理团队  <br/>  管理员 · 普通用户  "])
    J2("推理作业配置（在线推理）<br/>单机：副本反亲和打散<br/>多机：gang + 拓扑约束")
    Q2("推理子队列（团队管理员）<br/>在线高保底 · 禁跨队回收<br/>最高队列优先级")

    T3(["  数据与离线团队  <br/>  管理员 · 普通用户  "])
    J3("离线/开发作业配置<br/>最低队内优先级<br/>开发按需单卡切分")
    Q3("离线子队列（团队管理员）<br/>低/零保底 · 允许回收<br/>借用训练/推理空闲算力")

    Admin(["  算力平台管理员  <br/>  管底座与顶层治理  "])
    RQ("顶层队列（各子队列父级）<br/>跨队保底/上限/优先级与借还")
    SC("全局插件配置（ConfigMap）<br/>capacity + binpack + drf<br/>按需开 gang / 拓扑 / 切分")

    VS["统一<br/>volcano-scheduler<br/>读取作业、队列树<br/>与全局插件统一调度"]

    subgraph PHY["单一物理 GPU 集群（平台管理员划池）"]
        P1[("高速 8 卡池<br/>训练优先 · 闲时借离线")]
        P2[("高可用推理池<br/>在线保底打散")]
        P3[("共享切分池<br/>开发单卡切分")]
    end

    T1 --> J1
    T1 -.-> Q1
    J1 --> VS
    Q1 -.-> VS

    T2 --> J2
    T2 -.-> Q2
    J2 --> VS
    Q2 -.-> VS

    T3 --> J3
    T3 -.-> Q3
    J3 --> VS
    Q3 -.-> VS

    Admin -.-> RQ
    Admin -.-> SC
    RQ -.-> VS
    SC -.-> VS

    VS --> P1
    VS --> P2
    VS --> P3
```
````

---

## [提案｜未应用] 第四章全面打磨：补齐节点池配置、修图 6 穿框与口径统一（zh-v25）

状态：**未应用**（待作者明确授权 `可以 apply 到 content/blog/gpu-cluster-scheduler/zh.mdx` 后写入正文）。

完整未应用提案文件：[zh-v25.mdx](file:///home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v25.mdx)

变更说明（基于 `zh-v24.mdx`）：

1. 明确区分**静态治理底座**（调度器 / 节点池 / 队列）与**运行时动态作业**（作业级放入各自团队子队列容器 `Q1 / Q2 / Q3`）。
2. 图 6 新增独立的 **`节点池配置（标签 / NodeGroup）`** 节点，写明节点打标签划池与队列亲和/反亲和。
3. 表 4.1 `调度器级` 补入 `drf` 与 `nodegroup` 启用说明，`节点池级` 明确打标签/污点 + `nodegroup` 配置步骤。
4. 表 4.2 统一离线推理借用口径（「允许借用训练池空闲节点（避开硬隔离推理池）」），避免与在线推理硬隔离冲突。
5. 拆出独立小节 `### 3. 落地治理边界`，并顺畅过渡第四章导语。
6. 实测图 6 尺寸 **`895×627`**（较 `zh-v24` 的 `1077px` 收窄 `182px`，桌面 `740px` 列约按 **`83%`** 清晰显示），**15 条边零交叉、零穿框**（4 条 2 顶点直线 + 11 条 4 顶点折线）。

拟替换第四章正文：

````markdown
## 四、回到业务负载：四类负载同集群混部怎么配 Volcano

第一章末尾提到四类负载的约束天然冲突——训练要整机与高速互联，在线推理要保底与高可用，离线推理要吃闲置，开发测试要共享与隔离。如果整个 GPU 集群统一走一套 `volcano-scheduler` 做**四类负载混部**，无需把插件全开：调度器、节点池和队列是提前配好的静态治理底座，**作业级则是运行时动态提交并投进对应团队队列的对象**。在 Volcano 中，队列、节点池和全局插件配置都是调度器读取的治理规则，而非串在调度器前面的独立网关，整体协作如下：

```mermaid title="多业务团队与算力平台管理员共用一套 Volcano GPU 集群示意" caption="图 6：多团队混部架构示意（以 3 个典型业务团队为例，可水平扩展）。胶囊形为角色，队列分组框为团队管理员静态配置的队列，队列内圆角框为运行时动态提交的作业，下方圆角框为算力平台管理员静态配置的底座规则，直角矩形为调度引擎，圆柱为物理节点池；实线为运行时作业流向，虚线为平台静态配置输入。"
flowchart LR
    T1(["  模型研发团队  <br/>  管理员 · 普通用户  "])
    subgraph Q1["研发队列 · 训练保底可借 · 开发封顶"]
        J1("运行时作业（训练/开发）<br/>gang + 拓扑 · 队内优 · 切分")
    end

    T2(["  线上推理团队  <br/>  管理员 · 普通用户  "])
    subgraph Q2["推理队列 · 在线高保底 · 禁止回收"]
        J2("运行时作业（在线推理）<br/>单机反亲和 · 多机 gang + 拓扑")
    end

    T3(["  数据与离线团队  <br/>  管理员 · 普通用户  "])
    subgraph Q3["离线队列 · 低保底 · 允许回收借闲置"]
        J3("运行时作业（离线/开发）<br/>最低队内优 · 按需单卡切分")
    end

    Admin(["  算力平台管理员  <br/>  管底座与顶层治理  "])
    RQ("顶层队列（各子队列父级）<br/>跨队保底/上限/优先级与借还")
    NP("节点池配置（标签 / NodeGroup）<br/>节点打标签划池<br/>队列配亲和与反亲和")
    SC("全局插件配置（ConfigMap）<br/>capacity + binpack + drf + nodegroup<br/>按需开 gang / 拓扑 / 切分 / fairshare")

    VS["统一<br/>volcano-scheduler<br/>读取队列内作业与<br/>底座规则统一调度"]

    subgraph PHY["单一物理 GPU 集群"]
        P1[("高速 8 卡池<br/>训练优先 · 闲时借离线")]
        P2[("高可用推理池<br/>在线硬隔离打散")]
        P3[("共享切分池<br/>开发单卡切分")]
    end

    T1 --> J1
    J1 --> VS

    T2 --> J2
    J2 --> VS

    T3 --> J3
    J3 --> VS

    Admin -.-> RQ
    Admin -.-> NP
    Admin -.-> SC
    RQ -.-> VS
    NP -.-> VS
    SC -.-> VS

    VS --> P1
    VS --> P2
    VS --> P3
```

### 1. 四级作用域：谁来配、管什么

按“静态底座 → 运行时作业”与权限下放顺序，上图里的配置分四级生效：

| 作用域               | 配置对象                                                        | 谁来配                                                                | 管什么                                                                                                                                                                                    |
| :------------------- | :-------------------------------------------------------------- | :-------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **调度器级**         | 调度器全局配置                                                  | 算力平台管理员                                                        | • 选配额插件：混跑用 `capacity` 替代默认 `proportion`（二者互斥）<Cite id="volcano-queue-mgmt" /><br/>• 启全局能力：如 `binpack`（留整机）、`drf`（多维公平）与 `nodegroup`（节点池亲和） |
| **节点池级**         | 节点标签 / 污点<br/>`NodeGroup` <Cite id="volcano-nodegroup" /> | 算力平台管理员                                                        | • 按机型与用途给物理节点打标签（与专用污点）建池<br/>• 用 `nodegroup` 给队列配节点组亲和/反亲和，实现硬隔离或闲时借用                                                                     |
| **队列级**           | 队列（`Queue`）                                                 | • 算力平台管理员（顶层队列）<br/>• 业务团队管理员（子队列）           | • 定配额边界：保底、权益、上限与是否可回收<br/>• 定跨队列优先级，支持父子层级树 <Cite id="volcano-hierarchical-queue" /> 与闲置借还                                                       |
| **作业级（运行时）** | 作业 / Pod                                                      | • 业务团队管理员（定优先级规则）<br/>• 业务团队普通用户（提任务声明） | • 平台按规则将作业归入对应队列并注入队内优先级<br/>• 用户按需声明整组启动、拓扑亲和、单卡切分或副本反亲和                                                                                 |

### 2. 四类负载的差异化配置

全局插件（`capacity`、`binpack`、`drf`、`nodegroup`）在调度器层统一启用后对混跑集群生效；落到第一章的四类业务负载，各自差异化的队列、节点池与作业声明如下：

| 负载类型     | 策略重点                                                 | 队列与节点池怎么配                                                                                                        | 作业侧声明与专属插件                                                                              |
| :----------- | :------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------------------------------------------------------ |
| **训练**     | • 整组拿齐再跑<br/>• 同互联域聚拢<br/>• 团队间公平       | • 设硬保底与权益配额，允许闲时借用<br/>• 队列设中高优先级；多团队共用加 `fairshare`<br/>• 亲和高速互联 8 卡池（优先落池） | • 按任务紧急度配队内优先级<br/>• 声明整组启动（`gang`）与网络拓扑约束（`network-topology-aware`） |
| **在线推理** | • 硬保底、禁回收<br/>• 单机高可用打散<br/>• 多机整组协同 | • 独立高优队列，高保底且禁止跨队回收<br/>• 硬隔离绑定高可用推理池（防批任务挤占）                                         | • 单机：配副本反亲和跨节点打散<br/>• 多机并行：声明整组启动（`gang`）与网络拓扑约束               |
| **离线推理** | • 吃闲置借用算力<br/>• 忙时随时让路<br/>• 防单维资源卡死 | • 低优弹性队列，低/零保底且允许回收<br/>• 允许借用训练池空闲节点（避开硬隔离推理池）                                      | • 挂最低队内优先级（由全局 `drf` 平衡多维资源占比、`binpack` 填缝）                               |
| **开发测试** | • 封顶防长期占卡<br/>• 单卡切分共享<br/>• 不打碎大卡整机 | • 开发队列设硬上限、中低优先级<br/>• 通过节点池标签/污点隔离到共享切分池                                                  | • 按需申请单卡切分（`deviceshare`）                                                               |

### 3. 落地治理边界

落地这套同集群混部方案时，还要守住三条治理边界：

- **队列管配额不管安全**：`Queue` 只做资源配额隔离，防越权提交与租户可见性隔离仍靠命名空间（Namespace）、权限控制（RBAC）与准入校验。
- **防优先级滥用不能只靠调度器**：调度器只认字段、不鉴权。生产上由**算力平台**按**业务团队管理员**设定的规则自动注入队列与作业优先级，不让**业务团队普通用户**任意手填；若允许直连集群，则在 **K8s 控制面**配合准入校验与原生资源配额（`ResourceQuota`）按优先级限额拦截越权提交 <Cite id="k8s-resource-quotas" />。同时 Volcano 遵循“先选队列、再排作业”——低优或封顶队列里的任务就算标成高优也只能在队内插队，冲不破本队列硬上限，也抢不走高优队列的保底资源。
- **明确公平与混部的边界**：`fairshare` 只影响等待队列排序，不会抢占已经在跑的任务 <Cite id="volcano-fairshare" />；这里的“混部”指四类负载共享同一套 GPU 集群与调度器，而非把在线推理与训练硬塞在同一张 GPU 卡上。
````

## 未应用提案：`zh-v26`（第四章图 6 与表格同步修订，回应 5 项反馈）

- **状态**：未应用（仅写入 scratch，未修改 `zh.mdx`、`flow.md`、`en.mdx` 或 `references.bib`）。
- **完整草稿**：`/home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v26.mdx`
- **视觉预览**：`/tmp/v26-fig6-desktop.png`（1000×1200）、`/tmp/v26-fig6-mobile.png`（390×844）

### 本轮 5 项修正

1. **队列层级未体现**：图 6 改为三层嵌套分组框 `分层队列树（root → 团队 → 负载）`，包含 `顶层队列 root（父级）` → 一级团队队列（模型研发 / 数据与离线 / 线上推理）→ 二级负载子队列；同步更新导语与表 4.1 队列级职责分工（平台管 `root` 与一级团队队列，团队管理员管二级负载子队列）。
2. **队列命名与训练缺失**：按 Volcano 实践将四类负载拆成四个独立叶子子队列并放回对应运行时作业：`开发测试子队列 · 封顶`、`训练子队列 · 保底可借`（均归属模型研发团队）、`离线推理子队列 · 可回收`（数据与离线团队）、`在线推理子队列 · 禁回收`（线上推理团队），与第一章及表 4.2 一一对应。
3. **节点池配置孤立**：`节点池配置（标签/污点 + NodeGroup）` 同时以虚线连向 `volcano-scheduler` 与 `物理 GPU 集群（标签/污点）`（`打标建池`）；物理集群内明确标注 `pool=dev`、`pool=train`、`pool=infer`。
4. **全局插件配置表述矛盾**：移除导语与图 6 `全局插件配置（ConfigMap）` 中的“按需开”说法，统一改为区分「全局：`capacity · nodegroup · binpack · drf`」与「按作业声明触发：`gang · 拓扑 · deviceshare`」，并同步更新表 4.1 `调度器级` 行与表 4.2 导语。
5. **队列与节点池关联未体现**：在图 6 中将四类负载子队列（及其内运行时作业）按 `开发测试 → 训练 → 离线推理 → 在线推理` 顺序直接连向对应物理节点池（`污点隔离 → 共享切分池`、`优先亲和 → 高速 8 卡池`、`闲时借用 → 高速 8 卡池`、`硬隔离 → 高可用推理池`），零交叉且线型语义一致（实线=运行时作业提交与调度落池，虚线=静态配置、规则读取与打标建池）。

### 布局收敛与校验结果

- 经 `1489×857` → `1253×872` → `1137×888` → `1129×958` → `1291×981`（尝试 `subgraph BASE` 后因 ELK 将其排至 `QRoot` 右侧列而放弃）→ 移除 `BASE` 与冗余边标签 `读队列树` 后，最终收敛为四列对齐的 **`986.0 × 1018.0`**（`aspect=0.97`，`740px` 正文宽度下缩放 `0.751`）。
- 确定性校验（`scratch/verify-v26.mts`）：`SCHEMA_OK: true`、`TLDR: 98/120`、`BIB_ESCAPED_UNDERSCORE: []`、`BIB_TOTAL: 29`、`CITED_UNIQUE: 26`（仅保留既有 3 条未引 Kueue 条目）、`CHAR_LEN: 13637/18000`、`H1_IN_BODY: false`、`MERMAID_COUNT: 6`。
- 图 6 几何与渲染复核：全部 9 个子图标题 `ok=true`、`EDGE_THROUGH_SUBGRAPH_HITS: []`、`EDGE_CROSSINGS: 0 []`；Playwright 桌面端（1000×1200）与移动端（390×844）页面均无横向溢出（`overflow=False`），已人工核对两张渲染 PNG。

## 未应用提案：`zh-v27`（第四章图 6 扁平化与策略语义统一）

- **状态**：未应用（仅写入 scratch，未修改 `zh.mdx`、`flow.md`、`en.mdx` 或 `references.bib`）。
- **完整草稿**：`/home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v27.mdx`
- **视觉预览**：`/tmp/v27-fig6-desktop.png`（1000×1200）、`/tmp/v27-fig6-mobile.png`（390×844）

### 本轮 3 项修正

1. **全团队均可提交开发测试与业务负载**：分层队列树调整为 `root → 一级负载队列（开发测试 / 训练 / 离线推理 / 在线推理）→ 二级团队子队列`（表 4.1 与导语同步注明也可先按团队再按负载分层），3 个典型业务团队统一经 `算力平台作业入口` 自动路由入队并注入队内优先级，避免“只有模型研发团队能开发”的误解。
2. **拍平三层嵌套分组为单层分组**：图 6 改为 `flowchart TB`，仅保留 `顶层队列 root` 与 `物理 GPU 集群` 两个单层分组框（嵌套层数 3 → 0），四个一级负载队列在 `root` 内并列展示（每张卡片内注明对应的二级团队子队列与运行时策略），信息密度与可读性显著改善。
3. **统一策略语义并补全亲和 / 污点口径**：将 `开发测试 → 共享切分池` 的边标签从实现手段 `污点隔离` 改为与推理池一致的策略语义 `硬隔离`（四条边统一为 `硬隔离` / `优先亲和` / `闲时借用` / `硬隔离`），物理池内改为 `pool=dev · 单卡切分`、`pool=train · 高速互联`、`pool=infer · 高可用打散`；同步在图 6 `节点池配置`、表 4.1 `节点池级` 与表 4.2（`在线推理` / `开发测试` / `离线推理`）补齐“亲和引本队、污点挡无关任务”的组合说明。

### 布局收敛与校验结果

- 经 `1447×631` → `1210×615` → `1065×631`（期间通过渲染图复核发现并修复 ASCII 括号 `SC("全局插件 (ConfigMap)...")` 提前闭合截断 bug，改回全角括号 `（ConfigMap）`）→ 最终稳定为 **`1077.0 × 631.0`**（`aspect=1.71`，`740px` 正文宽度下缩放 `0.687`），并同步校正图注方位（`右侧单层分组框`、`底部圆柱`）。
- 确定性校验（`scratch/verify-v27.mts`）：`SCHEMA_OK: true`、`TLDR: 98/120`、`BIB_ESCAPED_UNDERSCORE: []`、`BIB_TOTAL: 29`、`CITED_UNIQUE: 26`（仅保留既有 3 条未引 Kueue 条目）、`CHAR_LEN: 13487/18000`、`H1_IN_BODY: false`、`MERMAID_COUNT: 6`。
- 图 6 几何与渲染复核：全部 2 个单层子图标题 `ok=true`、`EDGE_THROUGH_SUBGRAPH_HITS: []`、`EDGE_CROSSINGS: 0 []`；Playwright 桌面端（1000×1200）与移动端（390×844）均无横向溢出（`overflow=False`），已人工核对两张渲染 PNG。

### 已应用记录：`zh-v27` → `zh.mdx`

- **授权**：用户在本轮明确授权 `apply 到 content/blog/gpu-cluster-scheduler/zh.mdx`。
- **校验指纹（SHA-256）**：`29f7c595545cb7501f3ae06189fb757a8abe695016d6a24089c7e5fbc04c93f4`（`scratch/zh-v27.mdx` 与线上 `content/blog/gpu-cluster-scheduler/zh.mdx` 完全一致）。
- **确定性与实时预览核验**：
  - `SCHEMA_OK: true`、`TLDR: 98/120`、`BIB_ESCAPED_UNDERSCORE: []`、`BIB_TOTAL: 29`、`CITED_UNIQUE: 26`、`CHAR_LEN: 13487/18000`、`H1_IN_BODY: false`、`MERMAID_COUNT: 6`。
  - `http://localhost:3000/zh/blog/gpu-cluster-scheduler/` 返回 `HTTP=200`、`HAS_NEXT_ERROR_BOUNDARY: 0`、`HAS_NEXT_HTTP_FALLBACK: 0`、`unique_refs=26`、`mermaids=6`。
  - Playwright 桌面端（1280×900）与移动端（390×844）均无横向溢出（`overflow=False`），已人工核对实时截图 `/tmp/live-v27-t1-desktop.png`、`/tmp/live-v27-ch4-desktop.png`、`/tmp/live-v27-t41-desktop.png`、`/tmp/live-v27-t42-desktop.png`、`/tmp/live-v27-ch4-mobile.png`。
- **未改动文件**：`flow.md`、`en.mdx`、`references.bib`、`research/` 均未修改。

## `45f9bea`（PR #178）Mermaid 同步与独立整体 Review（v3）

- **分支同步**：快进同步 `origin/main` 至 `45f9bea`（`fix: 优化构建期 Mermaid 流程图布局、圆角连线与边标签排布 (#177) (#178)`）；`npm test` 通过 **102/102**。
- **渲染复核**：6 幅内联 Mermaid 图在浅色、深色桌面端（1280×900）及移动端（390×844）完成实时截图复核（目录：`/home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/review-screenshots/`）。圆角连线、边标签软换行与深色对比度明显改善，`viewBox` 为：图 1 `683×1027`、图 2 `614×156`、图 3 `979×448`、图 4 `897×227`、图 5 `519×846`、图 6 `1098×678`；外层页面桌面与移动端均无横向溢出。
- **独立审阅报告**：`/home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/review-v3-report.md`
  - **Reviewer-Agent**：`research subagent (Independent Blog Reviewer v3)`（只读独立子代理）
  - **Review-Status**：`reject`
  - **统计**：总数 `254` / 已 review `158`（通过 `100`、建议 `55`、未通过 `3`）/ 待核验 `6` / 未审查 `0` / 不适用 `90`
  - **3 项严格禁止未通过**：
    1. `RR-FIG-METHOD.005`（图 4）：`Alloc -.-> PR` 与 `PR -.-> Cache` 将顶层 Action 画成 `allocate` 子分支并直接回环至当前 `Session` 快照；
    2. `RR-OTH-CITATION.002`（引用与边界）：L99 `k8s-dra` 错支撑默认拓扑缺口；L195/261/316 `fairshare` 遗漏“同一 `Queue` 内 `namespace`”作用域；L158 引 `preempt.go` 遗漏普通 `preempt` 跳过 `networkTopology` Job；
    3. `RR-TBL-TAXONOMY.009`（表 4）：遗漏 `capacity` DRA 配额范围（`All`/`FirstAvailable`）、`deviceshare` 外部依赖（device plugin / HAMi-core）、`network-topology-aware` UFM 依赖与 RoCE 限制。
  - **仓库脚本阻塞**：`npm run validate` 因 `content/blog/gpu-cluster-scheduler/research/` 目录退出码 `1`。
  - **渲染器缺陷**：`src/lib/mermaid-flowchart.ts:1821-1823` `arrowhead-start` 双重反转，导致图 3 `API <--> VA` 丢失返回 `API Server` 的上行箭头（建议另行提 issue/PR 修复渲染器）。
- **未改动文件**：本轮未修改 `zh.mdx`、`flow.md`、`en.mdx`、`references.bib` 或仓库代码。

## 未应用提案：`zh-v28`（图 6 瘦身 + 修复独立 Review v3 全部 3 项严格禁止）

- **状态**：未应用（仅写入 scratch，未修改 `zh.mdx`、`flow.md`、`en.mdx`、`references.bib` 或 `src/`）。
- **完整草稿**：`/home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v28.mdx`
- **视觉预览**：`/tmp/v28-fig3-light.png`、`/tmp/v28-fig4-light.png`、`/tmp/v28-fig5-light.png`、`/tmp/v28-fig6-light.png`、`/tmp/v28-fig6-dark.png`、`/tmp/v28-fig6-mobile.png`

### 主要改动

1. **图 6 大幅瘦身与形状区分**：
   - 将每个节点压到 1–3 行短词（插件与配额细项留给表 4.1 / 表 4.2），并改用 `subroutine` 双竖线框 `[[...]]` 区分平台静态规则（`节点池配置` / `全局插件配置`）与圆角队列框（`开发测试` / `训练` / `离线推理` / `在线推理`）；
   - 尺寸由 **`1098×678`（`scale_at_740=0.674`）降至 `918×585`（`scale_at_740=0.806`）**，字号明显增大、视觉更通透；同时同步精简/修正图注（注明省略 `API Server` 与 `kubelet` 中转，移除框内未绘制的“运行时作业”）。
2. **修复 Review v3 的 3 项严格禁止**：
   - **`RR-FIG-METHOD.005`（图 4）**：`preempt / reclaim` 改为非默认顶层 Action 槽位，驱逐指向 `API Server 驱逐受害 Pod`（异步、下周期生效），不再从 `allocate` 直接派生或回环至当前 `Cache` 快照；同步在 `enqueue` 处统一称谓“入队过滤”。
   - **`RR-OTH-CITATION.002`（引用与边界）**：表 3 L99 改用 `k8s-scheduling-algorithm` + `k8s-was-blog` 支撑默认路径缺口，`k8s-dra` 明确对应 DRA；表 4 / 图 6 / 表 4.1 / 表 4.2 / 4.3 全部修正 `fairshare` 作用域为“同一队列内按 `Namespace`”；正文 `preempt / reclaim` 及表 4.2 `训练` 行补明“普通 `preempt` 会跳过声明 `networkTopology` 的作业”。
   - **`RR-TBL-TAXONOMY.009`（表 4）**：补齐 `capacity` DRA 配额未覆盖 `allocationMode: All` 与 `FirstAvailable`、`deviceshare` 依赖外部 device plugin / 驱动 / HAMi-core、`network-topology-aware` 依赖 UFM 或节点标签且暂不支持 RoCE；同时给示例数字补“例如”并展开 `DRA` 全称。
3. **其余高价值建议与源码核验同步**：
   - frontmatter `date` 更新为 `2026-12-20`；L21/L42 措辞收紧；图 1/图 2 图注修正；表 3 路线句软化并补引 `kueue-workload`（未引条目从 3 条降至 2 条：`kueue-core-concepts`、`kueue-tas-aon`）；
   - 图 3 临时拆为两条单向 Webhook 边（绕过 `#179` 提到的 `arrowhead-start` 双重反转 bug），补齐控制面三组件引言与 `volcano-scheduler` 条目；
   - 图 5 按 `allocate.go#L1042-L1049` 核验修正 `S3 -> S5` 条件（`无可行节点且剩余不足以凑齐整组`）并在正文补说明；
   - 第四章导语拆为两段并统一“集群级混部”；表 4.1 `调度器级` 补动作流水线行（非默认 `reclaim`/`preempt` action 与 `enqueue` 冲突），表 4.2 `离线推理` 行就近补注；4.3 精确化 `RBAC`、`ResourceQuota` `PriorityClass` 作用域，文末补 2 句收束段并说明与准入层（Kueue）的运维权衡。

### 校验结果

- 确定性校验（`scratch/verify-v28.mts`）：`SCHEMA_OK: true`、`TLDR: 98/120`、`BIB_ESCAPED_UNDERSCORE: []`、`BIB_TOTAL: 29`、`CITED_UNIQUE: 27`（仅余 `kueue-core-concepts`、`kueue-tas-aon`）、`CHAR_LEN: 14087/18000`、`H1_IN_BODY: false`、`MERMAID_COUNT: 6`。
- 渲染尺寸：`MERMAID_1 683×1027`、`MERMAID_2 614×156`、`MERMAID_3 979×448`、`MERMAID_4 1195×180`（因新增异步 `API Server 驱逐受害 Pod` 右列略宽，无交叉）、`MERMAID_5 519×846`、`MERMAID_6 918×585`。
- Playwright 桌面端（1000×1200）与移动端（390×844）均无横向溢出（`overflow=False`），已逐张查看 `v28-fig{3,4,5,6}-light.png`、`v28-fig6-dark.png` 与 `v28-fig6-mobile.png`。
- 待后续独立确认：`content/blog/gpu-cluster-scheduler/research/` 目录迁移（解除 `npm run validate` 退出码 1）及 `references.bib` 剩余 2 条未引 Kueue 条目清理。

## 已应用记录：`zh-v28`（官方 `mermaid.js` `f1a7cd1` + 图 4 紧凑化）

- **授权来源**：用户当前任务明确授权“可以 apply 到 `content/blog/gpu-cluster-scheduler/zh.mdx`”，并在同步 `main`（`f1a7cd1`，PR #180 / Issue #179，官方 `mermaid.js` 客户端按需渲染）后完成最终落盘与预览核验。
- **目标文件**：`/home/zsl/orca/workspaces/blog/gpu-gang/content/blog/gpu-cluster-scheduler/zh.mdx`
- **最终 SHA-256**：`ef9d848b8cfcc3becf01ad3c3ae5cb2f3a192fbb152aff95932c7b4be94cf703`（与 `scratch/zh-v28.mdx` 一致）
- **相对上版 `zh-v28` 未应用提案的增量调整**：
  - 图 1：`API -->|watch| KS` 简洁标注；
  - 图 3：恢复原生双向箭头 `API <-->|Webhook 校验/注入| VA`（官方 `mermaid.js` 已无旧版 `arrowhead-start` 双重反转 bug）；
  - 图 4：将右侧两个 `API Server` 节点合并为单个 `API["API Server"]` 并精简节点/边标签，消除 `f1a7cd1` 下的横向裁切（`viewBox` 由 `1472.3×240.5`、`rendered=810.1px` 裁切降至 `1266.4×205`、`rendered=740×119.8`、`clipped=False`）；
  - 图 5：菱形节点改为 `gang · 配额<br/>HyperNode 拓扑` 换行；
  - 图 6：保持瘦身版 `subroutine` `[[...]]` + 圆角队列框结构。

### 校验与实时渲染结果（`http://localhost:3000/zh/blog/gpu-cluster-scheduler/`）

- `verify-live.mts`：`SCHEMA_OK: true`、`TLDR: 98/120`、`BIB_ESCAPED_UNDERSCORE: []`、`BIB_TOTAL: 29`、`CITED_UNIQUE: 27`、`UNUSED: ["kueue-core-concepts","kueue-tas-aon"]`、`CHAR_LEN: 14014/18000`、`H1_IN_BODY: false`、`MERMAID_COUNT: 6`（全部 `VALID`）。
- Playwright（`f1a7cd1`，桌面端 `1280×900` 浅/深色，全部 6 图 `clipped=False`）：
  - `HTTP=200`、`console_errs=0`、`page_errs=0`、`err_boxes=0`、`light_overflow=False`、`dark_overflow=False`；
  - 图 1：`viewBox=1102.9×642` → `740×430.7`（`scroll=740/740`）；
  - 图 2：`viewBox=732.9×200` → `732.9×200`（`scroll=740/740`）；
  - 图 3：`viewBox=1131.6×445` → `740×291`（`scroll=740/740`）；
  - 图 4：`viewBox=1266.4×205` → `740×119.8`（浅/深色均 `scroll=740/740`）；
  - 图 5：`viewBox=536.7×1112.9` → `536.7×1112.9`（`scroll=740/740`）；
  - 图 6：`viewBox=993.2×643.1` → `740×479.2`（`scroll=740/740`）。
- 视觉检查：本轮已逐张查看更新后的 `/tmp/live-v28-diag-4-light.png` 与 `/tmp/live-v28-diag-4-dark.png`，无裁切、无重叠、深浅色对比度正常（其余 5 图内容未变，沿用 `f1a7cd1` 上已核验的 `/tmp/live-v28-diag-{1,2,3,5,6}-light.png`、`/tmp/live-v28-diag-6-dark.png` 与 `/tmp/live-v28-diag-6-mobile.png`）。
- **未改动文件**：`flow.md`、`en.mdx`、`references.bib`、`research/` 与 `src/` 均未修改。
- **后续可选项**：
  1. 迁移 `content/blog/gpu-cluster-scheduler/research/` 并清理 `references.bib` 中剩余 2 条未引 Kueue 条目（`kueue-core-concepts`、`kueue-tas-aon`），使 `npm run validate` 退出码归零；
  2. 发起新一轮独立只读审查（Review v4），确认 `zh-v28` 修复全部 3 项严格禁止后是否达到 `accept`。

## [提案｜未应用] `zh-v29`（修复 Review v4 全部严格禁止项、删去 4.3 治理边界与结语、打磨图表与引用）

- **状态**：未应用（`content/blog/gpu-cluster-scheduler/zh.mdx` 与 `flow.md` 均未改动；仅已迁移 `research/` 至仓库根 `research/gpu-cluster-scheduler/`、补充源码核验收据并修复线上 `references.bib` 的 `volcano-binpack` 错配与 2 条未引 Kueue 条目，使 `npm run validate` 恢复退出码 `0`）。
- **草稿文件**：
  - `/home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v29.mdx`（SHA-256：`9b44c35dcec89eae7c1b475f5ad1c0eab47099e049af18b4ac1d21ba97cf1260`）
  - `/home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/references-v29.bib`（SHA-256：`2ecf98a1cbd94540d658036f7b1c7bdcbbc152e8cc6a6c1eb7ea1d6e2a45a14d`）

### 已落盘的非受保护改动

1. 将 `content/blog/gpu-cluster-scheduler/research/` 迁至 `/home/zsl/orca/workspaces/blog/gpu-gang/research/gpu-cluster-scheduler/`；`npm run validate` 恢复退出码 `0`（`Validated 5 article files.`，0 warning）。
2. 通过 `gh api` 核验补齐研究收据：
   - `research/gpu-cluster-scheduler/volcano/sources.md` 新增 `S20`（`binpack.go#L120-L246`、`drf.go#L186-L388`、`how_to_use_nodegroup_plugin.md` 软硬亲和/溢出/`strict` 默认 `true`、`allocate.go#L458-L565` & `#L950-L1091`、`mutate_job.go#L115-L128`、`Actions.md` `enqueue` 冲突机理）；
   - `research/gpu-cluster-scheduler/k8s-scheduler/sources.md` 新增 `S13`（`resource-quotas.md#L581-L606` `PriorityClass` `scopeSelector`）。
3. 线上 `content/blog/gpu-cluster-scheduler/references.bib`：将错配的 `volcano-binpack` 替换为真实 `binpack.go#L164-L246`，移除 2 条未引条目 `kueue-core-concepts` 与 `kueue-tas-aon`（暂留 `k8s-resource-quotas` 以匹配当前线上 `zh.mdx`）。

### `zh-v29` 与 `references-v29.bib` 提案内容

1. **删除章节（按用户要求 #2）**：删去 `### 3. 落地治理边界` 及文末 `回到最初的问题：...` 结语段（一并消除了 Review v4 指出的 `RR-OTH-EVIDENCE.001` 与 `RR-OTH-EVIDENCE.004`）；`references-v29.bib` 同步移除不再被引用的 `k8s-resource-quotas`，并新增 3 条已核验引用（`volcano-admission-mutate`、`volcano-drf`、`volcano-gang-preempt-release`）。
2. **修复其余严格禁止项**：
   - `RR-TBL-COMPARISON.006` / `RR-OTH-CITATION.002` / `RR-OTH-TERMINOLOGY.006`（表 3 L99–100）：拆开 `DRA`（已可用，需外部驱动与 `ResourceClaim`，抢占仍为实验阶段）与默认关闭的原生工作负载级拓扑感知/跨节点抢占扩展；`k8s-scheduling-algorithm` 前移至“选点”后；`DRA` 英文全称前移至首次出现处（表 3 L99）。
   - `RR-TBL-TAXONOMY.009`（表 4 `predicates`）：补明 DRA 过滤前置依赖（DRA API、CDI 运行时、外部 DRA 驱动、Volcano feature gate 与插件配置）。
   - `RR-OTH-CITATION.002` / `RR-OTH-CITATION.007`（表 4 L168 / `binpack` / L227 表注）：L168 改引 `volcano-allocate-statement`、`binpack` 改引真实 `binpack.go` 并补注 `binpack.resources`、`volcano-scheduler-cycle` 移至表注说明默认/非默认区分。
   - `RR-OTH-TERMINOLOGY.003`（表 2 & 表 4）：展开 `MIG`、`NCCL`、`DCGM`、`UFM`（NVIDIA Unified Fabric Manager，InfiniBand 网络管理平台）、`RoCE`（RDMA over Converged Ethernet，融合以太网 RDMA）。
   - （`RR-ART-GENERAL.008`：旧 `flow.md` 待用户明确授权后删除。）
3. **高优先渲染缺陷与表达打磨**：
   - 修复 L250 字面 `**` CommonMark 加粗未闭合 bug，并前移“集群级混部”定义；
   - 补明 `enqueue` 与 `reclaim/preempt` 冲突根因及表 5 动作流水线取舍、修正表 4 `drf` 业务例子（`volcano-drf`）、拆分 L246 长句并界定 `Task（组内单个 Pod）`、补 `guarantee / deserved / capability` 字段名、补表 6 单机在线推理硬反亲和优先于 `binpack` 说明、给 `volcano-admission` / `整组抢占/回收实验阶段` 补引用、L164 后补承接句、`Action` 列表注明按单周期顺序推进。
4. **6 张 Mermaid 图表排版升级**（官方 `mermaid.js` 浅/深色逐张实测无裁切、无重叠）：
   - **图 1**（`L2 ~~~ L3` + 双向边合并）：真正实现上—中—下三层堆叠，消除标签碰撞；`viewBox=710.8×941`（`740px` 内 `1:1`）；
   - **图 2**：回环边补标 `驱逐受害 Pod，释放后重试`；`viewBox=786.8×202.8`；
   - **图 3**：改为 `flowchart LR` + `VCtl` `direction TB`，消除边线穿过子图标题；`viewBox=1048.8×453`；
   - **图 4**：虚线边换行标注 `非默认 / 需调 enqueue`，收紧宽度至 `viewBox=1318.2×205`（渲染 `740×115.1`，`clipped=False`）；
   - **图 5**：新增 `Skip["跳过当前 Task"]` 节点展示第三分支，消除自环文字碰框；`viewBox=757.4×1125`；
   - **图 6**：逻辑映射（`Q* -.-> P*`）改为虚线、调度绑定（`VS ==> PHY`）加粗实线，缩短队列树标题为 `分层队列树（root→负载→团队）`，消除标题穿线；`viewBox=993.2×643.1`。

### 校验结果

- `verify-v29.mts`：`SCHEMA_OK: true`、`TLDR: 98/120`、`BIB_ESCAPED_UNDERSCORE: []`、`BIB_TOTAL: 29`、`CITED_UNIQUE: 29`、`UNUSED: []`、`CHAR_LEN: 14266/18000`、`H1_IN_BODY: false`、`MERMAID_COUNT: 6`、`MDX_COMPILE_OK: true`、`LITERAL_DOUBLE_STAR_LINES: 0`。
- Playwright 截图：`/tmp/v29-diag-{1,2,3,4,5,6}-light.png` 与 `/tmp/v29-diag-{1,4,6}-dark.png` 均无报错、无裁切。
- 注：正文仍保持不写软件版本号（与此前用户偏好一致），版本基线保留在 `references-v29.bib`。

## 已应用记录：`zh-v29` 落盘与旧 `flow.md` 删除

- **授权来源**：用户当前任务明确授权“可以 apply 到 `content/blog/gpu-cluster-scheduler/zh.mdx`”（同步更新 `references.bib`）及“可以删除 `content/blog/gpu-cluster-scheduler/flow.md`”。
- **已执行改动**：
  - `content/blog/gpu-cluster-scheduler/zh.mdx` 更新为 `zh-v29`（SHA-256：`9b44c35dcec89eae7c1b475f5ad1c0eab47099e049af18b4ac1d21ba97cf1260`）；
  - `content/blog/gpu-cluster-scheduler/references.bib` 更新为 `references-v29.bib`（SHA-256：`2ecf98a1cbd94540d658036f7b1c7bdcbbc152e8cc6a6c1eb7ea1d6e2a45a14d`）；
  - `content/blog/gpu-cluster-scheduler/flow.md` 已删除（`FLOW_DELETED=true`）。
- **确定性校验**：
  - `npm run validate`：退出码 `0`（`Validated 5 article files.`，0 warning）；
  - `verify-live.mts`：`SCHEMA_OK: true`、`TLDR: 98/120`、`BIB_ESCAPED_UNDERSCORE: []`、`BIB_TOTAL: 29`、`CITED_UNIQUE: 29`、`UNUSED: []`、`CHAR_LEN: 14266/18000`、`H1_IN_BODY: false`、`MERMAID_COUNT: 6`（全部 `VALID`）。
- **实时预览与内嵌网页快照核验（`http://localhost:3000/zh/blog/gpu-cluster-scheduler/`）**：
  - `LIVE_LIGHT`：`HTTP=200`、`console_errs=0`、`page_errs=0`、`err_boxes=0`、`overflow=False`、`has_stars=False`、`tables=6`、`refs=29`；
  - 6 张图均 `clipped=False`（`740/740`）：图 1 `710.8×953`、图 2 `740×190.7`、图 3 `740×319.6`、图 4 `740×115.1`、图 5 `740×1099.2`、图 6 `740×479.2`；
  - `LIVE_DARK`：`overflow=False`、`console_errs=0`、`page_errs=0`；`LIVE_MOBILE`：`overflow=False`；
  - 内嵌快照：`/home/zsl/.orca/chat-scratch/36147bf73915fabd90695341b1925c3e/gpu-cluster-scheduler-v29.html`（`385.3 KB`，`860×900` 与 `390×844` 均零报错、零外链、零溢出、零重叠、零字面 `**`）；
  - 视觉抽检：`/tmp/live-v29-ch4.png` 已核验第四章导语加粗渲染正常、图 6 线型与标题位置清晰。

## [提案｜未应用] `zh-v30`（修复 Review v5 全部 6 项硬核源码/引用/术语禁止项 + 补轻量版本基线注）

- **状态**：未应用（`content/blog/gpu-cluster-scheduler/zh.mdx` 未修改，哈希仍为 `9b44c35dcec89eae7c1b475f5ad1c0eab47099e049af18b4ac1d21ba97cf1260`；按用户决策不改标题、不扩写第四章、不添加结尾收束段）。
- **草稿文件**：
  - `/home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v30.mdx`
  - `/home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/references-v30.bib`
- **已更新的非受保护收据**：`research/gpu-cluster-scheduler/volcano/sources.md` 新增 `S21`（核验 `gang-aware-eviction-design.md#L78-L90`、`network_topology_aware.go#L49-L61` & `#L492-L542`、`mutate_job.go#L169-L184`、`drf.go#L148-L158` & `#L265-L388`、`job_controller_actions.go#L433-L450`）。

### 本轮 7 处正文改动（对应 Review v5 6 项硬核禁止项 + 版本基线注）

1. **L82（轻量版本基线注 + 消除节点串/并行歧义）**：补“下文机制与默认状态以 Kubernetes `v1.38.0`、Volcano `v1.16.1` 与 Kueue `v0.21.2` 为核验基线”，并将“串行过滤、打分”细化为“逐个同步过滤、打分”。
2. **L105（`RR-SEN-GENERAL.001`）**：收紧为“在同一调度框架内通过可配置 `Action` 与 `Plugin` 统一编排配额、整组调度与拓扑放置，并在启用非默认 `preempt / reclaim` 后承接异步抢占与回收”。
3. **L162（`RR-OTH-CITATION.003`）**：将 `v1.15.0` 的 `volcano-gang-preempt-release` 替换为 `v1.16.1` 的 `volcano-gang-eviction`，并在普通 `preempt` 跳过 `networkTopology` 处补紧邻引用 `volcano-preempt-reclaim`。
4. **L197（`RR-OTH-CITATION.002`）**：`drf` 明确默认只做作业级排序公平，仅显式开启 `enableHierarchy: true` 时才额外参与层级队列排序。
5. **L206 & L219（`RR-OTH-TERMINOLOGY.003`）**：展开 `支持 CDI（Container Device Interface，容器设备接口）的容器运行时` 与 `基于融合以太网的远程直接内存访问`。
6. **L250（引用精准对齐）**：为 `allocate` 按候选 `HyperNode` 域逐层试探补 `volcano-allocate-hypernode`。
7. **L315（`RR-OTH-EVIDENCE.001`）**：区分真正按请求跳过的 `deviceshare`、对 `VolcanoJob` 默认按 `minAvailable = replicas` 生效的 `gang`（`volcano-admission-mutate`），以及默认仍对非拓扑普通 Pod 做 HyperNode 级打分的 `network-topology-aware`（需设 `hypernode.binpack.normal-pod.enable: false` 跳过，`volcano-nta-normal-pod`）。

### `references-v30.bib` 改动

- 扩齐/修正行号：`volcano-reclaim`（`#L57-L262`）、`volcano-binpack`（`#L112-L246`）、`volcano-job-podgroup`（`#L433-L450`）、`volcano-allocate-statement`（`#L950-L1091`）、`volcano-backfill`（`#L120-L170`）、`volcano-admission-mutate`（`#L115-L184`）、`volcano-drf`（`#L148-L388`）；
- 替换 `volcano-gang-preempt-release` → `volcano-gang-eviction`（`v1.16.1`）；
- 新增 `volcano-allocate-hypernode` 与 `volcano-nta-normal-pod`（共 31 条，31/31 引用、0 未引）。

### 校验与 PR 预检

- `V30_MODIFIED_URL_CHECK: total=10 ok=10 fail=0`（全部新增/修改 GitHub 路径与行号均经 `gh api` 核验有效）。
- `verify-v30.mts`（Prettier 格式化后，按仓库 `shanghai-nonlocal-fresh-graduate-benefits/zh.mdx` 惯例在 5 张 Markdown 表前加 `{/* prettier-ignore */}` 避免表列空格填充突破 `18,000` 字符上限）：`SCHEMA_OK: true`、`TLDR: 98/120`、`BIB_ESCAPED_UNDERSCORE: []`、`BIB_TOTAL: 31`、`CITED_UNIQUE: 31`、`UNUSED: []`、`CHAR_LEN: 15526/18000`、`H1_IN_BODY: false`、`MERMAID_COUNT: 6`（全部 `VALID`）、`MDX_COMPILE_OK: true`、`LITERAL_DOUBLE_STAR_LINES: 0`。
- 草稿 SHA-256：`zh-v30.mdx` = `e3c1c137faf10625b9a3cc86e5a633d29cb441f81cd3fac04f78675dea25485b`；`references-v30.bib` = `836446b1a3632f921309e3aba1391a83420aace677e6c501457bfbe1b47897e3`。
- CI 基线校验：`npm run lint` / `npm run validate` / `npm test`（94/94）/ `npm run typecheck` 均通过；此前 `npm run format:check` 仅报 `discussion.md` 与 `zh.mdx` 两文件需格式化（`discussion.md` 本轮已格式化，`zh-v30.mdx` 已格式化）。
- 已知提醒：用户已选择不加结尾收束段、不改标题/第四章范围，因此 PR 上独立的 GitHub Actions `AI review` 仍可能就标题/第四章范围或无收束段提出意见。

## 已应用记录：`zh-v30` 落盘并提 PR

- **授权来源**：用户明确授权“可以 apply 到 `content/blog/gpu-cluster-scheduler/zh.mdx` 并创建 PR（Refs #104）”。
- **已落盘哈希**：
  - `content/blog/gpu-cluster-scheduler/zh.mdx`：`e3c1c137faf10625b9a3cc86e5a633d29cb441f81cd3fac04f78675dea25485b`
  - `content/blog/gpu-cluster-scheduler/references.bib`：`836446b1a3632f921309e3aba1391a83420aace677e6c501457bfbe1b47897e3`
- **提交范围**：仅包含 `content/blog/gpu-cluster-scheduler/{zh.mdx,references.bib,discussion.md}`（不包含本地 `next-env.d.ts` 开发差异及 gitignore 的 `research/`）；关联 `Refs #104`，保留 `status: draft`。

## [提案｜未应用] `zh-v31`（表达消融：清理过细边界/参数括号，突出主线）

- **状态**：未应用（`content/blog/gpu-cluster-scheduler/zh.mdx` 仍为 `zh-v30` / `e3c1c137…`；已暂停提交与 PR 创建，待作者确认本精简版后再落盘并提 PR）。
- **草稿文件**：
  - `/home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v31.mdx`（SHA-256：`c1d6fb5c6b73e98e0ed396293c41717f74bd582c47ef0be42581fe4f3c226712`）
  - `/home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/references-v31.bib`（SHA-256：`8af02ede23f97e00e24c161d8e3e36c0ad55c302fe683b95d67548f1a9ee6d00`）
- **消融范围与保真核对**：按 `.agents/skills/capabilities/content-expression-ablation/SKILL.md` 仅删减叠加过重的参数名、安装清单、重复括号与次要边界，保留全部核心论证、6 张 Mermaid 图、第二章轻量版本基线注与 `{/* prettier-ignore */}`；字符数由 **`15,526` 降至 `14,398`（减少 `1,128` 字符）**：
  1. 表 3 `拓扑敏感度`：去掉 `DRA` 重复英文全称与抢占实验态支线，精简为 `动态资源分配（DRA）需配套驱动与 ResourceClaim`。
  2. Ch3.2 `Action` 列表：`enqueue` 收束为 `（与抢占/回收存在配置冲突）`；`preempt / reclaim` 收束为 `（整组与拓扑感知场景需使用独立非默认 action gangPreempt / gangReclaim）`；`backfill` 简化为 `无显式资源请求的任务`。
  3. Ch3.3 表 4：移除 `allocationMode: All`/`FirstAvailable`、`enableHierarchy: true`、`CDI/API/feature gate` 安装清单、`HAMi-core`、`binpack.resources` 与双层 `UFM/RDMA` 英文嵌套，改用一句话自然边界表述；`references-v31.bib` 同步移除不再被引用的 `volcano-dra-quota` 与 `volcano-nta-normal-pod`（29/29 引用、0 未引）。
  4. Ch3.4 `allocate` 总结段：重排为先 `Statement` 试分配与 `gang` 原子提交/回滚，再补单 Task 跳过分支，去掉末尾“绑定后运行时故障归属”支线。
  5. Ch4 表 5 `调度器级`：合并为配额插件 / 策略插件 / 动作流水线三条，移除 `hypernode.binpack.normal-pod.enable: false` 与 `minAvailable = replicas` 等细碎参数。
  6. Ch4 表 6：删除与前文重复的普通 `preempt` / 非默认 `reclaim` 括注，单机在线推理反亲和括注精简为 `（过滤阶段优先生效）`。
- **校验结果（`verify-v31.mts`）**：`SCHEMA_OK: true`、`TLDR: 98/120`、`BIB_ESCAPED_UNDERSCORE: []`、`BIB_TOTAL: 29` / `CITED_UNIQUE: 29` / `UNUSED: []`、`CHAR_LEN: 14398/18000`、`H1_IN_BODY: false`、`MERMAID_COUNT: 6`（全部 `VALID`）、`MDX_COMPILE_OK: true`、`LITERAL_DOUBLE_STAR_LINES: 0`、`prettier --check` 通过。
- **未验证/风险提示**：去掉了 `CDI` 展开、`hypernode.binpack.normal-pod.enable: false` 与 `preempt` 跳过 `networkTopology` 的细注后，表 5/表 4 更加简洁易读，但若后续做严格源码级复审，审稿人可能将其作为边界收窄或缩写未展开再次提及——可在作者定夺“主线清爽 vs 详尽边界”之间取舍。

## [提案｜未应用] `zh-v32`（表达消融：去配置手册化，回到架构与治理概念）

- **状态**：未应用（`content/blog/gpu-cluster-scheduler/zh.mdx` 仍为 `zh-v30` / `e3c1c137…`；`references.bib` 仍为 `references-v30.bib` / `836446b1…`；待作者确认后再落盘并提 PR）。
- **草稿文件**：
  - `/home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/zh-v32.mdx`
  - `/home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/references-v32.bib`
- **基线**：`zh-v31.mdx`（`14,398` 字符）与 `references-v31.bib`（29 条）；读者为理解 GPU 批调度架构与治理模型的工程师，目标是不写成 YAML/配置或代码手册。
- **受保护信息**：三层边界与四类负载特征、第二章版本基线注（Kubernetes `v1.38.0` / Volcano `v1.16.1` / Kueue `v0.21.2`）、原生调度器四项结构短板、Volcano 控制面职责与单周期骨架、五类核心插件语义与 `allocate` 原子试分配/回滚、四级治理作用域与四类负载差异化策略、29 条引用与事实准确性（不加结尾收束段）。

### 候选改动与保真检查

| 位置                  | 表达负担与动作                      | 原文 → 变体摘要                                                                                                                                                        | 保真结果与依据                                                  | 耦合改动              |
| :-------------------- | :---------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :-------------------------------------------------------------- | :-------------------- |
| Ch2 表 3 `拓扑敏感度` | 去 API 对象与基础约束罗列           | `（标签/亲和/污点）`、`ResourceClaim` → `动态资源分配（DRA）依赖厂商驱动适配`                                                                                          | PASS：保留默认路径无法跨节点作业级联合感知的核心结论            | 无                    |
| Ch2 路线二            | 去非默认动作字段细节                | `可配置 Action 与 Plugin`、`启用非默认 preempt / reclaim` → `可编排的阶段（Action）与插件（Plugin）……按需扩展抢占与回收`                                               | PASS：不改变调度层接管与准入层控制的路线边界                    | 无                    |
| Ch3.1 正文与图 3      | 去 YAML 字段名与 Webhook 机制词     | `schedulerName: volcano`、Webhook 回调 → `指定调度器名称`、`准入校验 / 默认值补齐`                                                                                     | PASS：组件职责与分流关系不变                                    | 图 3 文案同步         |
| Ch3.2 正文与图 4      | 去默认配置列表与冲突/实验动作名     | `enqueue, allocate, backfill`、`需调 enqueue`、`gangPreempt / gangReclaim` → 默认只做入队、主分配与回填，抢占回收按需开启，整组场景可启用对应整组驱逐扩展              | PASS：仍保留异步驱逐下周期生效与整组扩展引用                    | 图 4 边标签与图注同步 |
| Ch3.3 表 4 与表注     | 去安装配置括注与默认 YAML 清单      | 删“需配套驱动/需配置 GPU 参与打分/节点标签或 IB 网管/暂不支持 RoCE”及默认启用清单 → 表注收为一句 `proportion` 与 `capacity` 二选一、其余能力按需启用                   | PASS：业务视角与互斥边界完整保留                                | 无                    |
| Ch3.4 图 5 与正文     | 去 Go hook 名、内部类型名与代码分支 | 删 `QueueOrder/JobOrder/TaskOrder/Predicate/NodeOrder/JobReady/SubJobReady`、`Skip`、`Statement`、`Task` → 改为五步概念接力、组内 `Pod`、临时账本试分配与原子提交/回滚 | PASS：消除了图 5 旧版 `Skip` 连线文字碰撞，更直观表达原子试分配 | 图 5 结构简化         |
| Ch4 图 6、表 5、表 6  | 去配置载体与 CRD 字段配方           | `ConfigMap`、`标签/污点 + NodeGroup`、`root/guarantee/deserved/capability`、`按 Namespace`、`过滤阶段优先生效` → 改为治理载体、策略边界与运行时能力                    | PASS：保留四级作用域、权限分工、配额/借还/隔离与无结尾收束      | 图 6 文案同步         |
| `references-v32.bib`  | 修正源码行号覆盖范围                | `volcano-preempt-reclaim` `#L128-L138` → `#L128-L234`（已通过 `gh api` 核验覆盖 `networkTopology` 跳过与同队列作业抢占循环）                                           | PASS：引用标题与锚定代码区间一致                                | 无                    |

### 校验与限制

- **Formatting & 校验（`verify-v32.mts`）**：`prettier --check` 通过；`SCHEMA_OK: true`；`TLDR: 98/120`；`BIB_ESCAPED_UNDERSCORE: []`；`BIB_TOTAL: 29` / `CITED_UNIQUE: 29` / `UNUSED: []`；`CHAR_LEN: 13463 / 18000`（较 `zh-v30` 的 `15,526` 减少 `2,063` 字符，较 `zh-v31` 的 `14,398` 减少 `935` 字符）；`H1_IN_BODY: false`；`MERMAID_COUNT: 6`（全部 `VALID`）；`MDX_COMPILE_OK: true`；`LITERAL_DOUBLE_STAR_LINES: 0`。
- **渲染抽检**：Playwright + 仓库官方 `node_modules/mermaid/dist/mermaid.min.js` 重绘 `fig-{3,4,5,6}.png`（740px 浅色主题）并人工核图，全部零截断、零重叠，图 5 原 `Skip` 擦碰彻底消除。
- **未采用**：未新增结尾收束段（遵从用户决定）；未移除第二章版本基线注。
- **写回**：仅更新本提案与讨论记录，未修改 `content/blog/gpu-cluster-scheduler/zh.mdx` 与 `references.bib`。
- **未验证**：未做独立读者实测，不宣称实证证明更易读；删去 RoCE 限制、`enqueue` 冲突、`NodeGroup` 非 CRD 提示等边界后，若后续做严格源码级复审，审稿人可能再次将其记为建议或边界收窄项，属“概念清爽 vs 运维排坑”取舍。

## 已应用记录：`zh-v32` 落盘并提 PR

- **授权来源**：用户明确授权“可以 apply 到 `content/blog/gpu-cluster-scheduler/zh.mdx` 并创建 PR（Refs #104）”。
- **已落盘哈希**：
  - `content/blog/gpu-cluster-scheduler/zh.mdx`：`6a0b88ab74361af943837868b6f584c196c8c2aac17af0665ba39e8497655745`
  - `content/blog/gpu-cluster-scheduler/references.bib`：`71df9966548b1575f6bac2eb1865be11708a04b4c5427c3209baef7f96a671c6`
- **提交范围**：仅包含 `content/blog/gpu-cluster-scheduler/` 下文章相关文件（不包含本地 `next-env.d.ts` 及 gitignore 的 `research/`）；关联 `Refs #104`，保留 `status: draft`。

## 2026-12-27：同步 `main`（`8dc826d`）与非内容改进

### 已落地（非受保护文件）

- **合并 `origin/main`（`8dc826d`，PR #183 / Issue #181）**：无冲突完成 merge 并执行 `npm ci`，引入 5 路并行独立 AI Review（解决此前 PR #182 `stage=review setup` 失败）、可折叠 `<Note>` 组件、`article-{zh,en}.mdx` 标准命名、`scripts/figure-metrics.ts` 图片/Mermaid 量化审计及 `scripts/skill-policy.ts`。
- **更新 `.codex/config.toml`**：按新规范补齐 `content/blog/gpu-cluster-scheduler/{article-zh.mdx,article-en.mdx,flow.md,zh.mdx,en.mdx}` 5 条只读保护条目。

### [提案｜未应用] `article-zh-v33`（受保护正文非内容结构升级）

- **状态**：未应用（按 `AGENTS.md` 创作边界，`content/blog/gpu-cluster-scheduler/zh.mdx` 未修改、未重命名，哈希仍为 `6a0b88ab74361af943837868b6f584c196c8c2aac17af0665ba39e8497655745`）。
- **草稿文件**：`/home/zsl/.gemini/antigravity-cli/brain/a05219cc-268e-46c3-99a9-fc9f47d1418a/scratch/article-zh-v33.mdx`（SHA-256：`8151769413df9000b0626491cdcb4136f58b438573f638faa2295cec2a35bab1`；目标路径：`content/blog/gpu-cluster-scheduler/article-zh.mdx`，替换旧名 `zh.mdx`）。
- **改动内容（零正文观点改动）**：
  1. 将 `## 二、原生 kube-scheduler 差在哪里？` 下的版本基线括注移入全局免 import 的可折叠 `<Note title="核验基线">`；
  2. 图 3 移除子图内 `direction TB`（消除 `mixed layout directions inside subgraphs`）并把 `VC` 节点标签从 `(Job / PodGroup / Queue)` 缩为 `(Job / PodGroup)`（消除 `maxLabelChars=51 exceeds 48`）。
- **校验结果（`verify-v33.mts`）**：`prettier --check` 通过、`FILENAME_CHECK: {"lang":"zh","legacy":false}`、`SCHEMA_OK: true`、`TLDR: 98/120`、`BIB_TOTAL: 29 / CITED_UNIQUE: 29 / UNUSED: []`、`CHAR_LEN: 13465 / 18000`、`MERMAID_1..6: VALID`、`FIGURE_METRICS_WARNINGS: []`、`MDX_COMPILE_OK: true`、`LITERAL_DOUBLE_STAR_LINES: 0`。
- **渲染抽检**：Playwright 重绘图 3（`706.0×304.9`，aspect `2.32`，`overflow=False`）并目视核验，`VA` / `VC` / `VS` 仍垂直整齐堆叠，无截断、无重叠。

### 已应用记录：`article-zh-v33` 落盘并更新 PR

- **授权来源**：用户明确授权“可以重命名并 apply 到 `content/blog/gpu-cluster-scheduler/article-zh.mdx`（删除 `content/blog/gpu-cluster-scheduler/zh.mdx`）并更新 PR”。
- **已落盘文件与哈希**：
  - 新增 `content/blog/gpu-cluster-scheduler/article-zh.mdx`：`8151769413df9000b0626491cdcb4136f58b438573f638faa2295cec2a35bab1`
  - 删除 `content/blog/gpu-cluster-scheduler/zh.mdx`

### 已发布记录：`status: published`

- **授权来源**：用户明确授权“可以修改 `content/blog/gpu-cluster-scheduler/article-zh.mdx` 为 published，提 PR 并 merge（Refs #104）”。
- **改动**：仅将 frontmatter `status: draft` 改为 `status: published`（保留 `date: "2026-12-20"` 与全部正文不变）。
