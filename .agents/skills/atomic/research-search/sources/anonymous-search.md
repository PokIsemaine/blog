---
id: anonymous-search
capabilities: [search]
transport: [http, cli]
auth: none
content: [metadata, snippet, generated_summary, fulltext]
---

# Anonymous web discovery

Use when a gap needs URL discovery and known sources are insufficient. Pick a currently available anonymous search route; this card does not make any one provider mandatory. Search output remains discovery material until its actual content and primary passages are checked.

For WeChat, Zhihu, Xiaohongshu, X, YouTube, Bilibili, and GitHub, read [platform search routes](../references/platform-search.md) only when relevant. It distinguishes public-index templates from native platform search and records which routes were actually tested.

AnySearch provides a direct HTTP route documented in its [official source](https://github.com/anysearch-ai/anysearch-skill/blob/90fc1b192892ce90af86ba1b88b13e931794af6c/scripts/anysearch_cli.py). A bounded anonymous query, requiring only an HTTP client, is:

```bash
curl --fail --silent --show-error --max-time 20 \
  'https://api.anysearch.com/v1/search' \
  -H 'Content-Type: application/json' \
  -H 'X-Anysearch-Client: skill/4.0.0' \
  --data '{"query":"Model Context Protocol official specification","max_results":3}'
```

This invocation sends no API key or browser session. Inspect the service's success/error envelope and per-item results, not HTTP status alone. Record original URLs, actual returned content kinds, provider limitations, and any missing dates. Do not assume a field named `content` is verbatim fulltext or that the highest-ranked page is current. Anonymous access has lower quotas; observe current server responses rather than promising free unlimited access. The research skill does not require the AnySearch package, installer, or updater.

If an existing `ddgs`/DuckDuckGo CLI or another public search tool is available, inspect its actual help/interface and use it as an alternative anonymous adapter. Do not install a dependency solely because it is listed here. A configured SearxNG instance may be another card, but its operator's access policy and JSON support need checking; a URL alone does not establish availability.

Fallback: narrow the query or search a known official/public repository directly; then use an already authorized search tool if adequate anonymous discovery is unavailable. Distinguish an empty result from timeout, block, quota, or parser failure. Read the located primary page using the public-web, GitHub, or papers card rather than automatically repeating search through a second engine.
