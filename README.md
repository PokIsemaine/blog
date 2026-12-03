# Systems Notebook

A Git-first, English-first technical publication. Next.js App Router renders Fumadocs MDX **at build time**. GitHub Pages serves only the resulting HTML, CSS, JavaScript and assets. There are no runtime API routes, server actions, authentication services, or runtime application servers. The search-index route executes only during static export.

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

The public site is English-first, but new articles start with **one Chinese draft** by default. The repository-local agent skill is `.agents/skills/workflow/blog-writing/SKILL.md`; `AGENTS.md` points agents to it.

The default authoring sequence is:

1. Read this section, the TL;DR and authoring-feature sections below, and every rule in `review-rules/`. Check an existing article for frontmatter and MDX conventions.
2. Choose and declare the article type. `argument` is a thesis-driven judgment, decision, or method. `practice` is a first-hand engineering practice whose main deliverables are a usable artifact (code/config repository, evaluation harness, or result package) and its evaluation results. The type selects the flow template and the applicable review branch.
3. Pass the topic-quality gate before choosing a stable slug or drafting. A topic must add an original contribution beyond summarizing existing material. It must also produce information gain. For `argument`, readers should be able to make a technical decision under stated constraints or gain a new, evidence-backed conclusion. For `practice`, the article must deliver a real artifact plus a comparable evaluation (baseline or before/after, workload, metrics, protocol, cost) and a reusable engineering lesson; readers should be able to use or reproduce the artifact and understand where it applies. A documentation walkthrough, a step list without an artifact, or a result without a protocol does not pass. The gate is binary: both checks must pass. If either fails, refine the question or gather evidence instead of drafting.
4. Create `content/blog/<stable-slug>/discussion.md` from [the discussion template](example/discussion-log-template.md). Capture questions, hypotheses, sources, counterexamples, alternatives, and rejected directions there. During this phase, do not edit `zh.mdx` or `en.mdx`.
5. Distill the discussion into `flow.md` using [the argument template](example/article-flow-template.md) or [the practice template](example/article-flow-template-practice.md). It must include a working title, stable slug, audience, one main line (the main conclusion for `argument`, or the core artifact/practice and its evaluation takeaway for `practice`), evidence, scope, and a broad scenario narrowing to a concrete case (if any) and workload. For `argument`, keep the core in one paragraph and attach evidence to the section flow; rejected material stays in `discussion.md`. Expand paragraph and sentence flow after confirmation, reusing the outline for drafting. For `practice`, retain the discussion-to-body selection table and claim-evidence map. An `argument` title needs a supported strong judgment or concrete benefit. A `practice` title needs a concrete artifact, evaluation result, cost, failure boundary, or reusable benefit; `XX practice` alone is not enough. For `practice`, also pin the artifact, evaluation protocol, result version, and reproduction boundary. Discuss the flow with the author and do not draft the body until the author confirms it.
6. For articles that report experiments or practice evaluation results, confirm the external experiment or artifact repository, immutable code/data/result references, and one-click or manual entry before drafting. Keep full environment, parameter, command, and raw-log details in that repository; the article summarizes only decision-relevant setup and analysis conclusions. For controlled experiments or explicit causal attribution, order evidence as core end-to-end, ablation, scalability, then sensitivity analysis; omit inapplicable categories rather than inventing them. A `practice` article that reports evaluation results must pin its artifact, evaluation protocol, and results; it does not need ablation or the controlled-experiment order unless it reports a controlled comparison, ablation, or causal attribution.
7. Create only `content/blog/<stable-slug>/zh.mdx` with `lang: zh`, `type`, and `status: draft`. Write it from the selected core and supporting items in `flow.md`, following [the body template](example/body-writing-template.md). Secondary discussion material stays out of the body or is compressed into a single contextual sentence.
8. Run the validation checks, open the rendered draft in the local site, and get author feedback on the Chinese draft.
9. After the Chinese draft is settled, create `en.mdx` with the same slug and translate by meaning.
10. Publish only with explicit approval.

Do not create Chinese and English drafts in one pass. If the author explicitly asks for English-first drafting, follow that request.

The authoring workflow has three layers inside each article directory:

```text
discussion.md   messy working discussion: questions, sources, hypotheses, alternatives, rejected material
flow.md         confirmed core and section flow with evidence; paragraph outline after confirmation
zh.mdx/en.mdx   publishable body: only core and supporting content selected from the flow
```

`discussion.md` and `flow.md` are non-publishable working files. The content collection only compiles `.mdx`, validation ignores these two `.md` files, and AI review only reviews changed article `.mdx` files. Do not edit the body during discussion. When the article's main line changes, update the flow and reconfirm it before changing the body.

The `argument` flow is: a broad scenario narrowing to a concrete case (if any) with a defined workload, problem with existing approaches, key insight, method, experiments or evidence, and conclusion. The `practice` flow is: a broad scenario narrowing to the practice case, initial state, problem with existing approaches as background, implementation and key design decisions, evaluation design and results, result analysis and boundary, and artifacts or reproduction entry. Both flows are planning and reverse-outline checklists, not requirements to use those exact headings. The broad scenario must show which tasks face the problem, under what constraints, and with what observable consequence; it must not stop at an industry name or adjectives such as "large-scale". The concrete case, if present, must state its task, inputs, and representativeness, and must not be an isolated example readers cannot place. The workload must state the scale, access pattern, and data distribution that bound the conclusion, with data or a verifiable source when the article claims it represents a broader scenario. Selection-style articles may replace method and experiments with a decision framework and supporting evidence, but may not skip the problem, insight, evidence, or boundary conditions. Practice articles must show an artifact and evaluation results; they may omit controlled experiments or ablation when they do not claim causal attribution, but may not skip the decision chain, comparable evaluation, or applicability boundary.

Keep the problem framing solution-agnostic. Describe the task, constraints, and observable failure before introducing candidate implementations. Discuss the strengths and limitations of existing implementations in the background section, and keep method-specific mechanisms for the method section.

For system-design topics, use the [system-design writing template](example/system-design-writing-template.md) as a supplement to the selected argument or practice flow. It covers design derivation and real-system evolution, connects constraints to design choices, and includes guidance for figures and a worked hypothetical example. It preserves the existing article types and flow-confirmation gate.

`argument` articles that report experiments, and `practice` articles that report evaluation results, follow `.agents/skills/workflow/reproducible-experiment/SKILL.md`: runnable code, environment definitions, and raw results live in a separate experiment repository or a pinned artifact repository. The blog keeps the article, display figures or tables, small derived data snapshots, and links to immutable code, data, and result versions. Prefer a runnable notebook opened in Colab or Kaggle, pinned to an immutable commit; a Hugging Face Space is better treated as an interactive demo than as the full experiment runner. State what the entry can rerun and what it only displays, and disclose login, hardware, time, cost, and persistence limits. Keep the full image digest, host, kernel, disk, network, workload and measurement protocol in the experiment repository's `REPRODUCE.md` or `results/manifest.json`. In the article, keep only configuration that changes how readers interpret the result. Move dependency locks, cache resets, seeds, repetition counts, commands, install steps, literal code/data/result version labels and raw-log paths into the experiment repository, and link the reproduction block directly to an immutable commit, tag, release or revision. Retain dependency or platform versions only when they change how readers interpret the conclusion. A `practice` article without a controlled comparison or causal attribution does not need ablation, but it still needs a pinned artifact, evaluation protocol, results, and a reproduction boundary under [Practice report](review-rules/01-article/practice-report.md).

For `argument` experiments and `practice` articles that make controlled comparisons or an explicit causal attribution, present evidence in order: core end-to-end results first, then ablation, scalability, and sensitivity analysis. Omit a category that does not apply rather than fabricating it, but preserve the relative order of the categories that remain. End-to-end results establish that the full method works; ablation explains which design causes the effect; scalability shows whether that account survives larger data, models, resources, or workloads; sensitivity analysis exposes dependence on settings and the failure boundary.

When an ablation compares an aggregate metric, break the change down as far as the evidence allows. Split end-to-end latency into queueing, preprocessing, transfer, compute, postprocessing, and write-back; split total cost by compute, storage, network, and scheduling; split peak memory into weights, activations, caches, and temporary buffers; group quality metrics by error type, data slice, or failure stage. Use the same runs, workload, and statistic as the end-to-end result, state units and measurement boundaries, and reconcile components with the total or explain why they cannot be summed. Report absolute values or deltas as well as shares, because a stage whose share rises while total time falls has not necessarily become slower. If instrumentation perturbs behavior or a variant lacks a component measurement, report the reliable components and the limitation instead of inventing a complete breakdown.

For database, storage, network, distributed, compiler, runtime, or OS experiments, fix the host and workload instead of assuming a notebook is representative: record the kernel, CPU, memory, disk, NIC, isolation, mount options, topology, workload generator, warm-up, and repetitions. Use a pinned container or VM for system measurements; Colab and free Spaces are appropriate for userspace logic checks or demos, not for system-performance claims.

To revise expression without changing facts, evidence, scope, or the main argument/practice spine, follow `.agents/skills/atomic/content-expression-ablation/SKILL.md`. It treats expression as removable layers and keeps only ablations that pass fidelity and comprehension checks. For controlled comparisons of methods or reader effects, use `.agents/skills/workflow/content-expression-experiment/SKILL.md`, which calls the editing atom and keeps independent evaluation separate from its self-checks.

An article lives at `content/blog/<stable-id>/`, with the publishable bodies in `{zh,en}.mdx`. Both bodies use the **same slug**. A slug is both URL identity and discussion identity: treat it as permanent. No requirement couples publication status across languages.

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

For a `practice` article, frontmatter still records article identity and `type` only. The artifact, evaluation results, and access limits belong in the body's artifact/reproduction section, where the article can carry several links and explain which parts are public, private or unavailable.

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

The [review result template](example/review-result-template.md) defines the human-readable Markdown report: revision and scope, one paragraph for the article core, flow checks, strict prohibitions, recommendations, and unverified evidence or limitations. Local `ai-review.md`, the PR review comment and the Actions summary share this format. The model writes Markdown directly.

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

The model must cite supplied rules and head locations, distinguish established prohibitions from suggestions, and state verification gaps. Markdown body facts and editorial judgments are model assessments; CI does not validate individual finding fields. Review files, diffs and previous comments remain untrusted data. Prior comments are supplied only as fallible continuity context, and findings must be rechecked against the current HEAD. A reject is preserved rather than forcibly converted into acceptance.

The script automatically loads rules recursively from `review-rules/`; they do not need registration in `.github/ai-review.json`. The config's `prompt` sets concise reporting instructions, and optional repository-relative Markdown `skills` can add project-specific guidance. No extra skill is configured by default. `AI_REVIEW_CONFIG` optionally selects another config. Rules and configured guidance share a 32,000-character limit, are loaded from the base checkout and take effect after merging. The result template lives in `example/`. Providers use their normal text response API, with temperature 0 where supported.

### Failure and local checks

A missing or ambiguous status gets one repair retry. If still invalid, the generated report is `incomplete`; CI fails, while a local generator run warns without pretending to accept. Request, configuration and publication failures remain explicit errors. The generated Markdown is retained locally and in the Actions summary before publishing; if a comment update fails, the report is preserved and publication failure is recorded. The workflow also saves the report as an artifact.

No-article changes make no model or GitHub comment requests. Fork and Dependabot reviews are skipped rather than running untrusted code with credentials; skipping is not acceptance. Reports redact credentials and avoid user mentions. Acceptance does not replace deterministic content, build or test checks and does not approve, close or merge a PR.

```sh
npm run ai-review
npm run check:ai-review
```

The second command can also receive a report path, for example `npm run check:ai-review -- /tmp/review.md`. Regression tests cover Markdown transport, genuine reject/incomplete statuses, optional recommendations, ambiguous status examples, retry behavior, deterministic coverage failures, credential redaction and retained reports after publication errors.

## Compatibility and implementation notes

Locked versions: Next.js **16.4.6**, Fumadocs MDX **15.4.7**, Fumadocs Core **16.17.5**, React **19.3.1**, TypeScript **6.0.3**. Node **24** is used locally and in CI. `package-lock.json` locks the full graph; use `npm ci`.

Official [Next.js static-export documentation](https://nextjs.org/docs/app/guides/static-exports) and [Fumadocs static-build documentation](https://www.fumadocs.dev/docs/deploying/static) explicitly support this deployment model. [Fumadocs Next.js integration](https://www.fumadocs.dev/docs/mdx/next) supplies the build plugin. Generated route parameters cover all public pages, and unknown dynamic parameters are disabled. No hosting substitution was made.

The webpack build is explicit. On the tested Windows export, Next's client-router RSC prefetch filenames did not match emitted files on a plain static server. Site navigation therefore uses ordinary anchors, with a shared base-path helper, avoiding any RSC rewrite dependency. This trades client page transitions for predictable Pages behavior; interactive islands still hydrate normally. Fumadocs' dynamic-import cache-analysis warnings can occur during a clean webpack build; they did not prevent compilation or static export.

## Layout

- `content/blog/<id>/`: article working files and published bodies.
- `content/blog/<id>/discussion.md` and `flow.md`: non-publishable discussion and confirmed thinking flow.
- `content/blog/<id>/{en,zh}.mdx`: content and language-specific metadata.
- `source.config.ts`, `src/lib/schema.ts`: Fumadocs collection and shared schema.
- `src/app/`: statically generated language lists and article pages.
- `src/components/blog/`: navigation and giscus integration.
- `src/components/interactive/`: browser demos and reusable models.
- `scripts/`: content/export validation, tests, AI review.
- `.github/workflows/`: deterministic CI, Markdown review acceptance, Pages deployment.
- `example/`: article discussion, argument/practice flow, and body-writing templates.
- `.agents/skills/workflow/`: article writing and reproducible experiment workflows; coordinate stages, handoffs, confirmation gates and delivery.
- `.agents/skills/atomic/`: bounded tasks for expression ablation, interactive figure design, knowledge-gap issue capture and shared-skill routing. See the [skill catalog](.agents/skills/README.md) for inputs, outputs and responsibilities.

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

The project skill `.agents/skills/atomic/knowledge-gap-issue/SKILL.md` explains an unfamiliar concept and decides whether it belongs in the current article or a standalone topic. It checks existing articles and issues, keeps discussion-stage edits in `discussion.md`, and creates an issue only within existing authorization; otherwise it returns a draft. Invoke it as `$knowledge-gap-issue` or let Codex discover it from the repository.

## Shared skills

Cross-project reusable skills live in the private [`PokIsemaine/myskills`](https://github.com/PokIsemaine/myskills) repository. This public repository keeps only its own authoring workflows and uses `.agents/skills/atomic/myskills/SKILL.md` to route research, retrieval, editing, review, and figure work to a local checkout.

Install selected shared skills as symlinks in the local Codex skills directory:

```sh
scripts/install-myskills-skills.sh research multi-search no-ai-slop
```

The script resolves the checkout from `$MYSKILLS_HOME`, `../myskills`, or `~/myskills`, verifies its `origin`, and links the requested folders into `${CODEX_HOME:-$HOME/.codex}/skills`. It never copies private skill content into this repository. Use `--dry-run` to preview and `--check` to verify an existing installation. A name owned by a different skill is left untouched unless `--force` is passed.

## Search

Search uses Fumadocs Core's native ZBSearch engine and Fumadocs UI's accessible search dialog. Ctrl/Cmd+K opens it; arrow keys navigate results and Enter follows a result. The lazily downloaded `/search-index.json` contains only published articles and is generated **at build time** by a `force-static` route handler. GitHub Pages serves it as an ordinary JSON file; there is no runtime search API. Index URLs include the repository base path, locale filtering keeps languages separate, and matching prose/heading results link to their section anchors. Interactive component runtime output is not indexed.

## Built-in Fumadocs authoring features

The centralized `src/components/blog/mdx.tsx` mapping extends `fumadocs-ui/mdx`. Use these components directly in article MDX without repeating imports:

- Code blocks: language-aware Shiki colors, copy buttons, filenames (`title="query.sql"`), highlighted lines (`{2}`), and framework typography.
- Headings: permalink anchors, copy-anchor buttons and section search links.
- Tables: native responsive overflow wrapper.
- `Callout`: `title` and `type` (`info`, `warn`, `error`, `success`, `idea`). TL;DR reuses this component.
- `Tabs` / `Tab`: `items={["SQL", "Python"]}` with a `<Tab>` per item.
- `Steps` / `Step`: numbered workflows.
- `Accordions` / `Accordion`: expandable details.
- `Cards` / `Card` and code-block tabs are also included in the default MDX mapping.

Create the Chinese draft in `content/blog/<slug>/zh.mdx` first, then add `en.mdx` after the Chinese draft is settled; the repository starts with no published articles. **Keep blank lines between JSX tags and Markdown blocks** (headings, paragraphs, fenced code), including inside Tabs and Steps.

The article page uses Fumadocs `DocsBody`, `EditOnGitHub`, its scroll-aware TOC primitives for desktop, and `InlineTOC` on mobile. A Fumadocs root provider manages search hotkeys, focus handling, localized UI, and persistent light/dark themes. The theme button toggles colors; `D` is the built-in theme shortcut. giscus follows the selected theme. The published blog homepage, translation identity and missing-translation behavior remain specific to this writing system.

`fumadocs-ui/style.css` supplies the precompiled UI/theme styles, so this project does not need a separate Tailwind build pipeline. Fumadocs UI **16.17.5** exactly matches Core **16.17.5**. UI links use the existing static navigation adapter to avoid runtime RSC rewrite dependencies. A full documentation sidebar was deliberately not enabled for the small blog; native reader/authoring components are composed into the blog layout instead.

Official references: [MDX code blocks](https://www.fumadocs.dev/docs/ui/components/codeblock), [search](https://www.fumadocs.dev/docs/search), [static builds](https://www.fumadocs.dev/docs/deploying/static), [inline TOC](https://www.fumadocs.dev/docs/ui/components/inline-toc).

### Review rules

Review proceeds from the article core to section flow, paragraph flow, sentence flow within each paragraph, and concrete presentation. Figures and tables are classified by purpose, then checked by their constituent elements; each element distinguishes strict prohibitions from recommendations. See the [figure](review-rules/05-presentation/figures/README.md) and [table](review-rules/05-presentation/tables/README.md) indexes. Evidence, citations, terminology and reproduction requirements are checked alongside the relevant claim. See the [layered rule catalog](review-rules/README.md) for all criteria and ownership boundaries.

| Layer                            | Review question                                                                     | Rules                                                                                                                                                                                                                                                                                       |
| -------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Article core                  | Can one paragraph explain the reader, problem, contribution, evidence and boundary? | [Article core](review-rules/01-article/article-core.md), [contribution and identity](review-rules/01-article/)                                                                                                                                                                              |
| 2. Section flow                  | What does each section introduce, and why does it appear here?                      | [Section flow](review-rules/02-section-flow/section-flow.md), [section-specific criteria](review-rules/02-section-flow/)                                                                                                                                                                    |
| 3. Paragraph flow                | What does each paragraph add, and how does it advance the section?                  | [Paragraph flow](review-rules/03-paragraph-flow/paragraph-flow.md), [paragraph intent](review-rules/03-paragraph-flow/paragraph-intent.md)                                                                                                                                                  |
| 4. Intra-paragraph sentence flow | How does each sentence follow the previous one?                                     | [Sentence flow](review-rules/04-sentence-flow/sentence-flow.md)                                                                                                                                                                                                                             |
| 5.1 Sentence presentation        | Is each sentence direct, accurate and understandable?                               | [Sentence and notation rules](review-rules/05-presentation/sentences/)                                                                                                                                                                                                                      |
| 5.2 Table presentation           | Does the table serve its comparison or lookup task?                                 | [Common layout](review-rules/05-presentation/tables/table.md), [table types and elements](review-rules/05-presentation/tables/README.md)                                                                                                                                                    |
| 5.3 Figure presentation          | Does the figure explain architecture, a method or experimental data?                | [Common layout](review-rules/05-presentation/figures/image.md), [architecture](review-rules/05-presentation/figures/architecture-diagram.md), [method](review-rules/05-presentation/figures/method-diagram.md), [experiment plots](review-rules/05-presentation/figures/experiment-plot.md) |
| 6. Other                         | Are evidence, citations, terminology and reproduction traceable?                    | [Evidence and delivery](review-rules/06-other/), [citations](review-rules/06-other/citation.md)                                                                                                                                                                                             |

Rule files are recursively loaded from the trusted base checkout, sorted by their full relative paths. Names use letters, digits, hyphens or underscores and a `.md` extension. Numbered directories establish the layer order; `README.md` files are indexes and are not loaded as rules. Add or edit a rule without config registration. At least one model rule is required, and rules, the prompt and review skills share a 32,000-character guidance limit.

Use the most specific applicable rule for each issue. An unclear article core is diagnosed before local presentation; do not repeat one structural gap at several levels. Image/table subtypes are considered only when that medium exists, then chosen by its actual purpose. Workload bounds belong to workload specificity; a concrete workload with an overstated conclusion belongs to evidence. A missing or mismatched source belongs to citations; a claim unsupported even by its citations belongs to evidence. Shared layout problems belong to the common image/table rule.

Every rule separates **strict prohibitions** from **recommendations**. An evidenced prohibition needs correction or a supported rebuttal; recommendations allow trade-offs and cannot be upgraded merely because the author did not adopt them. Reviewer-only prohibitions constrain the reviewer and are not article defects. See [rule strength](review-rules/README.md#约束强度).

The [Markdown review template](example/review-result-template.md) keeps article core, flow checks, prohibitions, recommendations and verification gaps separate. Findings cite the applicable rule, exact location, evidence and a concrete correction. CI reads only `Review-Status`. Script-only PR linkage and article coverage checks run before the model and use the same report format.
