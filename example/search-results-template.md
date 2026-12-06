# 搜索结果模板

用于 [channel-search skill](../.agents/skills/capabilities/channel-search/SKILL.md) 的搜索交接。结果按渠道分组，只记录搜索到的来源，不判断正文；读取交给 [source-read skill](../.agents/skills/capabilities/source-read/SKILL.md)。

交付：默认写入调用方 research 目录的 `search-results.md`，返回路径；调用方明确要求 chat-only 时，才只交付同结构正文。

```markdown
# 搜索结果：<gap>

- 时间：
- 预算：请求 / 返回 / 已读页数

## <channel_id> · <route>

- 凭据：
  - `query="..." · access=anonymous · status=ok · requests=3/5 · returned=3 · pages=1`
  - `query="..." · access=... · status=... · requests=... · returned=... · pages=... · error="HTTP 403 / login wall / timeout"`
- 限制 / 失败原因：

| #   | 标题 | 一句话概述 | 链接 | 发布者·日期 | 类型                      | 处理               |
| --- | ---- | ---------- | ---- | ----------- | ------------------------- | ------------------ |
| 1   |      |            |      |             | 文章 / 代码 / 视频 / 评论 | 读取 / 跳过 / 待定 |

## 未覆盖 / 失败

- 渠道 / 查询 / 具体原因：

## 建议读取

- 来源：
- 单元 / locator：
- 预算：
```

每个渠道一节；空结果和访问失败也保留。失败原因写 HTTP 状态、登录墙、超时、限流、空结果、解析失败或访问被拒，不只写 `status`。链接填 canonical URL；没有 URL 时填平台稳定 ID，例如 BV 号或仓库名。概述只写来源内容或相关性的一句话，不作为正文证据；镜像或转载在概述后标注。处理填读取、跳过或待定，选定来源的读取单元写在“建议读取”。
