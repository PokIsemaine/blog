---
id: managed-retrieval
capabilities: [read, resolve, repository_qa]
transport: [mcp, http, cli]
auth: managed
content: [metadata, snippet, generated_summary, fulltext, source_code]
---

# Already authorized retrieval

Use as a fallback when a task-relevant anonymous route cannot provide adequate evidence, or when the caller explicitly requests an available connector. This card describes environment-managed authorization, not a promise that every underlying service is headless, anonymous, free, or installed.

Discover the session's relevant tools through its tool catalog/search and read their input contract. Check task scope, source access, known cost limits, returned content kind, and actual failures. Use existing authorization without asking for confirmation per ordinary query. New paid access, setup, login, or session changes are separate from using an existing tool.

For platform-specific existing-session and API candidates, consult [platform search routes](../../channel-search/references/platform-search.md); a documented command is not proof that its tool, browser session, or API grant exists here.

Possible adapters, only when actually available:

- A managed web search or document connector: discover, then read the original body. Preserve original URLs and source scope even when credentials are hidden by the environment.
- Context7: resolve the exact library/version before querying docs. Inspect the selected CLI/MCP's current access requirements; locate the original documentation passage. See [official documentation](https://github.com/upstash/context7#readme).
- DeepWiki's anonymous public MCP route has its own [source card](deepwiki.md); do not label it authenticated merely because it is MCP. Any private-repository account route needs separate access verification.

Do not silently send a query to a paid fallback because a provider name is invalid, a package is absent, or credentials are configured. Select a permitted route explicitly and include it in the coverage receipt. When neither permitted retrieval nor bounded uncertainty can satisfy the task, prepare the minimum access request described in [the research workflow](../../../workflow/research/SKILL.md).
