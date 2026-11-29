---
name: reproducible-experiment
description: Use when an article makes claims from an experiment, benchmark, ablation, or dataset and needs a separate experiment repository, immutable artifact references, and a one-click or clearly bounded reproduction path. Do not use for conceptual articles with no runnable evidence.
---

# 可复现实验

实验文章的证据不应依赖博客仓库里的临时 notebook、作者本地路径或某次手工安装的环境。模型训练、系统基准、数据库/存储、网络、分布式、编译器和运行时实验都遵守同一原则：把可执行代码、环境、原始结果和版本留在独立实验仓库；博客只保留正文、图表、展示数据快照和指向不可变产物的链接。

本 skill 是 `blog-writing` 的实验交付补充，不替代选题质量门、`review-rules/evidence.md`、`review-rules/ablation.md` 和 `review-rules/reproducible-ablation.md`。

## 先声明复现等级

在设计实验和写正文前，先确定读者最后能完成哪一步。三个等级是累进的，不能混写：

| 等级     | 读者能完成                           | 文章必须提供                                                       | 不能声称           |
| -------- | ------------------------------------ | ------------------------------------------------------------------ | ------------------ |
| 交互展示 | 操作一个预制界面或查看固定结果       | 入口、输入范围、输出含义、数据来源                                 | 复现               |
| 快速验证 | 启动预配置环境，并重跑一个小规模检查 | 一键入口或本地入口、命令、成功信号、典型耗时、运行条件             | 完整结果           |
| 完整复现 | 从指定数据重跑标题或主结论对应的结果 | 环境、数据、全部命令、关键参数、随机种子、硬件预算、指标和原始结果 | 超出证据范围的结果 |

只打开一个已经算好的 demo，不是“一键复现”。读者仍需手工安装依赖、改路径、准备隐藏数据，或只能观看作者环境的录屏时，也不能写成快速验证。

## 仓库边界

实验代码和博客文章分开维护，原因不是仓库洁癖，而是两者生命周期不同：实验依赖、镜像、数据和结果需要独立版本化，博客只需要稳定引用。

- 可执行实验工程放在独立仓库，例如 `blog-<slug>-experiment`。仓库应包含代码、环境定义、配置、运行脚本、结果清单和最小复现说明。
- 博客仓库只保留文章 MDX、图表或截图、为静态渲染准备的小型展示数据快照，以及指向实验仓库的链接。
- 不要把训练脚本、完整 notebook、大型数据、模型权重、trace、workload 生成器、凭据或可变的运行缓存复制进博客仓库。文章中的短代码块用于解释，不能成为实验的唯一实现。
- 复制进博客的展示数据必须能从实验仓库的原始结果生成。记录来源路径、生成时间、转换脚本和校验值；无法在博客仓库保留转换脚本时，链接实验仓库中的对应脚本。

完整仓库布局、结果清单和文章复现块见 [references/experiment-repo-contract.md](references/experiment-repo-contract.md)。

## 固定引用的对象

文章里的“代码”“数据”“环境”和“结果”都要指向不会随分支更新而变化的版本。

- 代码使用 commit、tag 或 release，不用默认分支首页代替精确版本。
- 数据使用名称、版本或 revision，并记录文件校验值；抽样数据要说明抽样规则。
- 容器使用 image digest；非容器环境使用锁文件和基础镜像版本。
- 原始结果指向 release asset、对象存储中的不可变对象或归档文件，并记录 checksum。
- 云端入口如果从仓库构建，应固定到同一 commit，不能让入口悄悄运行 `main`。

结果清单至少记录 `code_ref`、环境、数据集、运行命令、配置、seed、指标和原始产物。实验类型可以增减字段，但不能省略来源和版本。

## 选择复现入口

Hugging Face 的课程、文档和博客没有统一的“复现块”模板，但形成了按文章类型选择入口的分层做法：

| 文章类型        | 主入口                                             | 正文负责                                       | 读者能完成                 |
| --------------- | -------------------------------------------------- | ---------------------------------------------- | -------------------------- |
| 教程 / 概念演示 | 固定到 commit 的 notebook，加 Colab 或 Kaggle 链接 | 安装、逐单元操作、成功信号、耗时和入口限制     | 交互展示或快速验证         |
| 模型 / 工具实验 | GitHub 仓库，加 Hub 模型、数据集和可选 Space       | 不可变代码、权重和数据链接，快速命令与结果摘要 | 快速验证；完整复现另给路径 |
| 系统基准        | benchmark 仓库，加固定容器或 VM                    | 方法、硬件、内核、workload、版本和跨系统限制   | 同环境下的完整复现         |

对应的 Hugging Face 例子：

- [LLM Course 的 setup](https://huggingface.co/learn/llm-course/chapter0/1) 同时提供 Colab 和本地 Python 环境，并建议初学者先用 Colab；章节页顶部再放 Colab 或 SageMaker Studio Lab 按钮。
- [Transformers notebooks](https://huggingface.co/docs/transformers/notebooks) 用表格集中列出 Colab、AWS Studio 和部分 AMD 入口。
- [QLoRA / 4-bit 博客](https://huggingface.co/blog/4bit-transformers-bitsandbytes) 把入口拆成 Colab notebook、论文复现仓库、benchmark 脚本和 Space，分别服务不同深度的读者。
- [BERT CPU 性能博客](https://huggingface.co/blog/bert-cpu-scaling-part-1) 单列 benchmarking methodology，给出服务器、OS、框架版本和 [benchmark 仓库](https://github.com/huggingface/tune)，并说明换系统、内核或框架版本后结果可能完全不同。

我们借鉴这种分层，但不照搬它的松散部分：

- 教程型文章把入口放在读者开始操作之前，通常在前部或第一个操作段附近，不要埋到文末；notebook 必须从第一个单元运行到成功信号，不能只验证“链接能打开”。
- 模型和工具实验把代码、权重、数据、Space 分开链接；Space 只作为交互 demo，不能替代完整复现。
- 系统基准不用 Colab 充当性能环境；入口是固定容器或 VM，正文给方法摘要，完整硬件和工作负载放到 `REPRODUCE.md`。
- Hugging Face 教程常用 `main` 链接，复现信息也常分散在正文、Hub 和 Space。博客要固定 commit，用一个紧凑的“复现实验”块收口，机器细节再链接到实验仓库。

提供入口前重新核对服务条款、配额和价格，不把临时可用写成永久承诺。

| 入口                       | 适合                                     | 必须披露的限制                                                      |
| -------------------------- | ---------------------------------------- | ------------------------------------------------------------------- |
| Colab / Kaggle Notebook    | 教程型实验、CPU/GPU 快速验证、逐单元解释 | 需要账号；运行时和配额可能变化；默认不持久                          |
| Hugging Face Docker Space  | 公开交互 demo、JupyterLab、小型检查      | 创建计算型 Space 可能需要付费方案；默认 CPU、内存和磁盘有限且不持久 |
| Binder                     | 从 GitHub 仓库启动 CPU notebook          | 冷启动可能较慢；资源有限；没有持久存储                              |
| Dev Container / Codespaces | 需要 shell、编译或多步命令的完整环境     | 通常需要账号或付费额度；启动时间和硬件规格要写明                    |
| 预构建容器 / VM            | 系统基准、内核、I/O、网络和故障注入      | 镜像或 VM 版本、实例类型、内核、硬件和云端费用                      |

参考官方教程和说明：

- [Hugging Face course setup: Colab or local environment](https://huggingface.co/learn/llm-course/chapter0/1)
- [Hugging Face course: notebook links on chapter pages](https://huggingface.co/learn/llm-course/chapter1/1)
- [Transformers notebooks: Colab, AWS Studio and AMD links](https://huggingface.co/docs/transformers/notebooks)
- [Jupyter Notebooks on the Hugging Face Hub](https://huggingface.co/docs/hub/notebooks)
- [Hugging Face Spaces overview](https://huggingface.co/docs/hub/spaces-overview)
- [Hugging Face Docker Spaces](https://huggingface.co/docs/hub/spaces-sdks-docker)
- [Binder user guidelines](https://mybinder.readthedocs.io/en/latest/about/user-guidelines.html)
- [Development Containers](https://containers.dev/overview)

如果完整实验需要专用 GPU、大数据、私有服务或付费许可，一键入口可以只承担快速验证。文章必须明确它只验证哪一步，并给出完整复现的容器或本地路径。

## 非模型实验

模型不是复现契约的前提。非模型实验按被测量的资源固定对象：

| 实验类型    | 除代码和数据外还要固定                                                           |
| ----------- | -------------------------------------------------------------------------------- |
| 数据库/存储 | 文件系统、挂载参数、块设备、cache 状态、数据规模、读写比例和 workload 生成器     |
| 网络/分布式 | 拓扑、节点配置、NIC、MTU、拥塞控制、时钟源、故障注入、重试和超时策略             |
| 编译/运行时 | 工具链版本、target、编译参数、CPU 特性、构建产物 hash 和运行时版本               |
| OS/kernel   | 发行版、内核版本与配置、启动参数、sysctl、cgroup、NUMA、CPU pinning 和虚拟化方式 |

涉及内核、I/O、网络或硬件性能的实验，Colab 和免费 Space 通常不能提供可比较的运行环境。notebook 仍可用于解释和检查 userspace 逻辑，但不能把 Colab 的 CPU 结果当作系统性能证据。此时优先提供：

- 固定镜像或 VM 镜像，以及 `make smoke`、`docker compose up` 或等价的一键命令；
- 冒烟命令和完整命令在同一个固定环境内执行；必须裸机时，说明为什么容器或 VM 不适用；
- 精确的实例类型、CPU 型号和核数、内存、磁盘类型、NIC、内核、NUMA 和挂载参数；
- 如果必须裸机或专用网络，说明原因、申请方式、费用和不能公开复现的边界。

性能实验还要报告 warm-up、重复次数、运行顺序、离群值处理和中位数/分位数。CI 中的 smoke 测试只证明代码路径可运行，不能替代专用主机上的性能测量。

## 交付流程

1. **冻结主张和指标。** 先写清实验要支持哪一个主结论，以及判断成功或失败的量。不要等结果出来后再挑指标。
2. **建立独立实验仓库。** 放入代码、环境、配置、数据说明、冒烟命令和完整命令；先让空环境和示例数据跑通。
3. **从干净环境试跑。** 使用新容器或新账号 clone 仓库，记录从零到第一个预期输出的实际步骤、耗时和失败。
4. **运行并归档结果。** 保存每个变体的配置、seed、日志、指标和原始输出，生成结果清单，然后打 tag 或 release。
5. **制作云端入口。** 固定 commit，验证启动、依赖和冒烟命令；写下登录、硬件、等待时间、费用和持久化限制。
6. **写文章中的复现块。** 给出代码版本、数据版本、复现等级、入口、命令、成功信号和限制。不要把整份 README 粘进正文。
7. **从读者视角验收。** 用无痕窗口或另一个账号点开入口，按文章操作到预期输出；无法这样验证时，明确标注未验证的部分。
8. **同步数据。** 正文表格、图表和 TLDR 中的数字要与结果清单一致；更新结果后重新检查图和正文。

## 文章中的最小交付

实验文章至少包含一个可定位的“复现实验”块，并回答：

- 代码固定在哪个 commit、tag 或 release？
- 数据是什么版本，是否需要申请或登录？
- 原始结果和结果清单在哪里？
- 读者能做到哪一级：交互展示、快速验证还是完整复现？
- 一键入口在哪里；没有时，为什么，以及本地或容器入口是什么？
- notebook 是否固定到 commit，是否能从第一个单元运行到成功信号？
- 冒烟命令、成功信号和典型耗时是什么？
- 完整命令、关键参数、seed 和硬件信息记录在哪个固定版本？正文是否只保留会改变解读的部分？
- 非模型实验的固定主机、内核、文件系统、网络和 workload 记录在哪里？正文是否说明会影响适用性的类别和数量？
- 哪些条件只适用于作者环境，不能从当前证据推出？

文章正文仍要解释实验设计、结果和限制。复现块只负责让读者找到并运行证据，不能替代论证。

### 正文只写关键配置和分析结论

正文先说明实验要回答的问题，再给关键配置、比较口径、结果和结论。只有会改变读者判断的配置才进正文：被测对象、基线、工作负载形态和规模、影响可比性的硬件类别、结果依赖的关键版本、复现等级和适用边界。完整依赖锁、主机/内核/磁盘/NIC 清单、cache 清理顺序、seed、重复次数、逐次测量、原始日志和 manifest 字段留在实验仓库。

一个合格的正文段可以只写到下面这个程度：

> 代码、原始日志、汇总和复现步骤见 [`xet-storage-experiments`](https://github.com/PokIsemaine/xet-storage-experiments#reproduce)；在仓库根目录依次执行 `uv sync`、`uv run xet-exp run --config configs/public-download.yaml` 和 `uv run xet-exp validate --run results/<run-id>`。这次运行的原始数据在 [**results/20261128T134909Z-66095d93**](https://github.com/PokIsemaine/xet-storage-experiments/tree/8458267e9a0d473c88b5060d849bad5f3cab7bab/results/20261128T134909Z-66095d93)。Manifest 还记录了 Python 3.12.12、huggingface_hub 2.5.0、hf_xet 1.8.0、OS 和 CPU 信息。

示例保留客户端和平台版本，是因为它们界定了结果边界；完整依赖锁、运行参数、日志字段和环境清单仍应链接到仓库，而不是继续扩写正文。判断一个细节该不该留下，可以问：删掉它之后，读者是否仍能判断结果是否可信、是否适用于自己的场景？如果还能，就把它移回仓库。

### 实验章节按证据链排序

正文中的实验默认按“核心端到端实验 → 消融实验 → 可扩展性实验 → 敏感性分析实验”展开。先证明完整方案在主动场景下有效，再解释收益来自哪些设计，然后检查扩大规模后结论是否成立，最后暴露关键设置和失效边界。没有某类实验时省略对应内容，不要为了凑顺序虚构；其余类别保留相对顺序。

不要用敏感性分析或调参结果代替整体效果和归因证据。顺序需要调整时，说明前置依赖，例如必须先校准测量方法。

### 正文复现块不要变成 manifest

正文只放读者决定“是否继续运行、能否运行、如何判断结果可信”所需的信息；完整机器清单放在实验仓库的 `REPRODUCE.md` 或 `results/manifest.json`。

| 位置            | 应放内容                                                                                       |
| --------------- | ---------------------------------------------------------------------------------------------- |
| 文章复现块      | 复现等级和范围、代码/数据/结果入口、快速命令、成功标准、完整复现路径与硬件类别、影响判断的限制 |
| `REPRODUCE.md`  | image digest、主机/内核/磁盘/NIC、workload 参数、seed、warm-up、重复次数、完整命令和获取权限   |
| `manifest.json` | 版本、运行配置、指标、产物路径、checksum 和每次运行记录                                        |

完整 digest、CPU 型号、内核参数和参数表可能对复现很重要，但不适合全部塞进正文。读者先要判断“能不能跑、能跑到哪一步、结果是否可信”；需要这些细节时，再跟随链接进入实验仓库。

正文保留“8 vCPU、32GB、NVMe、独立实例”这类硬件类别和数量是合理的，因为它影响读者是否愿意启动完整复现、需要多少预算。它不能单独构成环境证据，因此同一块里必须链接到完整的主机、内核、磁盘和 workload 清单。

### 快速验证不要承诺完整性能结果

“预期结果”必须区分成功信号和基准指标。快速验证的预期结果是命令退出码、产物文件、必需字段和基本范围，例如 `results/manifest.json` 已生成且 `throughput_ops_s > 0`。它不要求读者复现作者主机上的绝对吞吐或 p95。

把 `throughput=12400 ops/s`、`p95=8.2 ms` 和 `±5%` 紧跟在快速验证命令后面，会让读者误以为换一台机器跑 smoke 也必须得到这些数字。绝对性能属于完整复现，而且只有在相同主机类、相同 workload、相同调优和重复测量下才适合设置容差。没有 run-to-run 波动数据时，`±5%` 是伪精确，应改成单次观测或相对趋势。

## 交付前自检

- [ ] 实验代码和完整环境在独立仓库，博客仓库没有可执行工程的副本。
- [ ] 代码、数据、环境和原始结果都固定到不可变版本。
- [ ] 文章明确写出复现等级，没有把交互展示写成完整复现。
- [ ] 优先提供了固定到 commit 的可执行 notebook，且 Colab 链接没有指向 `main`。
- [ ] 一键入口从干净会话实际打开并运行到成功信号，限制已披露。
- [ ] 没有一键入口时，说明了原因，并给出容器或本地命令。
- [ ] 冒烟命令和完整命令分开，成功信号、耗时和完整复现的运行条件明确。
- [ ] 快速验证没有把作者主机的绝对性能或未经测量的 `±5%` 容差当作通过条件。
- [ ] 非模型实验记录了主机、内核、存储、网络和 workload 条件，且没有用 Colab 结果冒充系统性能。
- [ ] 正文数字、图表和 TLDR 能对应到结果清单或原始产物。
- [ ] 正文只保留关键配置和分析结论，完整环境、参数、命令和日志链接到固定版本的实验仓库。
- [ ] 数据许可、隐私、凭据和配额限制已说明，并给出可公开的最小替代路径。
- [ ] 博客中的展示数据快照有来源、生成时间和必要校验信息。
- [ ] 无法验证完整复现时，文章明确说只验证了哪一步。

## 常见失败

- 代码链接指向 `main`，文章发布后结果和实现已经变化。
- 只提供 Space 或预制 demo，没有能按步骤运行的 notebook。
- “Open in Colab” 能打开 notebook，但第一个单元就因依赖或路径失败。
- 用 Colab 或免费 Space 跑系统基准，却没有说明虚拟化、CPU 配额和 I/O 差异。
- 只给“在某台服务器上测试”，没有实例类型、内核、磁盘、网络和重复次数。
- Hugging Face Space 只运行预制 demo，文章却声称读者能重跑实验。
- 云端入口依赖作者私有 token、挂载盘或数据集权限。
- 文章只给汇总表，没有配置、seed、日志和原始输出。
- 正文逐项抄写 dependency pins、cache 清理、seed、重复次数和 manifest 字段，却没有说明这些设置为什么影响结论。
- 一键入口需要付费 GPU，但文章没有说明费用和替代路径。
- 博客仓库复制了一份结果 CSV，却没有来源、转换脚本或版本。
- 为了“可复现”把大数据和权重提交进 Git，反而让 clone 和部署失败。
