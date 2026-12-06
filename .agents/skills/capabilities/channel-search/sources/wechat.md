---
id: wechat
capabilities: [search, resolve]
transport: [http, browser]
auth: none
content: [metadata, snippet]
---

# WeChat public accounts

Use public indexed discovery or a known `mp.weixin.qq.com/s...` URL. Anonymous Sogou article/account responses were empty in the checked environment; report that failure. OpenCLI Weixin is an existing browser-context fallback for a selected article, not anonymous global search. Read [platform routes](../references/platform-search.md#wechat-public-accounts) before dispatch.

Search output is discovery material. Preserve canonical URLs and stable identifiers, record actual status and coverage, and invoke [source-read](../../source-read/SKILL.md) for a selected body or media read. This card does not install tools, import sessions, or claim current provider availability.
