---
name: grilling
description: Use when a plan, issue, topic, outline, or design must be stress-tested before acting, including triggers such as "grill me", "拷问我", "压测这个想法", "追问到底". Interviews the author over a design tree, looks up facts itself, and asks only decisions the author owns.
---

# 追问压测

把待定的选题、issue、大纲或方案当成设计树，逐轮追问到没有未说明的假设。用于写作前的方向压力测试和 issue 完善，不用于单次事实核对。

## 输入、输出与边界

- 输入：待压测对象、已知事实与来源、作者可投入的时间、已有确认与授权。
- 输出：决策清单（已定／未定／建议）、仍缺的证据或阅读、下一步（进入 `discussion.md` 大纲、`guided-learning` 或 `needs-info`）。
- 只追问，不写正文、不建 issue、不改 label；事实由助手查，决策等作者回答。

## 做法

1. **先立树。** 把对象拆成互相依赖的决策节点：资料与阅读、主张与边界、读者与产出、范围与验收。只保留会改变结论、范围或成本的分支。
2. **先查事实。** 能从文件、来源、命令或公开资料确认的，自己查并记录来源；不把可查事实变成问题。查不到的标成缺口，不猜。
3. **逐轮问 frontier。** 只问前置决策已定的问题；依赖本轮另一个未答问题的，放到下一轮。默认一次一问；问题彼此独立且较多、作者明确要求时，一次给出整轮编号问题，每条附 `➡️` 推荐答案，作者可按编号回答。
4. **只问决策与判断。** 资料轮问来源之间的冲突、作者承认的限制与主张是否冲突、哪条证据会推翻它；不问助手自己能查的数字。偏好类问题给默认值和取舍，作者只需否定或调整。
5. **答不上来就停在那条分支。** 需要看渲染、原型或实验才能回答的，标为不可访谈，先做最小验证或转 `needs-info`，不反复换措辞。
6. **收敛。** frontier 空了且作者确认理解一致才结束；不设问题上限，也不为凑数提问。决策写回现有 `discussion.md` 或 issue 评论，不另建记录文件。

## [Human-in-the-Loop] 作者回答

- **触发：** frontier 上有需要作者决定或判断的问题。
- **助手先完成：** 查完事实，列出本轮问题、推荐答案和依赖关系。
- **作者最小输入：** 按编号确认或修改推荐答案；不知道就说不知道。
- **恢复条件：** 收到回答后重算 frontier，只继续受影响的分支。
- **减少参与：** 事实、格式和查重由助手做；一轮一次提交；同一决策不重复问。

## 完成条件

设计树没有未访问分支；已定决策有作者确认，未定项有具体缺口和恢复条件；没有把助手推断写成作者决定。

## 来源

方法改写自 mattpocock/skills 的 `grilling` / `grill-me`（MIT，commit `c31e169`）：https://github.com/mattpocock/skills
