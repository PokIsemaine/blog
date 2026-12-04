---
id: youtube
capabilities: [search, resolve]
transport: [http, cli]
auth: none
content: [metadata, snippet]
---

# YouTube videos

yt-dlp search/metadata routes are source-inspected but were not runtime verified in this environment. Captions and ASR are separate source-read actions. Read [platform routes](../references/platform-search.md#youtube) before dispatch.

Search output is discovery material. Preserve canonical URLs and stable identifiers, record actual status and coverage, and invoke [source-read](../../source-read/SKILL.md) for a selected body or media read. This card does not install tools, import sessions, or claim current provider availability.
