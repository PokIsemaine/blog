---
id: local
capabilities: [search, read, resolve]
transport: [local]
auth: none
content: [metadata, fulltext, source_code, dataset]
---

# Local material

Use the workspace, caller-provided notes/PDFs, prior reports, and experiment artifacts for the baseline and known evidence. Use the directories already authorized by the task; no service or installation is needed.

- Discover files with `rg --files` and search with `rg -n` in the relevant directory. Read the actual passage with line numbers rather than treating a filename or search match as sufficient evidence.
- For code, retain repository identity, commit, path, and dirty-state qualification. For measurements, retain data/result version and evaluation protocol.
- Read PDFs with an available text/PDF tool; if extraction omits a relevant figure or table, inspect that page with an available renderer or record the limitation.
- Missing or unreadable directories are `unavailable`; a clean search with no matches is `empty` within the searched scope. Old notes may establish a prior answer, but recheck time-sensitive upstream claims.

Fallback: for an upstream fact, read the original public source. For an unavailable private corpus, continue independent public research and report the local coverage gap. Local material is not automatically sent to third-party search or extraction services.
