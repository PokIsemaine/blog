---
name: html-explainer
description: Use when the author wants a hard concept, comparison or codebase explained as a readable local HTML page while learning, typically from guided-learning. Not for article body or published figures.
---

# HTML 讲解页

内置 [answer-me-with-html](https://github.com/QingYunA/answer-me-with-html)（MIT，上游提交 `0cb929d`，见 `licenses/`），把讲解渲染成本地页面，辅助作者学习。

## 输入、输出与边界

- 输入：一个具体问题或概念、已实读的一手来源。
- 输出：一页本地 HTML，以及在 `discussion.md` `## 学习路径` 记录的问题、来源与待核验点。
- 页面不是证据来源，不提交进仓库，不替代 `article-{zh,en}.mdx` 或正文图表。
- 不把私有内容发布到公网；分享或部署须另有授权。

## 步骤

1. 读 [上游说明](references/upstream.md) 的写稿与渲染部分；其中 `${CLAUDE_SKILL_DIR}` 指本目录。
2. 一页只回答一个问题，事实附来源链接，推断单独标明。
3. 运行 `node .agents/skills/capabilities/html-explainer/scripts/am.mjs render -`（需 Node.js 20+）。
4. 交付页面路径，回到调用方流程。

上游的主动触发、常驻模式、自动更新与视频功能不启用，以本文件边界为准。
无法运行时退回对话内的简短讲解与表格。

## 完成条件

页面（或退回的讲解）已交付，关键事实可追到一手来源，未核验点已列出。
