---
name: topic-intake
description: Use when a blog issue or idea has sparse description or few/no primary references. Clarifies scope, gathers primary sources, diagnoses author familiarity, and routes either to blog-writing or guided-learning.
---

# 选题接入与认知诊断

将信息稀少、缺少参考资料的 issue 收敛为可写或待学的起点；不直接写正文，不跳过资料核验。

## 输入、输出与边界

- 输入：issue URL/正文、仓库已有文章与 issue、用户当前约束。
- 输出：澄清记录（写入 `content/blog/<slug>/discussion.md` 或 issue 评论）、3–6 篇一手参考资料与读取凭据、3–5 个认知诊断题及分流结论（进入 `blog-writing` 或 `guided-learning`）。
- 不依赖 issue 表单模板；信息不足时由助手主动补充并提问，不把查资料工作推给作者。

## 步骤

1. **只读核对现状。** 读取 issue 与相关 PR/文章/讨论，确认不是重复选题，列出已明确项与缺失项（读者、问题、边界、目标产出）。
2. **主动澄清与补资料。** 先就影响范围的缺口提出精简编号问题（每条附 `➡️` 推荐默认值）；同时调用 [research](../../workflow/research/SKILL.md) 收集并实读 3–6 篇一手高信度来源（官方文档、论文、规范、源码或原始结果），带回读取凭据与版本范围，不堆二手聚合页。
3. **基于资料做认知诊断。** 依据实读的一手来源提出 3–5 个机制、边界或取舍问题（不是查百科定义的填空题），判断作者对核心机制和关键权衡的熟悉度；用户不会的直接标为“待学”。
4. **分流交接。**
   - 熟悉核心机制并能说出信息增量 → 进入 [blog-writing](../../workflow/blog-writing/SKILL.md) 讨论与大纲收敛。
   - 存在关键概念不熟悉或只能复述二手结论 → 先转入 [guided-learning](../guided-learning/SKILL.md)，掌握后再回到 `blog-writing`。

## [Human-in-the-Loop] 认知自评与分流

- **触发：** 已备好澄清问题、一手资料清单与 3–5 个诊断题。
- **助手先完成：** 查重、拉取并核验一手来源、给出推荐默认范围和诊断题。
- **作者最小输入：** 按编号确认范围与推荐项，并简短回答诊断题（不熟直接答“不熟”）。
- **恢复条件：** 根据回答写入 `discussion.md` 并路由至 `blog-writing` 或 `guided-learning`。
- **减负：** 资料搜集与查重由助手完成；不要求作者先填长表单。

## 完成条件

范围与读者任务明确，3–6 篇一手来源均有读取凭据，诊断题已给出结论并明确下一步（写作或学习），无捏造阅读情况。
