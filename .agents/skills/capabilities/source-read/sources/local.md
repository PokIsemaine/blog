---
id: local
capabilities: [read, resolve]
transport: [local]
auth: none
content: [metadata, fulltext, source_code, dataset]
---

# Local material

Use a selected workspace path, caller-provided note/PDF, prior report, or experiment artifact for the baseline and known evidence. File discovery belongs to the local `channel-search` card. Use the directories already authorized by the task; no service or installation is needed.

- Read the selected path with line numbers rather than treating a filename or search match as sufficient evidence. If the caller supplied a corpus root but no selected path, return `unavailable` and ask the parent workflow to dispatch local channel search.
- For code, retain repository identity, commit, path, and dirty-state qualification. For measurements, retain data/result version and evaluation protocol.
- Read PDFs with an available text/PDF tool; if extraction omits a relevant figure or table, inspect that page with an available renderer or record the limitation.
- Missing or unreadable directories are `unavailable`; a clean search with no matches is `empty` within the searched scope. Old notes may establish a prior answer, but recheck time-sensitive upstream claims.

Fallback: for an upstream fact, read the original public source. For an unavailable private corpus, continue independent public research and report the local coverage gap. Local material is not automatically sent to third-party search or extraction services.
