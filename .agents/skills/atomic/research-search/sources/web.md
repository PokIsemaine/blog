---
id: public-web
capabilities: [read, resolve]
transport: [http, browser]
auth: none
content: [metadata, fulltext]
---

# Public web and official documents

Use for a known public documentation, specification, release-note, report, or article URL. This card reads known URLs; use a search-capable card for discovery. Prefer the publisher and requested version.

First use an available HTTP reader. A minimal anonymous transport probe is:

```bash
curl --fail --silent --show-error --location --max-time 20 \
  'https://example.com'
```

HTTP success proves transport only. Inspect whether the response contains the requested body, a navigation shell, login form, verification challenge, or irrelevant redirect. Parse with an already available extractor and retain the source title, URL, version/date, relevant headings, and passage. A tool response may be truncated; read the required section separately if needed.

When the body is missing, prefer a publisher-provided Markdown/text/PDF endpoint or public source repository. An available anonymous reader such as `https://r.jina.ai/https://example.com` can be a bounded fallback; record that a proxy retrieved the original URL. Its service has quotas and may block or time out. Anonymous Reader support does not prove anonymous Jina Search availability. See the [Reader documentation](https://github.com/jina-ai/reader#readme); do not install or self-host it for an ordinary retrieval task.

Use an already available headless browser if client rendering is necessary and this is a public, unauthenticated route. Use the environment's required browser skill/tool when applicable. Do not copy a logged-in profile and label it anonymous. Browser navigation and its provider fan-out still consume the task's budget; use the available accounting and report uncertainty when exact request counts are hidden.

Fallback to an already authorized reader/connector when it can supply the needed body. For login, payment, or verification blocks, report the actual limitation; do not represent a shell as fulltext or repeatedly cycle extractors to evade the block.
