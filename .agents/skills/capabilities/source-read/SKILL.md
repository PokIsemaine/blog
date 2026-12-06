---
name: source-read
description: Use when a selected URL, identifier, document, comment, media item, caption, code object, or referenced link must be read as bounded evidence, including a known URL, repository, or code object used to justify a design change.
---

# Source read

## Overview

This capability skill reads a selected source unit and returns a structured evidence packet. It owns body extraction, mixed text/media units, retrieval status, bounded detail expansion, and explicit external-link reads. It does not search an unbounded channel, judge claim truth, reconcile sources, or write the research brief.

## Inputs and outputs

Input:

- a selected canonical URL or platform identifier, usually from `channel-search`;
- the gap ID, requested unit, locator, version/time scope, and allocated request budget;
- desired detail depth and priority, including whether images, captions, comments, or links are decision-critical;
- available tools, access modes, and caller authorization.

Output:

- a source section in the caller's `sources.md` at a task-owned path, or an explicitly requested inline packet;
- content units for text, image, video, caption cue, comment, code, attachment, or external link;
- retrieval receipts with access mode, status, failure reason when not `ok`, original URL, version/date, locator, excerpt or artifact reference, and limits;
- media state and relationship edges, including what was only discovered versus actually downloaded, transcribed, OCR'd, or interpreted;
- bounded coverage and any unresolved read or link-expansion gap.

## Deliverable and path

Default to appending one source section to `sources.md` in the caller's task-owned research
directory, using one `## <source-id>` section per source and the mixed-content packet below, and
return the path plus source ID. Inline output is allowed only when the caller explicitly requests no
file. A URL, excerpt, or summary without units and a retrieval receipt is not a delivered read.

## Boundary and completion

Use this skill after a source is selected. Use [channel-search](../channel-search/SKILL.md) for candidate discovery. Use the [research workflow](../../workflow/research/SKILL.md) to decide whether a returned unit supports a claim, whether sources are independent, and whether another round is justified.

Complete when the read packet is delivered at a path or explicitly inline, every dispatched read or
link-expansion action has a receipt, content is classified, relationships and truncation are
preserved, and the caller can distinguish metadata from acquired evidence. A media URL is not a
downloaded medium; a caption URL is not a transcript; a page link is not a read source.

## Read contract

1. Read the smallest unit that can close the gap. Apply [retrieval depth and priority](references/retrieval-priority.md) and the audited [platform detail routes](references/platform-details.md). Do not fetch every image, reply, page, or media track merely because the source exposes it.
2. Reserve and charge only the caller's allocated read requests. Count retries, pagination, provider fan-out, downloads, OCR/ASR calls, and failures. The parent research workflow owns global reservations.
3. Keep text, media, captions, comments, code, attachments, and links as separate units with explicit parent/quote/reply/reference edges. Preserve original publisher URLs and stable identifiers.
4. Classify media state precisely: `metadata_only`, `downloaded`, `ocr`, `transcript`, `vision_interpreted`, or `unavailable`. Do not claim visual or audio content was read from a URL alone.
5. Expand external links only as an explicit bounded action. Default maximum depth is 1; canonicalize and deduplicate URLs, retain redirect chains, and stop on cycles, auth walls, timeouts, or the caller's allocation. See [external-link expansion](references/external-link-expansion.md).
6. Return retrieval statuses such as `ok`, `partial`, `empty`, `auth_required`, `rate_limited`, `blocked`, `timeout`, `network_error`, `parse_error`, `unavailable`, or `not_found`. These describe access, not whether a claim is true. For a failed read, also record the concrete cause and observed response (for example HTTP 403, login wall, DNS/network error, timeout, rate limit, empty body, or parse error); the status label alone is not enough.

## Mixed-content handoff

Use the content-unit schema in [mixed-content-schema](references/mixed-content-schema.md). A minimal packet looks like:

```yaml
source:
  canonical_url: https://example.org/article
  source_id: public-web
  access: anonymous
  status: ok
units:
  - unit_id: block-12
    unit_type: text
    text: "..."
    locator: paragraph-12
  - unit_id: image-3
    unit_type: image
    url: https://cdn.example.org/image.webp
    parent_id: block-12
    state: metadata_only
  - unit_id: link-7
    unit_type: external_link
    href: https://docs.example.org/detail
    parent_id: block-12
    expanded: false
coverage:
  requested_units: 3
  returned_units: 3
  limitations: "Image body and linked page were not read."
```

The receipt records what was retrieved. For a failed read, put the concrete cause and observed response in `coverage.limitations`; do not reduce the receipt to a status label. The research workflow assigns `verified`, `partial`, `conflicting`, `unverified`, or `unresolved` claim status after reading the relevant passage.
