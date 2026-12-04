---
name: research-search
description: Use when a research workflow needs channel-specific source discovery, targeted reading, evidence receipts, or bounded retrieval fallbacks before claim synthesis.
---

# Research search

## Overview

This atomic skill turns a research gap into a bounded evidence packet. It owns source discovery, channel-specific search and reading, retrieval status, detail cost, and source receipts. It does not decide the overall conclusion, merge competing claims, or write the research brief; the [research workflow](../../workflow/research/SKILL.md) performs that synthesis.

## Inputs and outputs

Input:

- one or more gap IDs with the evidence needed to close each gap;
- source scope, exclusions, time/version constraints, access preference, and the caller's request budget;
- optional `extra_source_dirs` and task-owned corpus paths;
- the available tools and any already authorized connectors.

Output:

- source receipts with original locators, content kind, access mode, version/date, excerpt, and limitations;
- retrieved passages or artifacts plus candidate metadata kept separate from verified claims;
- actual search/read/verification coverage, failures, requests spent, and unresolved gaps;
- a recommendation for the next bounded retrieval action when the packet cannot close a gap.

## Boundary and completion

Use this skill for retrieval work, including local corpus search, public web or repository reads, platform-specific detail, and an existing authorized fallback. Use the parent workflow for baseline formation, parallel lane allocation, claim support, counterevidence, conflict resolution, and final synthesis. Do not install providers, create credentials, copy sessions, purchase access, or infer that a source was queried from a plan or source card.

Complete when every dispatched action has a receipt, the returned content is classified, failures are preserved, and the caller can distinguish evidence that was found from evidence that remains unresolved. A source card or search snippet alone is not a completed body read or a verified claim.

## Retrieval contract

1. Resolve this directory and inspect matching cards under `sources/` plus caller-supplied `extra_source_dirs`; read only the cards needed for the current gaps. Follow [source contract](references/source-contract.md) for card fields, duplicate IDs, content states, and action-specific fallbacks.
2. Select a source that can support the requested evidence. Among adequate routes, prefer local and headless anonymous access, then an already authorized connector within the caller's budget. Report an explicitly requested source's failure before substituting another route.
3. Choose the smallest adequate action. Use [retrieval depth and priority](references/retrieval-priority.md) to bound comments, replies, media, captions, OCR, pagination, and processing. Skip unnecessary expansion; available detail is not a requirement to fetch it.
4. Reserve and charge the caller's allocated requests before dispatch. Count retries, pagination, provider fan-out, body reads, and failures. Keep search, body reading, and claim verification as separate records. A successful HTTP response containing navigation or login text is not a successful body read.
5. Retry a transient transport failure at most once when it fits the budget. Do not rotate identities or backends to evade a rate limit, authentication wall, captcha, or verification challenge. Keep `empty`, `timeout`, `auth_required`, `rate_limited`, and other retrieval statuses distinct.
6. Return the evidence packet to the workflow. Preserve original publisher URLs even when a proxy, index, or generated answer supplied the discovery result. Do not turn a failed or unstarted action into a no-result claim.

## Available source families

The bundled cards cover local material, public web, papers, GitHub, anonymous discovery, public DeepWiki navigation, and already authorized retrieval. Platform search and fine-grained readers for WeChat, Zhihu, Xiaohongshu, X, YouTube, Bilibili, and GitHub are documented in [platform search](references/platform-search.md) and [platform details](references/platform-details.md). These are source-selection guides, not installed adapters or guarantees that a provider is reachable.

## Handoff format

Return one receipt per action and a compact coverage note. At minimum include:

```yaml
gap: G2
source_id: example-lab
query_or_locator: https://example.org/reports/flush-2026
access: none
status: ok
content_kind: fulltext
read_required: false
original_url: https://example.org/reports/flush-2026
version_or_date: "2026-10-21"
locator: "Results, paragraph 3"
excerpt: "Process termination was tested; power loss was not."
limitations: "Test version must still be matched."
```

The receipt records retrieval. The parent workflow decides whether the passage supports a claim, whether sources are independent, and whether another round is justified.
