---
name: channel-search
description: Use when a research workflow needs candidate sources discovered through a specific channel, including public web search, with bounded search results and channel access status before reading.
---

# Channel search

## Overview

This capability skill turns a research gap into a bounded candidate-source packet. It owns channel discovery, search result classification, channel access status, and search receipts. It does not read full source bodies, decide the overall conclusion, merge competing claims, or write the research brief.

## Inputs and outputs

Input:

- one or more gap IDs with the source or channel needed to close each gap;
- source scope, exclusions, time/version constraints, access preference, and the caller's request budget;
- optional `extra_source_dirs` and task-owned corpus paths;
- the available tools and any already authorized connectors.

Output:

- a `search-results.md` packet at the caller's task-owned path, or an explicitly requested inline packet;
- candidate results with canonical URLs/IDs, metadata, access mode, and channel coverage;
- search receipts with query, status, result counts, pagination, and limitations;
- a recommendation for the next bounded `source-read` action; search results remain discovery material.

## Deliverable and path

Default to writing `search-results.md` in the caller's task-owned research directory, using
[the search results template](../../../../example/search-results-template.md), and return its path.
Inline output is allowed only when the caller explicitly requests no file. A chat summary without
per-action receipts and coverage is not a delivered search packet.

## Boundary and completion

Use this skill for candidate discovery through a named channel or search backend. Use [source-read](../source-read/SKILL.md) for a selected URL/ID, body, comment, media, caption, code, or external-link expansion. Use the parent workflow for baseline formation, global budget ownership, claim support, counterevidence, conflict resolution, and final synthesis. Do not install providers, create credentials, copy sessions, purchase access, or infer that a source was searched from a plan or source card.

Complete when the search packet is delivered at a path or explicitly inline, every dispatched search
action has a receipt, candidate results and failures are classified, and the caller can distinguish
discovered sources from sources that were not searched. A search result is not a body read or a
verified claim.

## Search contract

1. Resolve this directory and inspect matching channel cards under `sources/` plus caller-supplied `extra_source_dirs`. Read only cards needed for the current gaps.
2. Select a channel that can discover the requested source. Prefer local and headless anonymous search, then an already authorized connector within the allocated budget. Report an explicitly requested channel's failure before substituting another.
3. Reserve and charge only the caller's allocated search requests. Count retries, pagination, provider fan-out, and failures; do not create a second global reservation.
4. Keep query results, redirects, login shells, and empty responses distinct. Preserve canonical publisher URLs and stable IDs. A successful HTTP response containing navigation or login text is not a successful search result. For each failure, record the concrete cause (HTTP status, authentication wall, timeout, rate limit, empty response, parse error, blocked access), not only the status label.
5. Retry a transient transport failure at most once when it fits the allocation. Do not rotate identities or backends to evade a rate limit, authentication wall, captcha, or verification challenge.
6. Return candidates to the workflow, which may dispatch [source-read](../source-read/SKILL.md) for target evidence.

## Available channel families

The bundled cards cover WeChat, Zhihu, Xiaohongshu, X, YouTube, Bilibili, GitHub, public web, papers, anonymous discovery, and local search. Each card declares whether its route is live-tested, source-inspected, or unavailable in the current environment. These are source-selection guides, not installed adapters or guarantees that a provider is reachable.

## Handoff format

Return one receipt per search action and a compact coverage note. At minimum include:

```yaml
gap: G2
channel_id: bilibili
query: "LeRobot"
access: none
status: ok
results:
  - canonical_url: https://www.bilibili.com/video/BV...
    resource_id: BV...
    title: "..."
coverage:
  requested: 5
  returned: 5
  pages_read: 1
limitations: "Search metadata does not establish video content."
```

The receipt records discovery. Group the handoff by channel, with one receipt per search action. For a failed action, keep the status and record the concrete reason in `limitations` (the compact template may label it `error`); a status such as `auth_required` or `timeout` alone is not enough. The parent workflow decides whether to read a result and whether the resulting passage supports a claim.

For a copyable candidate table plus receipt, use the [search results template](../../../../example/search-results-template.md). The table carries the `results`; keep one inline receipt per action with the requested/returned counts. Search results remain discovery material until `source-read` returns the selected unit and the workflow verifies claim support.
