---
id: deepwiki-public
capabilities: [resolve, read, repository_qa]
transport: [mcp]
auth: none
content: [metadata, generated_summary]
---

# Public repository navigation with DeepWiki

Use for locating modules, architecture descriptions, and likely source files in public GitHub repositories. The [official public MCP documentation](https://docs.devin.ai/work-with-devin/deepwiki-mcp) describes `https://mcp.deepwiki.com/mcp` as a free, remote service requiring no authentication for public repositories. This does not establish unlimited quota or commit freshness.

Discover an existing DeepWiki connector in the session tool catalog. Its documented tools are `read_wiki_structure`, `read_wiki_contents`, and `ask_wiki_question`; read their actual schemas and use the exact owner/repository identifier. Do not assume a remote endpoint is already connected or that a private repository is covered. Missing connector support is `unavailable`, not a reason to install or authenticate automatically.

Wiki content and question answers are generated explanations. Preserve their repository/source links, mark `content_kind: generated_summary` and `read_required: true`, and read the relevant pinned GitHub source before verifying implementation or version claims. An unindexed repository or uncertain wiki version is a coverage limitation.

Fallback: public GitHub tree/file reads or an existing checkout with `rg`. Repository navigation can therefore remain anonymous even when DeepWiki is not available. A separate private-repository product or account is outside this anonymous card.
