# PokIsemaine's Blog

My bilingual blog: Next.js and Fumadocs MDX, statically exported to GitHub Pages. No runtime server.

## Quick start

Requires Node.js 24.

```sh
npm ci
npm run dev   # http://localhost:3000/zh/ (drafts visible)
```

Checks, as run in CI:

```sh
npm run format:check && npm run lint && npm run validate && npm test && npm run typecheck && npm run build && npm run test:export
```

`npm run format` fixes formatting. The static site is written to `out/`. Copy `.env.example` to `.env.local` for local configuration; standalone scripts read shell variables instead.

## Writing

Follow the [blog-writing skill](.agents/skills/workflow/blog-writing/SKILL.md) and [AGENTS.md](AGENTS.md) (agents do not edit article bodies). Content is checked against the [review rules](review-rules/README.md); templates are in [example/](example/). The order is discussion, confirmed `## Flow`, Chinese draft, translation, publish.

```text
content/blog/<slug>/
  discussion.md           sources, alternatives, ## Flow (not published)
  article-{zh,en}.mdx     published body
  references.bib          shared bibliography
  data/                   optional data snapshots
```

The slug is the URL and comment identity, so treat it as permanent.

```mdx
---
title: "缓冲池如何工作"
description: "跟随一个页面穿过内存缓存。"
type: argument # argument | practice | tutorial
repos: # optional, listed under the table of contents
  - url: https://github.com/owner/repo
slug: buffer-pool
lang: zh
status: draft # drafts are excluded from production, but the repo is public
date: "2026-10-19"
tags: [Databases]
---
```

To group articles into a series, add `series: { id, order }`; titles and planned entries go in `content/blog/series.yaml`.

## Components

Available in MDX without imports:

- `<Cite id="key" />`: cites a `references.bib` entry (`title` and `url` required).
- `<Note title="...">`: collapsed side note; use sparingly. Code blocks and tables inside it fail validation.
- `Callout`, `Tabs`, `Steps`, `Accordions`, `Cards`: Fumadocs components. Keep blank lines between JSX tags and Markdown.
- ` ```mermaid `: diagrams; set `%% title: ...` and `%% caption: ...` comment lines inside the block (fence `title="..."` still works, but Orca cannot preview it).
- `<mark>`: key sentences for the highlight toggle.

`<AnimatedImage>` (no import) shows a GIF: at most 960 px and 2 MiB, with a poster.

Imported explicitly:

```mdx
import { TLDR } from "@/components/blog/tldr"; // at most 120 words / CJK characters
```

Interactive demos live in `src/components/interactive/`. Images live in `public/blog-assets/<slug>/` with root-relative paths; no hotlinks, and record source and license.

## Deploy

Set Settings → Pages → Source to **GitHub Actions**. Pushing to `main` deploys. Actions variables:

| Variable          | Project site             | Custom domain |
| ----------------- | ------------------------ | ------------- |
| `SITE_URL`        | `https://user.github.io` | site origin   |
| `PAGES_BASE_PATH` | `/repository`            | empty         |
| `CUSTOM_DOMAIN`   | empty                    | domain name   |

Comments use [giscus](https://giscus.app/): set `GISCUS_REPO`, `GISCUS_REPO_ID` and `GISCUS_CATEGORY_ID`.

## AI review (local only)

```sh
npm run ai-review        # needs AI_API_KEY, AI_MODEL, BASE_SHA, HEAD_SHA
npm run check:ai-review  # passes only on Review-Status: accept
```

See `.env.example` for options and the [result template](example/review-result-template.md) for the report format.

## Layout

- `src/`: pages and components
- `scripts/`: validation, tests, AI review
- `review-rules/`: content acceptance rules
- `.agents/skills/`: [writing workflows and capabilities](.agents/skills/README.md)
