---
name: source-read
description: Use when a selected URL, identifier, document, comment, media item, caption, code object, or referenced link must be read as bounded evidence, including known URLs justifying design changes.
---

# Source read

Reads one selected source unit into structured evidence with a retrieval receipt. Does not search
unbounded channels, judge claim truth, reconcile sources, or write the research brief.

## Inputs and outputs

- **Inputs:** canonical URL/ID, gap ID, requested unit/locator, version/time scope, budget, detail
  priority, available tools/access modes.
- **Outputs:** `## <source-id>` section appended to caller's `sources.md` (or explicit inline)
  following [mixed-content-schema.md](references/mixed-content-schema.md) and
  [read-contract.md](references/read-contract.md).

## Read contract

1. Read the smallest unit that closes the gap using [retrieval-priority.md](references/retrieval-priority.md)
   and [platform-details.md](references/platform-details.md); do not fetch unrelated media/replies.
2. Reserve and charge only the caller's allocated budget (retries, pagination, downloads, OCR/ASR).
3. Keep text, media, captions, comments, code, attachments, and links as separate units with explicit
   `parent_id` / `relation` edges and canonical publisher URLs/IDs.
4. Classify media state precisely (`metadata_only`, `downloaded`, `ocr`, `transcript`,
   `vision_interpreted`, `unavailable`). Never claim media was read from a URL alone.
5. Expand external links explicitly (default depth 1); canonicalize, deduplicate, and stop on cycles,
   auth walls, timeouts, or budget limits per [external-link-expansion.md](references/external-link-expansion.md).
6. Record retrieval status (`ok`, `partial`, `empty`, `auth_required`, `rate_limited`, `blocked`,
   `timeout`, `network_error`, `parse_error`, `unavailable`, `not_found`) **and** the concrete
   failure cause/observed response in `limitations` (never status label alone).

## Boundary and completion

Use [channel-search](../channel-search/SKILL.md) for discovery and
[research](../../workflow/research/SKILL.md) for claim verification (`verified`/`partial`/
`conflicting`/`unverified`/`unresolved`). Complete when the receipt and classified units are
delivered at the task path (or explicit inline), with truncation and read/expansion gaps preserved.
