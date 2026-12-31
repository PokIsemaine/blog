---
name: guided-learning
description: Use when the author is unfamiliar with a topic's core mechanisms or trade-offs before writing a blog post. Builds a structured learning path in discussion.md and gates entry back to blog-writing.
---

# 写前学习流程

在作者对选题尚不熟悉时，先围绕一手资料建立可核验的心智模型，再进入博客写作。不直接撰写正文，不以二手摘要替代精读。

## 输入、输出与边界

- 输入：来自 [topic-intake](../topic-intake/SKILL.md) 的认知缺口、已实读一手资料清单、作者可用时间。
- 输出：写入 `content/blog/<slug>/discussion.md` 的 `## 学习路径` 小节、问答/小实验核验记录，以及“可进入写作 / 继续补学”的退出判断。
- 不修改 `article-{zh,en}.mdx`；学习过程记录留在 `discussion.md`，避免污染正文。

## 步骤

1. **建立最小学习路径。** 在 `discussion.md` 的 `## 学习路径` 列出 3–5 个核心概念/机制、按由浅入深排列的一手资料精读顺序，以及需要区分的关键对比或误区。
2. **分段互动带学。** 每次聚焦一个概念：结合一手来源解释机制、给最小例子或对比表，并按需设计可本地验证的小实验；难以用对话讲清时用 [html-explainer](../html-explainer/SKILL.md) 生成讲解页；记录作者仍卡住的点（需要独立立项的副概念交给 [knowledge-gap-issue](../knowledge-gap-issue/SKILL.md)）。
3. **复述与反例检验。** 请作者用自己的话回答：核心机制怎么运转、与相邻方案的关键取舍是什么、哪类条件下结论会失效、本文能带来什么原创信息增量。
4. **交回写作。** 缺口闭环后标记为“可进入写作”，交回 [blog-writing](../../workflow/blog-writing/SKILL.md)；仍不熟则继续针对性补学或收窄选题。

## [Human-in-the-Loop] 理解度确认

- **触发：** 学习路径已准备，或某阶段学习完成准备评估是否进入写作。
- **助手先完成：** 拆解概念顺序、摘出关键原文位置、准备自检问题与可选小实验。
- **作者最小输入：** 完成精读或实验后，用自己的话回答核心机制、边界与信息增量。
- **恢复条件：** 回答无关键概念混淆且明确信息增量后，恢复 `blog-writing` 讨论/大纲阶段。
- **减负：** 不整篇照抄文档；一次只学一个核心概念，按作者实际卡点动态跳过已熟部分。

## 完成条件

`## 学习路径` 已落盘到 `discussion.md`，关键缺口均有精读或验证记录，作者已明确确认掌握程度与是否回到 `blog-writing`。
