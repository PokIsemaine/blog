---
name: channel-search
description: Use when a research workflow needs candidate sources discovered through a specific channel, including public web search, with bounded results and channel access status before reading.
---

# Channel search

Turns research gaps into a bounded candidate-source packet with discovery receipts. Does not read
full bodies, judge claim truth, merge competing claims, or write the research brief.

## Inputs and outputs

- **Inputs:** gap IDs, target channels, scope/exclusions/time constraints, access preference, request
  budget, optional `extra_source_dirs`, available tools/connectors.
- **Outputs:** `search-results.md` at caller's task path (or explicit inline) using
  [search-results-template.md](../../../../example/search-results-template.md): channel-grouped
  candidates, per-action receipts (query, status, requested/returned counts, pagination,
  limitations), and recommended next `source-read` targets.

## Search contract

1. Inspect matching channel cards under `sources/` (and `extra_source_dirs`) plus
   [platform-search.md](references/platform-search.md) only for the current gaps.
2. Prefer local and headless anonymous search, then already authorized connectors; report failure of
   an explicitly requested channel before substituting another.
3. Charge only the caller's allocated budget (retries, pagination, fan-out, failures).
4. Distinguish real results, redirects, login shells, and empty responses; preserve canonical URLs
   and stable IDs. Record concrete failure causes (HTTP status, auth wall, timeout, rate limit,
   empty body, parse error) in `limitations`, not status labels alone.
5. Retry a transient transport failure at most once inside budget. Never evade rate limits, auth
   walls, captchas, or verification challenges.
6. Return candidates to the workflow for targeted [source-read](../source-read/SKILL.md) reads.

## Available channel families

Bundled cards under `sources/` cover anonymous discovery, Bilibili, GitHub, local, papers, WeChat, X,
Xiaohongshu, YouTube, and Zhihu. Cards describe selection guidance, not installed adapters.

## Completion

Packet delivered at task path (or explicit inline), every dispatched action has a receipt, failures
are concretely classified, and discovered sources remain distinct from read or verified sources.
