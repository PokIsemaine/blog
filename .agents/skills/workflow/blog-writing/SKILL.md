---
name: blog-writing
description: Use when writing, revising, translating, or publishing articles under content/blog/ in this bilingual MDX blog.
---

# 博客写作

协调讨论、flow、中文稿、翻译和发布。内容验收由 [review-rules](../../../../review-rules/README.md) 定义，可复制模板在 [example/](../../../../example/)，本入口只规定阶段与交接。

## 输入、输出与边界

- 输入：用户的主题或修改目标、目标读者、现有文章与证据、已确认的 flow、当前阶段和已有授权。
- 输出：当前任务范围内的讨论记录、待确认/已确认 flow、经过校验的正文与预览，或已获授权的发布结果。
- 新文章默认中文先行、`status: draft`；中文稿确认后才翻译，发布需要明确授权。用户明确指定其他语言或顺序时沿用其要求。
- 只改表达时进入原子编辑分支；改变主线、证据链或范围时回到讨论与 flow。询问或事实核对不自动授权正文修改。

## 准备

读 [README](../../../../README.md) 的写作、TLDR 和组件章节，以及 review-rules 索引及其各层规则，区分禁止项与建议；再核对已有文章和当前 flow。只有修改元数据或组件时才额外查 `src/lib/schema.ts`、`src/components/blog/mdx.tsx` 和 `scripts/validate-content.ts`。

## 阶段与确认节点

1. **确定任务分支与文章类型。** 新选题或主线变化先按[原创贡献](../../../../review-rules/01-article/original-contribution.md)核对信息增量。`argument` 交付有证据的判断，`practice` 交付一手产物、可比评测和复用边界；细则见[实践规则](../../../../review-rules/01-article/practice-report.md)。仅翻译或局部编辑沿用已确认选题，不重新走选题门。
2. **讨论。** 用[讨论模板](../../../../example/discussion-log-template.md)记录问题、资料、假设、反例和备选方向。此阶段只更新 `content/blog/<slug>/discussion.md`，只读 `zh.mdx` / `en.mdx`。证据或任务信息缺失时记录缺口，不用猜测填补。
3. **收敛 flow 并确认。** 按类型选[论证 flow](../../../../example/article-flow-template.md)或[实践 flow](../../../../example/article-flow-template-practice.md)。明确标题、稳定 slug、读者、主线、代表性场景/workload、证据与范围；按模板保留需要的证据映射与产物入口。确认前只交付文章核心与章节安排。用户确认后记录 `confirmed`，再展开段落与句间 flow 或正文交接表。主线、证据链或范围变化要重新确认。
4. **交付中文正文。** 按[正文模板](../../../../example/body-writing-template.md)把已确认的 flow 写入 `zh.mdx`，使用 `lang: zh`、对应 `type`、稳定 `slug` 和 `status: draft`。只使用已选核心与支持材料；次要材料留在讨论。做反向提纲核对章节、段落与句间推进。身份变更按[标题与 slug 规则](../../../../review-rules/01-article/title-slug-alignment.md)处理。
5. **校验、预览并等待中文反馈。** 按下表执行检查；运行开发服务器，以实际端口打开 `/zh/blog/<slug>/` 并核对真实渲染页面。交付文件路径、可点击预览、已完成检查、证据限制与未解决问题。中文稿尚未确认时停在这里。
6. **翻译。** 中文稿确认且任务包含翻译时生成 `en.mdx`；相同 slug，`lang: en`，默认 draft。保留数字、引用、术语、范围与证据强度，标题、描述和 TLDR 按目标语言重写；中文有实质修改时同步检查译文，再校验和预览。
7. **发布。** 只有当前任务已明确授权发布才改对应语言的状态，执行构建与导出检查。两种语言可分别发布；发布授权不自动包含 merge。PR 按[关联规则](../../../../review-rules/06-other/pr-issue-link.md)链接 issue，核验实际发布结果后再报告成功。

系统设计主题在讨论与 flow 阶段可配合[系统设计写作模板](../../../../example/system-design-writing-template.md)，选择方案推导或真实系统演进的展开方式；它补充现有 `argument` / `practice` flow，不新增文章类型或确认节点。Flow 确认后再展开关键设计小节与图。

## 按需调用与交接

| 触发                                   | 调用                                                                                      | 接收结果                                                |
| -------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| 需要外部研究、检索、审阅或通用图形能力 | 原子 [myskills](../../atomic/myskills/SKILL.md)                                           | 已核验的共享 skill 路径与能力边界，或依赖缺口           |
| 已有稳定文本，只调整表达               | 原子 [content-expression-ablation](../../atomic/content-expression-ablation/SKILL.md)     | 保真删改、未采用项及验证限制                            |
| 不理解的概念需要判断放在哪里           | 原子 [knowledge-gap-issue](../../atomic/knowledge-gap-issue/SKILL.md)                     | 简短解释、文章内放置建议、已有 issue 或获授权的新 issue |
| 需要判断交互图是否有价值               | 原子 [interactive-experiment-figure](../../atomic/interactive-experiment-figure/SKILL.md) | 形式选择、设计卡与核验结果                              |
| 文章报告实验或实践评测                 | workflow [reproducible-experiment](../reproducible-experiment/SKILL.md)                   | 固定证据、运行入口、验证范围；写正文前明确这些入口      |
| 用户要求受控表达实验                   | workflow [content-expression-experiment](../content-expression-experiment/SKILL.md)       | 计划或实测报告；不把一次编辑当作读者效果证据            |

正文图形素材在讨论中登记来源、许可与修改计划；选入正文后落地到 `public/blog-assets/<slug>/` 并使用根相对路径，核验方法按[图片规则](../../../../review-rules/05-presentation/figures/image.md)。原子 skill 不改变当前讨论/正文阶段。

## 校验与完成条件

| 改动                   | 检查                                                                        |
| ---------------------- | --------------------------------------------------------------------------- |
| Markdown 计划或文档    | 对改动文件做格式检查，运行 `npm run validate`                               |
| MDX 正文               | 格式检查、`npm run validate`、`npm run build`，并核对开发预览               |
| 组件或代码，或准备发布 | 加跑 `npm run lint`、`npm test`、`npm run typecheck`、`npm run test:export` |

使用项目 Prettier 格式化本次改动文件，避免全仓格式化带出无关修改。开发预览可以包含 draft，生产导出仍排除 draft。无法启动或查看预览时交付现有结果并说明待核验，不把文件路径当作已验证网页。

当前阶段的交付物和检查齐备、未验证部分已说明即完成本阶段；等用户确认本身是有效交接，不自动推进到翻译或发布。仅做表达修改时，修改已授权的正文并复查，不重新创建整套讨论；发现主线变化则退回 flow。

审阅用 [review 结果模板](../../../../example/review-result-template.md)，按规则强度报告结论；禁止项未解决不得报 accept。缺少资料、工具或共享 skill 时说明具体依赖和可执行替代方法，沿用已有授权继续可独立完成的工作，不扩大任务。
