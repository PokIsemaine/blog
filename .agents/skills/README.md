# Repository skills

本目录只保留博客专用 skill；跨项目能力通过原子 [myskills](atomic/myskills/SKILL.md) 路由到私有 `PokIsemaine/myskills`，不复制私有内容到公开仓库。

## 统一约定

- **所有 skill：** 明确触发条件、输入、输出、任务边界和完成条件；完成的是当前任务要求的交付，不默认扩成完整文章或实验。
- **Workflow：** 编排阶段顺序、分支、确认节点与交接；写明何时调用哪个原子 skill，以及接收什么结果。没有必要的原子调用时不强行拆分。
- **原子 skill：** 围绕一个明确子任务返回可核对结果，可以包含多个步骤，不接管整个文章生命周期。
- **规则与模板：** 内容验收及禁止/建议强度由 [review-rules](../../review-rules/README.md) 定义；可复制模板放 [example](../../example/)，skill 说明何时采用。方法步骤和输入输出留在 skill，不重复维护另一份内容规则。
- **授权与依赖：** 沿用已有任务授权，不重复确认、不自行扩张。依赖缺失时说明未完成部分，提供能执行的替代路径；计划、静态核对和实际运行分别报告。

不要求每个入口照抄固定章节或重复本约定，以能找到并执行这些信息为准。按责任划分目录，不按文件长度或步骤数量分类。

## Workflow skills

| Skill                                                                            | 输入 → 输出                                           | 分支与交接                                                                    |
| -------------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| [blog-writing](workflow/blog-writing/SKILL.md)                                   | 主题/修订任务 → 当前阶段的 flow、正文、预览或发布结果 | 讨论 → flow 确认 → 中文确认 → 翻译/获授权发布；按需调用下列原子能力和实验流程 |
| [reproducible-experiment](workflow/reproducible-experiment/SKILL.md)             | 实验主张/结果 → 复现计划或固定证据与验证入口          | 按本地/容器/托管、计划/实跑分支；共享能力经 myskills 路由                     |
| [content-expression-experiment](workflow/content-expression-experiment/SKILL.md) | 表达实验问题 → 协议或独立评价报告                     | 区分对象/方法、判定/生成、设计/运行；调用编辑原子 skill，实跑交由复现流程归档 |

## Atomic skills

| Skill                                                                          | 输入 → 输出                                    | 责任边界                                       |
| ------------------------------------------------------------------------------ | ---------------------------------------------- | ---------------------------------------------- |
| [content-expression-ablation](atomic/content-expression-ablation/SKILL.md)     | 稳定文本、受保护信息 → 保真编辑及检查          | 只处理表达；完整实验交回 workflow              |
| [interactive-experiment-figure](atomic/interactive-experiment-figure/SKILL.md) | 读者问题、证据 → 形式选择、设计卡或核验        | 交互没有增量时交付静态替代；不默认实现或发布   |
| [knowledge-gap-issue](atomic/knowledge-gap-issue/SKILL.md)                     | 陌生概念与上下文 → 解释、归位、草稿或 issue    | 不因“不懂”自动授权外部写入；不跨讨论阶段改正文 |
| [myskills](atomic/myskills/SKILL.md)                                           | 能力需求 → 已核验并读取的共享 skill 或依赖缺口 | 定位与路由，不接管原任务或复制私有内容         |

CI reviewer 由 `.github/ai-review.json` 配置，自动加载 `review-rules/`，不另维护一份内容规则。

## 安装共享 skill（按需）

先准备位于 `$MYSKILLS_HOME`、仓库根目录的 `../myskills` 或 `~/myskills` 的 checkout，并核对 origin。安装脚本只建立链接，不负责 clone；只有任务需要安装时使用：

```sh
scripts/install-myskills-skills.sh --dry-run research multi-search
scripts/install-myskills-skills.sh research multi-search
scripts/install-myskills-skills.sh --check research multi-search
```

目标为 `${CODEX_HOME:-$HOME/.codex}/skills`，不写本仓库。名称冲突时先检查已有 skill，不自动加 `--force` 覆盖环境。
