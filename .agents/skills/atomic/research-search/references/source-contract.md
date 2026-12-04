# Source cards

Read this when discovering, adding, or changing a source, or selecting a fallback. A card supplies retrieval instructions; it does not decide what a claim proves. A source can be an API, CLI, MCP tool, browser route, local corpus, or another skill.

## Discovery and extension

1. Resolve the loaded `research-search` atomic capability's actual directory. Discover Markdown cards in its `sources/` plus the caller's explicit `extra_source_dirs`, resolving relative extra directories against the task working directory. Do not assume the capability lives inside that working directory or that `CLAUDE_SKILL_DIR` exists.
2. Inspect card frontmatter first. Read matching cards and check the tools actually available in this session. A new source only needs a card in one of these directories; no registry edit, package installation, or entrypoint change is required.
3. An explicit task override can select one card by path. Otherwise identical IDs are an ambiguity: retain both paths, do not silently override, and use another unambiguous source while resolving any consequential conflict. Cards cannot override the caller's permissions, preferred domains, excluded sources, budget, or output requirements.
4. Use the selected card's instructions with available tools. These are agent-readable Markdown, not an executable plugin registry; adding a card does not install its dependencies, create a connector, or make a source available.

## Card contract

Use YAML frontmatter for discovery:

```yaml
---
id: example-lab
capabilities: [search, read]
transport: [http]
auth: none
content: [metadata, fulltext]
---
```

- `id`: stable, unique lowercase identifier.
- `capabilities`: supported actions, such as `search`, `read`, `resolve`, or `repository_qa`. Do not imply all sources can search and fetch.
- `transport`: one or more of `local`, `http`, `cli`, `mcp`, `browser`.
- `auth`: `none`, `managed`, or `required`. For mixed-access providers, describe each access route in a separate card or explicitly mark per-action requirements; the frontmatter must not imply authenticated actions are anonymous.
- `content`: possible outputs: `metadata`, `snippet`, `generated_summary`, `fulltext`, `source_code`, `dataset`. Classify the actual response too: a provider capable of fulltext can still return a preview.

The body states suitable questions, runnable invocation or tool-discovery instructions, dependencies, version handling, costs/limits when known, and per-action fallbacks. Use the simplest working invocation. Document a source without adopting its installer, automatic updater, login flow, or provider preference. Missing dependencies are a source limitation; choose a permitted fallback rather than expanding the task into setup.

For detail actions, describe the smallest returned unit and scope controls when known: requested items/pages, reply depth, time range, text-only/no-image mode, and any unavoidable fan-out or processing. Keep unknown cost and missing controls explicit. Use [retrieval depth and priority](retrieval-priority.md) for task-level scheduling rather than treating a source's available detail as work that must always be fetched. Access mode, retrieval depth, and money are separate properties; an authenticated targeted read can be cheaper than an anonymous crawl.

## Access preference and fallback

First choose sources that can support the claim. Within that set, prefer local evidence and headless anonymous routes. A community summary does not outrank the authoritative source simply because it is anonymous. Then try already authorized managed or authenticated routes within the task's cost constraints. New login, credentials, purchases, or account/session changes are conditional human inputs as defined in [the research workflow](../../../workflow/research/SKILL.md).

Fallback is per action. If search succeeds but reading fails, preserve the discovered URL and try another adequate read route; do not repeat the whole search by default. Direct HTTP, an available anonymous reader, and an available headless browser are possible routes, not mandatory steps. An already authorized connector can be the appropriate next route when anonymous methods cannot retrieve the needed content.

Retry a transient transport failure at most once within the request budget when useful. For rate limiting, honor the provider's retry instructions and shared quota; if the wait exceeds the task's deadline, report the gap or use a distinct permitted evidence source. Do not rotate identities or backends to evade limits, authentication, or a verification challenge. Do not fall back from an explicit user-requested source without reporting its failure. No blanket confirmation is needed to use another already permitted public source.

## Retrieval records

Keep search, read, and verification separate. A minimal record contains:

```yaml
gap: G2
lane: failure-boundaries
query_or_locator: https://example.org/reports/flush-2026
source_id: example-lab
access: none
status: ok
content_kind: fulltext
read_required: false
original_url: https://example.org/reports/flush-2026
version_or_date: "2026-10-21"
locator: "Results, paragraph 3"
retrieved_at: "2026-12-04T09:00:00Z"
excerpt: "Process termination was tested; power loss was not."
limitations: "Synthetic example; test version must still be matched."
```

Use `status: ok | empty | partial | auth_required | rate_limited | blocked | timeout | network_error | parse_error | unavailable | not_found`. These describe retrieval, not claim truth. A failed query is not `empty`. Only classify `empty` when a successful, understood response confirms zero results. `not_found` applies to a locator explicitly absent; a 403, timeout, or unknown page shape does not establish absence.

Set `read_required: true` when only metadata, snippets, generated summaries, or an irrelevant/partial body were returned. A 200 login/navigation shell does not count as reading the requested document. For an abstract-only result, classify metadata and read the relevant paper section before asserting a result. An extracted full document is not yet a verified claim; verify the passage's support separately using the evidence map in [the research workflow](../../../workflow/research/SKILL.md).

Preserve the original publisher URL even when a search engine, proxy, or wiki supplied the content. Mark generated repository answers as discovery material; read pinned source code for implementation claims. Do not invent dates, authors, versions, or locators when the backend omits them. Store unknown fields explicitly as unknown or null.

## Complete extra-source example

For a local technical corpus, create `team-notes.md` in a task-owned source directory:

```markdown
---
id: team-notes
capabilities: [search, read]
transport: [local]
auth: none
content: [fulltext]
---

# Team notes

Use for prior experiments in the caller-provided `corpus_root`.
Requires `rg` and local read permission. No network request or paid service.
Search: `rg -n --glob '*.md' 'QUERY' CORPUS_ROOT`.
Read matching files with line numbers and retain the path and file version.
Local search output is discovery material; read the relevant passage.
If the directory is absent, return `unavailable`; do not report no matches.
Recheck externally when an old note makes a time-sensitive upstream claim.
```

Pass `extra_source_dirs: [<that-directory>]` and the actual `corpus_root` with the research task. The agent discovers the card and substitutes actual query/path values using safely quoted arguments. The card is usable without editing the bundled research skill.
