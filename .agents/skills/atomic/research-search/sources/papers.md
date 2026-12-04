---
id: papers-public
capabilities: [search, read, resolve]
transport: [http]
auth: none
content: [metadata, fulltext]
---

# Public scholarly sources

Use official arXiv metadata for paper discovery and identity, and open original papers for scientific claims. Requires an HTTP client and an available Atom/XML or PDF/HTML reader. No API key is needed for the arXiv route described here.

For citation identity, read versions, corrections/retractions, and supported scientific claims, use [the paper verification checks](../../../workflow/research/references/evidence-quality.md#papers). For reported performance, also check [benchmark compatibility](../../../workflow/research/references/evidence-quality.md#benchmarks-and-performance).

```bash
curl --fail --silent --show-error --max-time 20 --get \
  'https://export.arxiv.org/api/query' \
  --data-urlencode 'search_query=all:retrieval' \
  --data-urlencode 'start=0' \
  --data-urlencode 'max_results=3'
```

For a known identifier, use `id_list` instead of a broad query. Metadata contains title, authors, abstract, identifiers, and links. It is `metadata`, with `read_required: true` for claims about methods/results. Read the relevant paper section, table, figure, or appendix through the original HTML/PDF link; retain the arXiv version or publication version actually read. A preprint is not automatically peer reviewed.

Space arXiv API requests at least three seconds apart across lanes and reuse cached queries. See the [API manual](https://info.arxiv.org/help/api/user-manual.html). If this exceeds the task's deadline, reduce queries or report incomplete coverage instead of increasing concurrency against that source.

Fallback by action: discovery → another available scholarly index or web search; fulltext → publisher open access, author copy, or public paper repository. Confirm title/authors/version before treating an alternative copy as the same work. If only an abstract is accessible, narrow the claim or record unresolved support. A paywall or timeout is not a failed paper-identity check.
