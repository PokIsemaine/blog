# Systems Notebook

A Git-first technical publication. Next.js App Router renders Fumadocs MDX **at build time**. GitHub Pages serves only the resulting HTML, CSS, JavaScript and assets. There are no runtime API routes, server actions, authentication services, or runtime application servers. The search-index route executes only during static export.

## Quick start

Requires Node.js 24 and Git. This folder is the **repository root**: copy its contents (including `.github`) into your GitHub repository, not into a nested `outputs/` folder.

```sh
npm ci
npm run dev
```

Open http://localhost:3000/en/. For local environment configuration, copy `.env.example` to `.env.local`. Next loads `.env.local`; standalone `tsx` validation/export/review scripts use shell environment variables, so export matching values before testing a configured build. Never commit credentials.

During local development, `npm run dev` also renders drafts at their normal article URLs, such as http://localhost:3000/zh/blog/example-slug/. Draft pages and list entries are visibly marked as unpublished. Production builds still omit drafts from routes, lists, search and alternate metadata.

```sh
npm run format:check
npm run lint
npm run validate
npm test
npm run typecheck
npm run build
npm run test:export
```

`npm run format` fixes formatting. `npm run build` validates metadata and compiles every MDX file before exporting to `out/`. `next start` is not used. Serve `out/` with any static web server. For a subpath build, mount that directory under the same subpath.

PowerShell project-site test:

```powershell
$env:NEXT_PUBLIC_BASE_PATH = '/my-repository'
$env:NEXT_PUBLIC_SITE_URL = 'https://username.github.io'
npm run build
npm run test:export
# Clear these for domain-root builds:
Remove-Item Env:NEXT_PUBLIC_BASE_PATH
Remove-Item Env:NEXT_PUBLIC_SITE_URL
```

## Write and publish

New articles start with **one Chinese draft** by default. The repository workflow is `.agents/skills/workflow/blog-writing/SKILL.md`; read and follow it before changing anything under `content/blog/`. `AGENTS.md` is the repository entrypoint, not a second copy of the workflow.

Actual human decisions and tasks are marked `[Human-in-the-Loop]` and split by trigger, assistant preparation, minimum input and resume condition. Follow [the shared convention](.agents/skills/README.md#human-in-the-loop-的标记与减负); reuse existing authorization and let the assistant perform routine verification.

The authoring workflow has two layers inside each article directory (standalone `flow.md` is retired):

```text
discussion.md         working discussion, sources, hypotheses, alternatives, rejected material, and ## Flow outline
article-{zh,en}.mdx   publishable body: only core and supporting content selected from the confirmed ## Flow
```

`discussion.md` is a non-publishable working file. The content collection only compiles `.mdx`, validation ignores `discussion.md` (and warns on legacy `flow.md` / `{zh,en}.mdx` during migration), and AI review only reviews changed article `.mdx` files. Do not edit the body during discussion. When the article's main line changes, update `## Flow` in `discussion.md` and reconfirm it before changing the body.

Before choosing a stable slug or drafting, choose and declare the article type:

- `argument`: a thesis-driven judgment, decision, or method with an evidence-backed conclusion.
- `practice`: a first-hand engineering practice with a usable artifact, comparable evaluation, and reusable boundary.

Both types need an original contribution beyond summary plus information gain. A documentation walkthrough, a step list without an artifact, or a result without a protocol fails the topic-quality gate. The type selects the review branch.

The skill owns the stage details and handoffs. At a high level: discussion, confirmed flow, Chinese draft and rendered preview, author acceptance, translation, then explicit publication approval. Do not create bilingual drafts in one pass. If the author requests another language or order, follow that request. Use [the discussion template](example/discussion-log-template.md) and [the body template](example/body-writing-template.md); there is no flow template — the proposed flow is written directly in `discussion.md`. Apply the [review rules](review-rules/README.md) before writing or drawing.

For articles that report experiments or practice evaluation results, use `.agents/skills/workflow/experiment/SKILL.md`. Pin runnable code, environments, protocols, raw results, and immutable references in an external experiment or artifact repository; keep only decision-relevant setup and analysis in the article, with a pinned link. Use [the experiment section template](example/experiment-section-template.md).

To revise expression without changing facts, evidence, scope, or the main spine, use `.agents/skills/capabilities/content-expression-ablation/SKILL.md`.

An article lives at `content/blog/<stable-id>/`, with the publishable bodies in `article-{zh,en}.mdx` (legacy `{zh,en}.mdx` remain temporarily supported with deprecation warnings during migration). Both bodies use the **same slug**. A slug is both URL identity and discussion identity: treat it as permanent. No requirement couples publication status across languages.

Optional `series` metadata (`id` and `order`) groups related articles into a collapsible `<SeriesNav>` directory with previous/next `<SeriesPager>` links. Add an optional `content/blog/series.yaml` manifest to declare localized series titles, descriptions, and planned (unpublished) entries:

```yaml
series:
  - id: gpu-platform
    title: { zh: "模型算力平台", en: "GPU Platform" }
    items:
      - slug: gpu-sharing
        order: 1
        title: { zh: "一张 GPU 怎么分", en: "Sharing one GPU" }
```

Article-specific data snapshots can live under `content/blog/<stable-id>/data/`.
Content validation and export tests ignore that directory; components can import
the JSON directly at build time.

```mdx
---
title: "缓冲池如何工作"
description: "跟随一个页面穿过内存缓存。"
type: argument
slug: buffer-pool
lang: zh
status: draft
date: "2026-10-19"
tags: [Databases]
---

import { IndexDemo } from "@/components/interactive/index-demo";

## 一个小实验

<IndexDemo />
```

The example shows the default Chinese draft. For `en.mdx`, keep the same metadata shape with `lang: en` and English `title` and `description`.

All metadata fields above except tags are required; date must be a quoted, valid ISO calendar date. `type` is `argument` or `practice`. Slug and language must match directory and filename. `status: draft` excludes a document from production routes, lists, search and alternate metadata, but local development renders it for review. Dates are editorial dates, not a scheduling mechanism. Drafts still must compile and have valid metadata. Drafts are **not a confidentiality boundary**: keep confidential writing outside a public repository.

For a `practice` article, frontmatter still records article identity and `type` only. The artifact, evaluation results, and access limits belong in the body's artifact/evaluation section, where the article can carry several links and explain which parts are public, private or unavailable.

Use `##` and `###` headings for the generated table of contents; the page template supplies the article title. Fumadocs provides heading IDs and Shiki code highlighting. Put browser interaction in `src/components/interactive/` with `'use client'`, and reusable deterministic calculations in separate `.ts` modules. Components can render SVG diagrams, canvas plots or browser-only demonstrations without a backend. Add explicit component imports to MDX rather than putting implementations in articles.

Use root-relative site links such as `[another article](/en/blog/database-index/)`; the article renderer prefixes the configured repository base path. Use `SiteLink` in React components. For static assets in `public/`, use `withBase('/asset.svg')` from `src/components/blog/site-link.tsx` rather than hardcoding a domain or repository name. Markdown images in MDX use `ArticleImage`, which applies `withBase` automatically. Avoid relative image URLs, runtime Next image optimization, remote build-time fonts, and server features.

Article figures must also be repository assets. When research or a reference contains a useful figure, place a copy under `public/blog-assets/<stable-slug>/` and reference it from MDX with a root-relative path such as `/blog-assets/<stable-slug>/architecture.png`. Do not hotlink a remote image. Record the original URL, author, license and any crop, translation or redrawing in `discussion.md`, and identify the source and modification in the caption. If the license or access terms do not allow a local copy, redraw the diagram from verifiable facts, link to the original in prose, or omit the figure. `npm run validate` rejects remote or relative article image sources and missing or empty local files.

### Animated GIFs

Use `AnimatedImage` for a short, repeating process whose meaning survives in a single frame:

```mdx
<AnimatedImage
  src="/fixtures/gif-loop.gif"
  poster="/fixtures/gif-loop-poster.png"
  alt="令牌从 x₀ 进入，经过前奏、四次核心复用和收尾后输出 x₄；高亮从第 1 次移到第 4 次"
  width={640}
  height={360}
  loading="eager"
  caption="同一组权重被重复应用四次；两帧只移动高亮位置。"
/>
```

Put the GIF and its poster under `public/`, reference both with root-relative paths, and declare the GIF's real `width` and `height`. The poster is the first frame and is what `prefers-reduced-motion: reduce` shows. The first frame must explain the full process without waiting for the animation; `alt` must describe the motion and the final state rather than say “GIF”.

`npm run validate` enforces the default budget: an animated GIF must be at most 960 px wide and 2 MiB. A larger or longer animation should become an MP4/WebM with controls, or a sequence of static figures. Use `loading="eager"` only when the figure is near the top of the article; otherwise keep the default lazy loading. Check the rendered result at a 390 px viewport before publishing; image labels should remain close to body-text size.

GIF is only for a simple loop that needs no interaction. Use an SVG or HTML embed when the figure needs direct labels, responsive layout, selectable text, or controls. Use video when playback control, scrubbing, or a longer/high-motion sequence matters; a GIF cannot pause or seek. Do not force annotations or interaction into the GIF itself.

The repository keeps a real two-frame fixture at `public/fixtures/gif-loop.gif` and its source frames under `scripts/fixtures/gif-loop/`. `npm run build && npm run test:export` verifies that the asset survives export byte-for-byte, still has two frames, and that a published page keeps both the GIF and reduced-motion poster references.

Published pages use `/en/blog/<slug>/` and `/zh/blog/<slug>/`. The language switcher appears only when a published translation exists; otherwise it explains its absence. Root uses a static HTML refresh to `/en/`, with an ordinary link as fallback; no middleware or server redirect is required. Article markup has a language attribute. Canonical and alternate URLs include the configured origin and base path; unpublished translations have no alternate link.

## GitHub Pages setup

1. Push this folder as a repository root. The sample production branch is **main**. If yours differs, change the branch filters in `ci.yml` and `deploy.yml` **and** the deploy job's `refs/heads/main` condition.
2. In Settings → Pages, select **GitHub Actions** as the source. Confirm your repository visibility/plan allows Pages.
3. In Settings → Secrets and variables → Actions → **Variables**, configure the table below. These are public build configuration, not secrets.
4. Push to the production branch or run **Deploy Pages** manually from that branch. Build/validation must succeed before artifact upload; deployment failures remain visible in the separate deploy job and environment.
5. Configure a branch protection rule/ruleset requiring **Deterministic checks**. Merely defining CI does not prevent GitHub from allowing a merge; requiring the check does. Require the AI review job as well when article acceptance should gate merges.

| Variable          | Project site                               | Custom domain / account site                              |
| ----------------- | ------------------------------------------ | --------------------------------------------------------- |
| `SITE_URL`        | `https://username.github.io` (origin only) | `https://writing.example.com` or account origin           |
| `PAGES_BASE_PATH` | `/repository` (no trailing slash)          | empty                                                     |
| `CUSTOM_DOMAIN`   | empty                                      | `writing.example.com` for custom domains; otherwise empty |

For custom domains, also set the domain in Settings → Pages, configure DNS according to GitHub's instructions, and enable HTTPS when available. The workflow emits a `CNAME` file when `CUSTOM_DOMAIN` is set. A domain change requires a rebuild, not editing article URLs. Never include the base path in `SITE_URL`. The repository base path is explicit to avoid guessing incorrectly for custom domains or account sites.

The CI workflow builds and checks both an empty base path and `/repository-test`. The deploy workflow repeats required checks using actual production variables. Export verification checks every published route, unpublished route exclusion, canonical/alternate metadata, and local link/asset existence. `.nojekyll` is included.

## Comments with giscus

1. Enable GitHub Discussions on a public repository and install the giscus GitHub App with access to that repository.
2. Create a dedicated **Announcements** category (recommended by giscus so only the integration creates discussion topics).
3. Visit https://giscus.app/, select the repository/category, and obtain its repository ID and category ID.
4. Set Actions variables `GISCUS_REPO` (`owner/repository`), `GISCUS_REPO_ID`, and `GISCUS_CATEGORY_ID`. Rebuild. For local use, set corresponding `NEXT_PUBLIC_GISCUS_*` variables from `.env.example`.

These IDs are public, not credentials. The widget uses **specific** mapping with `article:<stable-slug>` and strict matching. Thus `en/database-index` and `zh/database-index` share `article:database-index`, while `serverless-query` has a different discussion. Never use pathname/URL mapping for translated articles. A discussion may be created when a reader first comments. Readers authenticate through giscus/GitHub; this site stores no accounts or comments. Missing configuration produces a quiet placeholder. Network blockers and GitHub outages can still make the external widget unavailable.

## AI review

`ai-review.yml` runs on PR creation, updates, reopening, ready-for-review and description edits. It reviews changed articles, sibling translations and directly imported interactive modules from the PR head, using reviewer code, rules and configuration from the trusted base checkout. It does not edit articles or submit a GitHub approval.

Setup:

- Add Actions secret `AI_API_KEY` and variable `AI_MODEL`.
- Optional `AI_PROVIDER`: `openai-compatible` (default), `deepseek`, or `anthropic`.
- Optional `AI_BASE_URL`: the provider's HTTPS API prefix. DeepSeek defaults to `https://api.deepseek.com`, enables thinking mode and uses a larger response budget.
- Allow the workflow's `issues: write` and `pull-requests: write` permissions for one bot conversation comment. No personal access token is needed.

### Result and PR comment template

The [review result template](example/review-result-template.md) defines a Markdown report with revision and scope, categorized rule counts, one row per fixed RR rule code with relevant subitems and evidence, the article core, structure and expression checks, strict prohibitions, recommendations, and verification gaps. Local `ai-review.md`, the PR review comment and the Actions summary share this format. The model writes Markdown directly; the generator derives statistics and renders the grouped ledger from its result rows and trusted script checks.

Only one standalone status line is machine-readable:

```text
Review-Status: accept
```

| Status       | Meaning                                                                                           | Acceptance check                                       |
| ------------ | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `accept`     | Review completed without an established unresolved strict prohibition; recommendations may remain | Pass                                                   |
| `reject`     | An established strict prohibition or deterministic prerequisite failed                            | Fail                                                   |
| `incomplete` | Review or essential verification did not finish, including missing model credentials              | Fail                                                   |
| `skipped`    | No changed article or directly dependent article needs review                                     | No article acceptance check; does not claim acceptance |

The report generator writes `review_required` and `status` step outputs. For a required review, CI runs `npm run check:ai-review`, which reads only the unique standalone status and succeeds only for `accept`; body layout does not affect this check. Status examples inside fences, quotes or comments do not count; absent, unknown and duplicate declarations cannot pass. The job does not mask failures with `continue-on-error`. Requiring its status in a branch rule is a separate repository setting.

### Review scope and evidence

The trusted script computes exact head line ranges, TLDR counts, article type, available media, experiment signals and rule applicability before the model call. Overlong articles (above 18,000 characters) or incomplete article coverage produce a templated `reject` without calling the model. A reviewed PR also needs an issue reference in its description, excluding references in code and comments. Description edits rerun this check; local runs without `PR_BODY` leave it unknown.

The model must cite supplied rules and head locations, distinguish established prohibitions from suggestions, and state verification gaps. Editorial judgments and evidence assessments remain model judgments. The report generator validates the ledger IDs, result labels and article scopes, preserves trusted script outcomes, and derives the counts; the CI checker reads only the final status. Review files, diffs and previous comments remain untrusted data. Prior comments are supplied only as fallible continuity context, and findings must be rechecked against the current HEAD. A reject is preserved rather than forcibly converted into acceptance.

The script automatically loads rules recursively from `review-rules/`; each file declares a semantic group such as `<!-- review-rule: RR-SEC-GENERAL -->`, and each independent check declares a numeric `<!-- check: 001 -->` suffix. The full check identity is `RR-SEC-GENERAL.001`. Codes remain stable on rename/move and are never renumbered or reused; missing or duplicate codes fail setup. No separate config registration is needed. See the [coding and counting contract](review-rules/README.md#固定编码与统计单位). The config's `prompt` sets concise reporting instructions, and optional repository-relative Markdown `skills` can add project-specific guidance. No extra skill is configured by default. `AI_REVIEW_CONFIG` optionally selects another config. Rules and configured guidance share a 32,000-character limit, are loaded from the base checkout and take effect after merging. The result template lives in `example/`. Providers use their normal text response API, with temperature 0 where supported.

### Failure and local checks

A missing or ambiguous status, or a missing, duplicate, unknown, malformed or incomplete-scope rule row, gets one repair retry. If still invalid, the generated report is `incomplete`; CI fails, while a local generator run warns without pretending to accept. Request, configuration and publication failures remain explicit errors. Explicit provider truncation is treated as incomplete output and retried once. Required report sections must be present and unique. A report above 60,000 characters is preserved in full as `ai-review.full.md`, with a bounded `incomplete` summary (or preserved `reject`) in `ai-review.md`; no silent truncation can retain acceptance. Both files are archived by CI. The generated Markdown is retained locally and in the Actions summary before publishing; if a comment update fails, the report is preserved and publication failure is recorded. The workflow also saves the report as an artifact.

No-article changes make no model or GitHub comment requests. Fork and Dependabot reviews are skipped rather than running untrusted code with credentials; skipping is not acceptance. Reports redact credentials and avoid user mentions. Acceptance does not replace deterministic content, build or test checks and does not approve, close or merge a PR.

```sh
npm run ai-review
npm run check:ai-review
```

The second command can also receive a report path, for example `npm run check:ai-review -- /tmp/review.md`. Regression tests cover fixed rule IDs, derived category counts, full rule/article coverage, unknown and duplicate rows, trusted script outcomes, Markdown transport, genuine reject/incomplete statuses, recommendations, status examples, repair retries, deterministic failures, redaction and retained reports after publication errors.

## Compatibility and implementation notes

Locked versions: Next.js **16.4.6**, Fumadocs MDX **15.4.7**, Fumadocs Core **16.17.5**, React **19.3.1**, TypeScript **6.0.3**. Node **24** is used locally and in CI. `package-lock.json` locks the full graph; use `npm ci`.

Official [Next.js static-export documentation](https://nextjs.org/docs/app/guides/static-exports) and [Fumadocs static-build documentation](https://www.fumadocs.dev/docs/deploying/static) explicitly support this deployment model. [Fumadocs Next.js integration](https://www.fumadocs.dev/docs/mdx/next) supplies the build plugin. Generated route parameters cover all public pages, and unknown dynamic parameters are disabled. No hosting substitution was made.

The webpack build is explicit. On the tested Windows export, Next's client-router RSC prefetch filenames did not match emitted files on a plain static server. Site navigation therefore uses ordinary anchors, with a shared base-path helper, avoiding any RSC rewrite dependency. This trades client page transitions for predictable Pages behavior; interactive islands still hydrate normally. Fumadocs' dynamic-import cache-analysis warnings can occur during a clean webpack build; they did not prevent compilation or static export.

## Layout

- `content/blog/<id>/`: article working files and published bodies.
- `content/blog/<id>/discussion.md`: non-publishable discussion, sources, learning path, and confirmed `## Flow` outline (`flow.md` is retired).
- `content/blog/<id>/article-{en,zh}.mdx`: content and language-specific metadata (legacy `{en,zh}.mdx` temporarily supported with deprecation warnings).
- `content/blog/series.yaml`: optional series catalog for `<SeriesNav>` / `<SeriesPager>`.
- `source.config.ts`, `src/lib/schema.ts`: Fumadocs collection and shared schema.
- `src/app/`: statically generated language lists and article pages.
- `src/components/blog/`: navigation and giscus integration.
- `src/components/interactive/`: browser demos and reusable models.
- `scripts/`: content/export validation, tests, AI review.
- `.github/workflows/`: deterministic CI, Markdown review acceptance, Pages deployment.
- `example/`: writing, research, figure, and experiment templates.
- `.agents/skills/workflow/`: article writing, research, figure-making, and experiment workflows; coordinate stages, handoffs, confirmation gates and delivery.
- `.agents/skills/capabilities/`: bounded tasks for channel search, source reading, expression ablation, knowledge-gap issue capture and shared-skill routing. See the [skill catalog](.agents/skills/README.md) for inputs, outputs and responsibilities.

See `VERIFICATION.md` for the checks performed and external setup still outstanding.

## Article TL;DR

Place a short, source-faithful summary before the first section:

```mdx
import { TLDR } from "@/components/blog/tldr";

<TLDR>
  Existing tools handle X but fail at Y. The article argues that Z is the
  missing mechanism, shows how it works, and reports the supported result with
  its main limitation.
</TLDR>
```

The summary must be self-contained. For `argument`, state the problem and gap, the key insight or approach, the contribution, and the supported result or limitation. For `practice`, state the scenario, core artifact or practice, evaluation result or cost, and applicability boundary. Keep it to at most 120 semantic units, counting each Latin/number word or CJK character once; `npm run validate` enforces this limit. Do not introduce concepts, abbreviations, or claims that the body has not explained or supported. Write each translation's summary in its own language. The reusable component supplies a consistent accessible summary box.

## Knowledge-gap issues

The project skill `.agents/skills/capabilities/knowledge-gap-issue/SKILL.md` explains an unfamiliar concept and decides whether it belongs in the current article or a standalone topic. It checks existing articles and issues, keeps discussion-stage edits in `discussion.md`, and creates an issue only within existing authorization; otherwise it returns a draft. Invoke it as `$knowledge-gap-issue` or let Codex discover it from the repository.

## Research skill

Research is maintained locally in [.agents/skills/workflow/research/SKILL.md](.agents/skills/workflow/research/SKILL.md). Read that workflow for evidence-backed investigations; it invokes [channel-search](.agents/skills/capabilities/channel-search/SKILL.md) and [source-read](.agents/skills/capabilities/source-read/SKILL.md) capabilities for channel discovery, selected-source reading, mixed-content units and retrieval receipts. The workflow then checks support, conflicts and remaining gaps before delivering the answer. Use the [research brief template](example/research-brief-template.md) for the deliverable, keeping only applicable sections, and the [search results template](example/search-results-template.md) for channel-grouped discovery packets. The default artifact set is `research/<topic>/README.md`, `search-results.md` and `sources.md`; use an existing task-owned directory when one is already established. Neither requires a private checkout or global skill installation. Add a source card or pass an extra source directory to extend retrieval. See the [skill catalog](.agents/skills/README.md) for the boundaries between orchestration and retrieval.

## Shared skills

Other cross-project reusable skills live in the private [`PokIsemaine/myskills`](https://github.com/PokIsemaine/myskills) repository. The `.agents/skills/capabilities/myskills/SKILL.md` routes editing and review to a local checkout. Figure work is owned by the local `figure-making` workflow.

Install selected shared skills as symlinks in the local Codex skills directory:

```sh
scripts/install-myskills-skills.sh no-ai-slop review-intention
```

Pass explicit shared skill names; there are no default imports. The script resolves the checkout from `$MYSKILLS_HOME`, `../myskills`, or `~/myskills`, verifies its `origin`, and links the requested folders into `${CODEX_HOME:-$HOME/.codex}/skills`. It never copies private skill content into this repository. Use `--dry-run` to preview and `--check` to verify an existing installation. A name owned by a different skill is left untouched unless `--force` is passed.

## Search

Search uses Fumadocs Core's native ZBSearch engine and Fumadocs UI's accessible search dialog. Ctrl/Cmd+K opens it; arrow keys navigate results and Enter follows a result. The lazily downloaded `/search-index.json` contains only published articles and is generated **at build time** by a `force-static` route handler. GitHub Pages serves it as an ordinary JSON file; there is no runtime search API. Index URLs include the repository base path, locale filtering keeps languages separate, and matching prose/heading results link to their section anchors. Interactive component runtime output is not indexed.

## Built-in Fumadocs authoring features

The centralized `src/components/blog/mdx.tsx` mapping extends `fumadocs-ui/mdx`. Use these components directly in article MDX without repeating imports:

- Code blocks: language-aware Shiki colors, copy buttons, filenames (`title="query.sql"`), highlighted lines (`{2}`), and framework typography.
- Headings: permalink anchors, copy-anchor buttons and section search links.
- Tables: native responsive overflow wrapper.
- `Callout`: `title` and `type` (`info`, `warn`, `error`, `success`, `idea`). TL;DR reuses this component.
- `Note`: collapsible secondary note block (native `<details>`, default collapsed, zero client JS) for pinned system versions, environment scope, or caveats that should not clutter the prose, e.g. `<Note title="核验基线">...</Note>`. Accepts nested `<Cite id="..." />` markers.
- `mermaid` fenced blocks: validated at build time and rendered on demand client-side with light/dark support and click-to-zoom dialog; pass optional fence meta ` ```mermaid title="..." caption="..." ` (`title` for accessible label and zoom heading, `caption` for takeaway, legend, and simplification scope).
- Images (`ArticleImage`): wrapped in `fumadocs-ui` `ImageZoom` for click-to-zoom while preserving `withBase` and static `<img>` output.
- Highlights toggle: optional `<mark>key sentence</mark>` tags power the TOC card's 「重点 / Highlights」 reading switch (clean by default; articles without `<mark>` automatically fall back to body `<strong>`).
- `Tabs` / `Tab`: `items={["SQL", "Python"]}` with a `<Tab>` per item.
- `Steps` / `Step`: numbered workflows.
- `Accordions` / `Accordion`: expandable details.
- `Cards` / `Card` and code-block tabs are also included in the default MDX mapping.

Create the Chinese draft in `content/blog/<slug>/article-zh.mdx` first, then add `article-en.mdx` after the Chinese draft is settled; the repository starts with no published articles. **Keep blank lines between JSX tags and Markdown blocks** (headings, paragraphs, fenced code), including inside Tabs and Steps.

The article page uses Fumadocs `DocsBody`, `EditOnGitHub`, its scroll-aware TOC primitives for desktop, and `InlineTOC` on mobile. A Fumadocs root provider manages search hotkeys, focus handling, localized UI, and persistent light/dark themes. The theme button toggles colors; `D` is the built-in theme shortcut. giscus follows the selected theme. The published blog homepage, translation identity and missing-translation behavior remain specific to this writing system.

`fumadocs-ui/style.css` supplies the precompiled UI/theme styles, so this project does not need a separate Tailwind build pipeline. Fumadocs UI **16.17.5** exactly matches Core **16.17.5**. UI links use the existing static navigation adapter to avoid runtime RSC rewrite dependencies. A full documentation sidebar was deliberately not enabled for the small blog; native reader/authoring components are composed into the blog layout instead.

Official references: [MDX code blocks](https://www.fumadocs.dev/docs/ui/components/codeblock), [search](https://www.fumadocs.dev/docs/search), [static builds](https://www.fumadocs.dev/docs/deploying/static), [inline TOC](https://www.fumadocs.dev/docs/ui/components/inline-toc).

### Article references

Keep the bibliography in `content/blog/<slug>/references.bib`, next to `zh.mdx` and `en.mdx`. Both languages share one file, so each source is declared once and cited by its BibTeX key. The parser accepts braced, quoted and bare field values, `%` line comments, value concatenation with `#`, and skips `@comment`, `@preamble` and `@string` blocks.

```bibtex
@misc{mdx-components,
  title = {Using MDX — Components},
  url = {https://mdxjs.com/docs/using-mdx/#components},
  urldate = {2026-12-04},
}
```

Every entry requires a verified `title` and an absolute HTTP(S) `url`. When present, `author` or `editor`, `year` or `date`, `version` or `edition`, `journal`, `booktitle`, `publisher`, `school`, `institution`, `howpublished`, `doi` and `urldate` are mapped into the displayed reference; only add verified information. Citation keys must be unique in the file and may contain letters, digits, `.`, `_`, `:` and `-`.

Place `<Cite id="mdx-components" />` next to the supported claim. `Cite` is available without an import; its `id` must be a literal string, with no other props or children. Write markers directly in MDX, outside JavaScript expressions, exports or attribute values, so validation can resolve them without executing article code. The marker shows `[1]` and links to the corresponding source; numbering follows first use in the body, and repeated citations reuse the same number. Add a page, section or figure locator in the surrounding prose when needed to identify the supporting passage. Source titles link directly to their original URLs.

On screens at least 1280px wide, JavaScript places source cards in the right margin near their first body citation, keeping the TOC on the left. Nearby cards move down with a 16px gap to avoid overlapping. Activating a later citation of the same source moves its card beside that occurrence, highlights it and transfers keyboard focus without scrolling away from the passage. Layout updates after resizing, font loading and article/image size changes.

Browser Back/Forward restores the activated occurrence of a repeated citation; a direct fragment URL defaults to the source's first occurrence.

Smaller screens, printing and browsers without JavaScript use a normal bibliography below the body and before the footer. The same source nodes and fragment targets are used at every size, so native navigation and source links also work without JavaScript. Articles without a `references.bib` keep their existing layout; ordinary external links remain ordinary links and are not automatically added to the bibliography.

Entries that neither language cites stay in `references.bib`; they are not rendered, and `npm run validate` prints a warning that names them so the author can keep or remove them deliberately.

`npm run validate` validates article metadata (rejecting legacy frontmatter `references`), `series.yaml`, `references.bib`, citations, local image/GIF rules, quantitative figure/Mermaid complexity warnings (`scripts/figure-metrics.ts`), and skill frontmatter/line-count budgets (`scripts/skill-policy.ts`: `capabilities` ≤ 60 lines, `workflow` ≤ 80 lines). It does not fetch sources or establish that a citation supports a claim.

AI review runs five orthogonal specialist dimensions in parallel (`reviewer-structure`, `reviewer-evidence`, `reviewer-expression`, `reviewer-presentation`, `reviewer-occam`), bounded by `AI_REVIEW_CONCURRENCY` (default `4`). Each specialist loads only its scoped rules (32,000-character limit per batch) plus full article context and `REVIEW_FACTS.files[].mermaidDiagrams`. Settle all in-flight batches before failing so any established `reject` is preserved.

No GitHub issue form templates are required: when an issue is sparse or lacks primary sources, run `topic-intake` (`.agents/skills/capabilities/topic-intake/SKILL.md`) to clarify scope, gather 3–6 read primary sources, and diagnose familiarity; if unfamiliar, enter `guided-learning` (`.agents/skills/capabilities/guided-learning/SKILL.md`) before drafting.

### Review rules

Review proceeds from the article core through sections, paragraphs and sentences to tables and figures. Evidence, citations, terminology, statistics, and experiment delivery requirements are checked alongside each claim. The [layered rule catalog](review-rules/README.md) owns coding, counting, applicability, and rule strength; each rule separates strict prohibitions from recommendations.

| Layer           | Review question                                                                         | Rules                                                                                                                                                                                                                           |
| --------------- | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Article core | Are the reader, problem, contribution, evidence and boundary established?               | [Article rules](review-rules/01-article/)                                                                                                                                                                                       |
| 2. Sections     | Does each section answer a needed question, with the right material and prerequisites?  | [Common requirements](review-rules/02-section/general.md), [problem section](review-rules/02-section/problem.md), [experiments](review-rules/02-section/experiments/README.md), [headings](review-rules/02-section/headings.md) |
| 3. Paragraphs   | Do the sentences serve a clear purpose, and do adjacent paragraphs advance the section? | [Common requirements](review-rules/03-paragraph/general.md), [lists and numbering](review-rules/03-paragraph/lists.md)                                                                                                          |
| 4. Sentences    | Are meaning, syntax, wording, references and logical relationships clear and faithful?  | [Common requirements](review-rules/04-sentence/general.md), [mathematical notation](review-rules/04-sentence/notation.md)                                                                                                       |
| 5. Tables       | Does the layout preserve the comparison or lookup task?                                 | [Common layout](review-rules/05-presentation/tables/table.md), [types](review-rules/05-presentation/tables/README.md)                                                                                                           |
| 6. Figures      | Does the rendered figure explain structure, a process or results without distortion?    | [Common layout](review-rules/05-presentation/figures/image.md), [types](review-rules/05-presentation/figures/README.md)                                                                                                         |
| 7. Other        | Are evidence, statistics, citations, terminology and experiment delivery traceable?     | [Evidence and delivery](review-rules/06-other/)                                                                                                                                                                                 |

Use the most specific applicable rule; diagnose the article core before local presentation and do not repeat one structural gap at several levels. Write findings with [the review result template](example/review-result-template.md), one row per full leaf check code. The report generator validates coverage and derives counts; CI reads only `Review-Status`. Script-only checks use the same format, and an early exit never marks unrun checks as passed.
