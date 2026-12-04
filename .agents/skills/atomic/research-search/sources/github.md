---
id: github-public
capabilities: [search, read, resolve]
transport: [http, cli]
auth: none
content: [metadata, fulltext, source_code]
---

# Public GitHub

Use for repository discovery, releases, issues/PRs, and version-specific source behavior. Requires network access plus an existing HTTP client; JSON parsing is useful. `gh` is an alternative only when already available, and its credential use must be recorded separately from anonymous HTTP.

Anonymous public metadata example:

```bash
curl --fail --silent --show-error --max-time 20 \
  -H 'Accept: application/vnd.github+json' \
  'https://api.github.com/repos/jina-ai/reader'
```

Repository search: `GET https://api.github.com/search/repositories?q=<URL-encoded-query>`. Once the repository is known, resolve a requested tag/branch through `GET /repos/{owner}/{repo}/commits/{ref}` and retain the returned commit SHA. Read a file through `GET /repos/{owner}/{repo}/contents/{path}?ref={sha}` or `https://raw.githubusercontent.com/{owner}/{repo}/{sha}/{path}`. Record a permalink with the SHA, path, and supporting lines. Use an existing local checkout plus `rg` for deeper navigation when available.

Issue and PR threads establish reports/discussion, not automatically shipped behavior; match a change to its merge, release, and source version. Do not assume GitHub code search is available anonymously. Do not infer a private repository's nonexistence from a 404.

Observe response rate-limit headers and secondary limits across all lanes. Public unauthenticated REST access has a lower shared-IP quota than authenticated access; search has separate limits. Avoid a fixed advertised quota as a guaranteed remaining budget. See [GitHub rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api).

Fallback by action: repository search → an available anonymous web search restricted to GitHub; file read → public raw file or existing checkout; exhausted anonymous quota → already authorized GitHub access within budget, otherwise record `rate_limited`. A failed network request does not show that a repository or file is absent.
