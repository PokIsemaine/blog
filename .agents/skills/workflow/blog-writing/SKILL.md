---
name: blog-writing
description: Use when writing, revising, translating, or publishing article artifacts under content/blog/ in this bilingual MDX blog. Not for review-rules, skill-only, or repository-documentation changes.
---

# 博客写作

协调低信息选题接入、学习、讨论与大纲、中文稿、翻译与发布。内容验收由 [review-rules](../../../../review-rules/README.md) 定义，模板在 [example/](../../../../example/)，创作边界细则见根目录 [AGENTS.md](../../../../AGENTS.md)。

## 输入、输出与边界

- 输入：issue 或主题、目标读者、现有文章与证据、当前阶段和已有授权。
- 输出：讨论与大纲（`discussion.md`）、已校验的正文预览，或获授权的发布结果。
- 默认中文先行、`status: draft`；中文稿确认后才翻译，发布需明确授权。
- **Agent 创作边界：** `content/blog/<slug>/article-{zh,en}.mdx`（及存量 `{zh,en}.mdx` / `flow.md`）由人落笔；agent 只写 `discussion.md`、`references.bib` 与 `data/`，正文草稿与替换提案放 `drafts/article-<lang>.v<N>.mdx`（不放 `discussion.md`）。例外仅限当前任务显式指名文件授权。
- 只改表达走 `content-expression-ablation`；不改文章而只改规则/skill/文档时不进入本流程。

## 准备与写前目标

读 [README](../../../../README.md) 的写作与组件章节及适用 [review-rules](../../../../review-rules/README.md)。每次写大纲、正文或图表前，按[生成前的验收目标](../../README.md#生成前的验收目标)把适用 `RR-*` 规则落实到 `discussion.md` 或编辑说明；`<Note>` 少用且每条只讲一件事，次要内容优先删除，证据型来源统一写入 `references.bib` 并用 `<Cite id="..." />`。

## 阶段与确认节点

0. **选题接入与认知诊断（无模板 issue）。** issue 信息稀少或缺少参考资料时，调用 [topic-intake](../../capabilities/topic-intake/SKILL.md) 主动提问并补一手来源；作者不熟则先走 [guided-learning](../../capabilities/guided-learning/SKILL.md)，掌握后再继续。
1. **类型与信息增量。** 按[原创贡献](../../../../review-rules/01-article/general.md)核对 `argument`、`practice` 或 `tutorial`（[教程规则](../../../../review-rules/01-article/tutorial.md)）。模糊方向调 [brainstorming](../../capabilities/brainstorming/SKILL.md)，主线争议调 [grilling](../../capabilities/grilling/SKILL.md)。
2. **讨论与大纲收敛（取消独立 `flow.md`）。** 在 `content/blog/<slug>/discussion.md` 用[讨论模板](../../../../example/discussion-log-template.md)记录资料（需要补证调 [research](../research/SKILL.md)）、假设、反例与拟定大纲小节 `## Flow`（核心、读者、workload、章节、证据与范围）。
3. **[Human-in-the-Loop] 确认大纲。** 作者确认 `discussion.md` 中的 `## Flow` 并标为 `confirmed` 后才展开正文；主线或范围变化只重确认差异。
4. **中文正文由作者落笔。** 作者按[正文模板](../../../../example/body-writing-template.md)（含组件速查、`mermaid` 的 `title`/`caption` 写法与可选 `<mark>` 重点标注）写入 `article-zh.mdx`（`lang: zh`、`status: draft`）；agent 至多在 `content/blog/<slug>/drafts/article-<lang>.v<N>.mdx` 提供未应用草案。
5. **校验、预览与 [Human-in-the-Loop] 中文定稿。** 运行 `npm run validate`、构建与开发预览 `/zh/blog/<slug>/`，并在 review 报告保留网页预览 URL（未启动须标明）；审阅须由独立并行审稿 agent 执行（`reviewer-structure` / `reviewer-evidence` / `reviewer-expression` / `reviewer-presentation` / `reviewer-occam`），作者自审无效。
6. **翻译。** 中文稿 settled 后，agent 提交英文提案，作者创建 `article-en.mdx`（同 slug、`lang: en`、`status: draft`）并复验。
7. **[Human-in-the-Loop] 发布授权。** 仅在明确授权对应版本与语言时执行发布清单（将 `status: draft` 改为 `status: published`、删除该语言的 `drafts/` 文件、确认 `date` 是否更新为发布日、若属系列则核对 `series.yaml`）并跑 `npm run build && npm run test:export` 核验产出；发布授权不蕴含 merge。

## [Human-in-the-Loop] 介入点

| 节点                             | 助手先完成                                     | 作者最小输入                     | 恢复条件              |
| -------------------------------- | ---------------------------------------------- | -------------------------------- | --------------------- |
| 关键约束/认知自评（Stage 0 / 1） | 查重、补一手来源、给推荐项与诊断题             | 确认范围与诊断结果（不熟转学习） | 写入 `discussion.md`  |
| 确认/变更大纲（`## Flow`）       | 完整拟定大纲或变更差异写入 `discussion.md`     | 确认或指出调整处                 | 标 `confirmed` 后写稿 |
| 中文定稿                         | 预览、检查、量化指标、并行 review 与未应用提案 | 自行修订并确认或列未决项         | settled 后进入翻译    |
| 发布授权                         | 版本、语言、状态变更、检查与限制清单           | 决定是否发布指定版本与语言       | 授权后执行并核验导出  |

## 按需调用与交接

- 知识缺口归位：[knowledge-gap-issue](../../capabilities/knowledge-gap-issue/SKILL.md)
- 表达保真删改：[content-expression-ablation](../../capabilities/content-expression-ablation/SKILL.md)
- 图形设计与审计：[figure-making](../figure-making/SKILL.md)
- 实验与固定证据：[experiment](../experiment/SKILL.md)
- 跨项目共享编辑/审阅：[myskills](../../capabilities/myskills/SKILL.md)

## 校验与完成条件

- 文档/讨论：对改动文件运行 Prettier 检查与 `npm run validate`。
- MDX 正文：加跑 `npm run build` 并核对实际开发预览页面；代码/发布加跑 `npm run lint`、`npm test`、`npm run typecheck`、`npm run test:export`。
- 审阅报告使用 [review 结果模板](../../../../example/review-result-template.md)；未验证渲染或外部证据如实记待核验/incomplete。
