# 实验仓库与结果清单

本参考给出一个最小契约。按实验类型调整目录和字段，但不要省略代码版本、环境、数据、命令、seed、指标和原始产物。

## 推荐布局

```text
blog-<slug>-experiment/
  README.md
  REPRODUCE.md
  environment/
    Dockerfile
    devcontainer.json
    lockfile
  configs/
    smoke.yaml
    full.yaml
  src/
  scripts/
    smoke.sh
    run.sh
  data/
    README.md
  results/
    manifest.json
    raw/
  artifacts/
```

- `scripts/smoke.sh` 使用小样本或内置 fixture，只验证环境、输入和核心路径。它应在几分钟内结束，并打印可判定的成功信号，不承诺完整基准的绝对指标。
- `scripts/run.sh` 运行文章主结论对应的完整实验。它读取固定配置，不依赖手工修改路径。
- `data/README.md` 说明公开数据、申请流程、许可、预期大小、校验值和本地缓存位置。不要把大型数据提交进 Git。
- `results/raw/` 保存日志、逐次运行指标和失败结果；`results/manifest.json` 是文章数字和产物的索引。
- `REPRODUCE.md` 保存不需要出现在文章正文中的机器、环境、负载和完整运行细节；`README.md` 负责概览和快速入口。

## README 模板

```markdown
# <Experiment name>

Article: <blog URL>
Claim tested: <one sentence>
Reproduction level: interactive demo / smoke test / full result

## Quick start

- Hosted notebook: <URL pinned to a commit, login and hardware requirements>
- Interactive demo: <optional Space URL>
- Local environment: `docker build ...`
- Smoke command: `./scripts/smoke.sh`
- Smoke success signal: <exit code and output artifact/field>
- Typical runtime: `<minutes on stated hardware>`

## Full reproduction

- Command: `./scripts/run.sh --config configs/full.yaml`
- Requirements: <hardware class, memory, disk, estimated time>
- Exact environment, data access, seeds, workload and measurement protocol: [REPRODUCE.md](REPRODUCE.md)
- Outputs: <paths to manifest and raw results>

## Scope

<What this experiment does and does not support.>

## Licenses and privacy

<Code, data, model and service constraints.>
```

## `REPRODUCE.md` 模板

````markdown
# Reproduction details

## Immutable references

- Code: <commit or tag>
- Image: <image@sha256:digest>
- Data: <name, revision, checksum, access instructions>

## Environment

- Instance: <type, CPU, memory, disk, NIC, isolation>
- OS and kernel: <version, kernel config, boot arguments>
- Storage: <filesystem, mount options, cache state>
- Network: <topology, MTU, congestion control, clock source>

## Workload

- Generator: <name and version>
- Parameters: <full command or config pointer>
- Warm-up: <duration or iterations>
- Repetitions: <count and run order>
- Seeds: <values or config pointer>

## Full run

```sh
./scripts/run.sh --config configs/full.yaml
```

- Expected outputs: <manifest, raw directories>
- Measurement and outlier handling: <method>
- Access, cost and persistence limits: <details>
````

文章正文只链接 `REPRODUCE.md`，不要把整份模板复制进去。

## `results/manifest.json`

字段可以按需扩展，但已有版本和引用不能省略：

```json
{
  "schema_version": 1,
  "experiment_id": "buffer-pool-smoke",
  "claim": "The tested cache policy reduces p95 latency under the stated workload.",
  "code_ref": "git:0123456789abcdef",
  "environment": {
    "kind": "container",
    "image": "ghcr.io/example/experiment@sha256:0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
    "lockfile_sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
  },
  "host": {
    "kind": "vm",
    "instance_type": "example-8vcpu-32gb",
    "cpu": "8 vCPU, no SMT",
    "memory_gb": 32,
    "kernel": "Linux 6.8",
    "disk": "NVMe",
    "nic": "10 GbE",
    "isolation": "dedicated VM, CPU pinning"
  },
  "datasets": [
    {
      "name": "synthetic-workload",
      "revision": "v1",
      "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    }
  ],
  "commands": {
    "smoke": "./scripts/smoke.sh",
    "full": "./scripts/run.sh --config configs/full.yaml"
  },
  "runs": [
    {
      "variant": "candidate",
      "config": "configs/full.yaml",
      "seed": 0,
      "metrics": {
        "p95_latency_ms": 12.4
      }
    }
  ],
  "artifacts": [
    {
      "path": "results/raw/candidate-seed-0.jsonl",
      "sha256": "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    }
  ]
}
```

上面的 checksum 和 image digest 是占位符，必须替换为实际值。

文章中的每个实验数字都应能定位到 `runs` 或 `artifacts`。图表生成脚本也属于实验仓库；博客只保存最终图和生成时的输入版本。

## 文章复现块模板

```mdx
## 复现实验

- 复现等级：快速验证。验证依赖、数据读取和核心路径，不重跑完整性能基准。
- 代码版本：[`0123456`](https://github.com/<owner>/<repo>/tree/<commit>)
- 数据版本：[`<dataset>@<revision>`](https://huggingface.co/datasets/<owner>/<dataset>/tree/<revision>)
- 快速验证：[Colab notebook](https://colab.research.google.com/github/<owner>/<repo>/blob/<commit>/notebooks/<name>.ipynb)，约 2 分钟；或本地运行 `docker run --rm <name> ./scripts/smoke.sh`。
- 成功标准：命令退出 0，生成 `results/manifest.json`，核心指标有值且落在 smoke 配置的范围；不要求复现作者主机的性能数字。
- 完整复现：`./scripts/run.sh --config configs/full.yaml`，需要 1 × A100 40GB，约 2 小时；完整参数和主机要求见 [REPRODUCE.md](https://github.com/<owner>/<repo>/blob/<commit>/REPRODUCE.md)。
- 原始结果：[manifest](https://github.com/<owner>/<repo>/releases/download/<tag>/manifest.json)。
- 限制：完整结果依赖付费 GPU；免费入口只验证快速路径；作者主机上的绝对延迟不可直接外推。
```

模板中的数字和链接必须替换为真实值。不要把示例命令当作已验证结果。

正文不必写完整的 image digest、CPU 型号、内核参数和所有 workload 参数；把这些放进 `REPRODUCE.md` 和 manifest，正文保留入口、成功标准和限制。

非模型实验把入口和环境替换为对应的容器或 VM：

```mdx
## 复现实验

- 复现等级：快速验证。容器验证代码路径和示例负载，不替代同型号主机上的性能测量。
- 代码与结果：[实验仓库 `<commit>`](https://github.com/<owner>/<repo>/tree/<commit>)，原始结果见 [manifest](https://github.com/<owner>/<repo>/blob/<commit>/results/manifest.json) 和 `results/raw/`。
- 环境：预构建镜像 [`<tag>`](https://github.com/<owner>/<repo>/pkgs/container/<image>)；完整 digest、主机、内核和网络配置见 [REPRODUCE.md](https://github.com/<owner>/<repo>/blob/<commit>/REPRODUCE.md)。
- 快速验证：`docker compose run --rm bench make smoke`，约 5 分钟。
- 成功标准：命令退出 0，生成 `results/manifest.json`，负载完成且 `throughput_ops_s > 0`；smoke 不校验绝对吞吐或 p95。
- 完整复现：`docker compose run --rm bench make bench`，约 30 分钟；需要 8 vCPU、32GB、独立 NVMe 实例和 Linux 6.8。作者观测到的中位数为 `throughput=12400 ops/s`、`p95=8.2 ms`；只有同主机类、同 workload 和同调优下才按重复运行波动对照，不能把 `±5%` 当作 smoke 阈值。
- 限制：共享云主机的 I/O 和网络噪声会让绝对数值不可比；跨实例类型只能比较相对变化。
```

`8 vCPU、32GB、NVMe、Linux 6.8` 放在完整复现条目里，是为了让读者判断时间和预算，不是为了证明环境已经固定完整。镜像 digest、磁盘型号、文件系统、挂载参数、网络、workload、warm-up、重复次数和 seed 继续放在 `REPRODUCE.md`。

快速验证和完整复现应使用同一个固定镜像或 VM。若完整实验必须裸机，命令可以写 `make bench`，但文章要说明为什么容器或 VM 不适用。

若没有同一固定环境的重复测量，不要写 `±5%`。写作者单次/多次运行的实测值，并说明跨机器只比较相对趋势，比给出虚假的精确容差更有用。

## 云端入口验收

1. 用无痕窗口或另一个账号打开链接。
2. 记录登录、排队、构建和首次输出的实际耗时。
3. 从页面内的说明开始操作，不借助作者机器的命令历史。
4. 运行快速验证，核对成功信号、单位和必要范围。
5. 关闭会话后重新打开，确认不依赖未写明的持久状态。
6. 记录硬件、费用、配额和会话回收规则。
7. 如果只能验证公开 demo，把复现等级写成交互展示，并另行给出快速验证或完整复现路径。
