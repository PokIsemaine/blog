# External-link expansion

An external link is a candidate relationship, not automatic evidence. Expand it only when the parent workflow marks the linked content as a decision-critical gap or the caller explicitly requests link tracing.

```yaml
action: expand_link
from_source: https://example.org/article
target_url: https://docs.example.org/detail
depth: 1
reason: "The original only summarizes the version condition."
budget:
  external_requests_max: 1
stop_when: "The target passage is read or bounded access fails."
```

For every expansion retain the source and target canonical URLs, redirect chain, relation (`cites`, `references`, `download`, `discussion`, or `unknown`), access mode, status, version/date, whether the body was read, and any cycle or truncation. Canonicalize before dispatch and deduplicate repeated targets. Default depth is one; do not recursively crawl a target's links without a new explicit gap and allocation. A blocked or unavailable target is a coverage gap, not evidence that the target has no information.
