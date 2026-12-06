# Read contract

Use this contract for selected-source reads. It is separate from [channel-search](../../channel-search/SKILL.md), which returns candidate metadata, and from the [research workflow](../../../workflow/research/SKILL.md), which evaluates claim support.

The minimum receipt fields are:

```yaml
gap: G2
source_id: public-web
query_or_locator: https://example.org/article#results
access: none
status: ok
content_kind: fulltext
read_required: false
original_url: https://example.org/article
version_or_date: unknown
locator: "Results, paragraph 3"
retrieved_at: "2026-12-05T10:00:00Z"
excerpt: "..."
limitations: "Image was metadata-only; linked page not expanded."
```

When `status` is not `ok`, `limitations` must include the concrete failure reason and observed response, for example `HTTP 403 login wall`, `timeout after 30s`, `rate limited (429)`, `empty body`, or `parse error`. A status label alone is not enough.

`status` describes retrieval. Claim statuses are assigned by the research workflow after source identity, exact support, version, scope, and counterevidence are checked.
