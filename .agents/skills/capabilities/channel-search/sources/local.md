---
id: local-search
capabilities: [search, resolve]
transport: [local]
auth: none
content: [metadata]
---

# Local corpus search

Use `rg --files` and `rg -n` in an authorized workspace, notes, PDF, report, or experiment directory to discover candidate paths. Return the selected path and line-oriented match; use [source-read](../../source-read/SKILL.md) to read the actual passage. Missing directories are `unavailable`, not zero results. No network or installation is needed.
