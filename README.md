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

The public site is English-first, but new articles start with **one Chinese draft** by default. The repository-local agent skill is `.agents/skills/blog-writing/SKILL.md`; `AGENTS.md` points agents to it.

The default authoring sequence is:

1. Read this section, the TL;DR and authoring-feature sections below, and every rule in `review-rules/`. Check an existing article for frontmatter and MDX conventions.
2. Choose and declare the article type. `argument` is a thesis-driven judgment, decision, or method. `practice` is a first-hand engineering practice whose main deliverables are a usable artifact (code/config repository, evaluation harness, or result package) and its evaluation results. The type selects the flow template and the applicable review branch.
3. Pass the topic-quality gate before choosing a stable slug or drafting. A topic must add an original contribution beyond summarizing existing material. It must also produce information gain. For `argument`, readers should be able to make a technical decision under stated constraints or gain a new, evidence-backed conclusion. For `practice`, the article must deliver a real artifact plus a comparable evaluation (baseline or before/after, workload, metrics, protocol, cost) and a reusable engineering lesson; readers should be able to use or reproduce the artifact and understand where it applies. A documentation walkthrough, a step list without an artifact, or a result without a protocol does not pass. The gate is binary: both checks must pass. If either fails, refine the question or gather evidence instead of drafting.
4. Create `content/blog/<stable-slug>/discussion.md` from [the discussion template](.agents/skills/blog-writing/references/discussion-log-template.md). Capture questions, hypotheses, sources, counterexamples, alternatives, and rejected directions there. During this phase, do not edit `zh.mdx` or `en.mdx`.
5. Distill the discussion into `flow.md` using [the argument template](.agents/skills/blog-writing/references/article-flow-template.md) or [the practice template](.agents/skills/blog-writing/references/article-flow-template-practice.md). It must include a working title, stable slug, audience, one main line (the main conclusion for `argument`, or the core artifact/practice and its evaluation takeaway for `practice`), evidence, scope, a broad scenario narrowing to a concrete case (if any) and workload, a discussion-to-body selection table, and a claim-evidence map. An `argument` title needs a supported strong judgment or concrete benefit. A `practice` title needs a concrete artifact, evaluation result, cost, failure boundary, or reusable benefit; `XX practice` alone is not enough. For `practice`, also pin the artifact, evaluation protocol, result version, and reproduction boundary. Discuss the flow with the author and do not draft the body until the author confirms it.
6. For articles that report experiments or practice evaluation results, confirm the external experiment or artifact repository, immutable code/data/result references, reproduction level, and one-click or manual entry before drafting. Keep full environment, parameter, command, and raw-log details in that repository; the article summarizes only decision-relevant setup and analysis conclusions. For controlled experiments or explicit causal attribution, order evidence as core end-to-end, ablation, scalability, then sensitivity analysis; omit inapplicable categories rather than inventing them. A `practice` article that reports evaluation results must pin its artifact, evaluation protocol, and results; it does not need ablation or the controlled-experiment order unless it reports a controlled comparison, ablation, or causal attribution.
7. Create only `content/blog/<stable-slug>/zh.mdx` with `lang: zh`, `type`, and `status: draft`. Write it from the selected core and supporting items in `flow.md`, following [the body template](.agents/skills/blog-writing/references/body-writing-template.md). Secondary discussion material stays out of the body or is compressed into a single contextual sentence.
8. Run the validation checks, open the rendered draft in the local site, and get author feedback on the Chinese draft.
9. After the Chinese draft is settled, create `en.mdx` with the same slug and translate by meaning.
10. Publish only with explicit approval.

Do not create Chinese and English drafts in one pass. If the author explicitly asks for English-first drafting, follow that request.

The authoring workflow has three layers inside each article directory:

```text
discussion.md   messy working discussion: questions, sources, hypotheses, alternatives, rejected material
flow.md         confirmed thinking flow: one main line, type-specific argument or practice chain, claim-evidence map, body selection
zh.mdx/en.mdx   publishable body: only core and supporting content selected from the flow
```

`discussion.md` and `flow.md` are non-publishable working files. The content collection only compiles `.mdx`, validation ignores these two `.md` files, and AI review only reviews changed article `.mdx` files. Do not edit the body during discussion. When the article's main line changes, update the flow and reconfirm it before changing the body.

The `argument` flow is: a broad scenario narrowing to a concrete case (if any) with a defined workload, problem with existing approaches, key insight, method, experiments or evidence, and conclusion. The `practice` flow is: a broad scenario narrowing to the practice case, initial state, problem with existing approaches as background, implementation and key design decisions, evaluation design and results, result analysis and boundary, and artifacts or reproduction entry. Both flows are planning and reverse-outline checklists, not requirements to use those exact headings. The broad scenario must show which tasks face the problem, under what constraints, and with what observable consequence; it must not stop at an industry name or adjectives such as "large-scale". The concrete case, if present, must state its task, inputs, and representativeness, and must not be an isolated example readers cannot place. The workload must state the scale, access pattern, and data distribution that bound the conclusion, with data or a verifiable source when the article claims it represents a broader scenario. Selection-style articles may replace method and experiments with a decision framework and supporting evidence, but may not skip the problem, insight, evidence, or boundary conditions. Practice articles must show an artifact and evaluation results; they may omit controlled experiments or ablation when they do not claim causal attribution, but may not skip the decision chain, comparable evaluation, or applicability boundary.

Keep the problem framing solution-agnostic. Describe the task, constraints, and observable failure before introducing candidate implementations. Discuss the strengths and limitations of existing implementations in the background section, and keep method-specific mechanisms for the method section.

`argument` articles that report experiments, and `practice` articles that report evaluation results, follow `.agents/skills/reproducible-experiment/SKILL.md`: runnable code, environment definitions, and raw results live in a separate experiment repository or a pinned artifact repository. The blog keeps the article, display figures or tables, small derived data snapshots, and links to immutable code, data, and result versions. Prefer a runnable notebook opened in Colab or Kaggle, pinned to an immutable commit; a Hugging Face Space is better treated as an interactive demo than as the full experiment runner. State whether the entry demonstrates, smoke-tests, or fully reproduces the result and disclose login, hardware, time, cost, and persistence limits. Keep the full image digest, host, kernel, disk, network, workload and measurement protocol in the experiment repository's `REPRODUCE.md` or `results/manifest.json`. In the article, keep only configuration that changes how readers interpret the result. Move dependency locks, cache resets, seeds, repetition counts, commands, install steps, literal code/data/result version labels and raw-log paths into the experiment repository, and link the reproduction block directly to an immutable commit, tag, release or revision. Retain dependency or platform versions only when they change how readers interpret the conclusion. A `practice` article without a controlled comparison or causal attribution does not need ablation, but it still needs a pinned artifact, evaluation protocol, results, and a reproduction boundary under [Practice report](review-rules/practice-report.md).

For `argument` experiments and `practice` articles that make controlled comparisons or an explicit causal attribution, present evidence in order: core end-to-end results first, then ablation, scalability, and sensitivity analysis. Omit a category that does not apply rather than fabricating it, but preserve the relative order of the categories that remain. End-to-end results establish that the full method works; ablation explains which design causes the effect; scalability shows whether that account survives larger data, models, resources, or workloads; sensitivity analysis exposes dependence on settings and the failure boundary.

When an ablation compares an aggregate metric, break the change down as far as the evidence allows. Split end-to-end latency into queueing, preprocessing, transfer, compute, postprocessing, and write-back; split total cost by compute, storage, network, and scheduling; split peak memory into weights, activations, caches, and temporary buffers; group quality metrics by error type, data slice, or failure stage. Use the same runs, workload, and statistic as the end-to-end result, state units and measurement boundaries, and reconcile components with the total or explain why they cannot be summed. Report absolute values or deltas as well as shares, because a stage whose share rises while total time falls has not necessarily become slower. If instrumentation perturbs behavior or a variant lacks a component measurement, report the reliable components and the limitation instead of inventing a complete breakdown.

For database, storage, network, distributed, compiler, runtime, or OS experiments, fix the host and workload instead of assuming a notebook is representative: record the kernel, CPU, memory, disk, NIC, isolation, mount options, topology, workload generator, warm-up, and repetitions. Use a pinned container or VM for system measurements; Colab and free Spaces are appropriate for userspace logic checks or demos, not for system-performance claims.

To revise expression without changing facts, evidence, scope, or the main argument/practice spine, follow `.agents/skills/content-expression-ablation/SKILL.md`. It treats expression as removable layers and keeps only ablations that pass fidelity and comprehension checks. For a controlled comparison, use the experiment protocol in `.agents/skills/content-expression-ablation/references/experiment-workflow.md`.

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

For a `practice` article, frontmatter still records article identity and `type` only. The artifact, evaluation results, reproduction level and access limits belong in the body's artifact/reproduction section, where the article can carry several links and explain which parts are public, private or unavailable.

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
5. Configure a branch protection rule/ruleset requiring **Deterministic checks**. Merely defining CI does not prevent GitHub from allowing a merge; requiring the check does. Do not require advisory AI review.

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

## Advisory AI review

`ai-review.yml` runs on PR creation, updates, reopening, ready-for-review and description edits. It is separate from deterministic CI and never edits article files or blocks the build. Setup:

- Add Actions **secret** `AI_API_KEY`.
- Set Actions **variable** `AI_MODEL` to a model supported by your chosen provider.
- Optional `AI_PROVIDER`: `openai-compatible` (default), `deepseek`, or `anthropic`.
- Optional `AI_BASE_URL`: HTTPS API prefix such as `https://api.openai.com/v1`, an OpenAI-compatible provider's endpoint, or `https://api.anthropic.com/v1`.
- Permit the workflow's `issues: write` and `pull-requests: write` permissions for its single PR conversation comment. No personal access token is required.

Every reviewed PR must link an issue in its description. The workflow reads the PR body from the event and accepts `#123`, `owner/repo#123`, or a full GitHub issue URL outside fenced code, inline code and HTML comments. A missing or empty description returns `reject` with `review-rules/pr-issue-link.md` before content review; editing the description reruns the check. This is a deterministic check inside the advisory workflow, so it adds no required branch-protection status and remains skipped for fork and Dependabot PRs. Local runs without `PR_BODY` skip the check.

For DeepSeek, configure secret `AI_API_KEY`, variable `AI_PROVIDER=deepseek`, and `AI_MODEL` with an available model (for example `deepseek-flash`). Leave `AI_BASE_URL` unset to use `https://api.deepseek.com`. The adapter explicitly enables [thinking mode](https://api-docs.deepseek.com/guides/thinking_mode) with a larger output budget and request timeout, and uses [JSON Output](https://api-docs.deepseek.com/guides/json_mode/) for the final review object.

Customize `.github/ai-review.json` with `prompt` (review instructions) and `skills` (repository-relative Markdown paths, including `SKILL.md`). The default skill is `.github/review-skills/technical-writing.md`. Variable `AI_REVIEW_CONFIG` optionally selects another config. Skills are read as instructions, not executed; referenced files are not recursively loaded. Skill paths must resolve inside the checkout. Config is strictly validated; total guidance is capped at 32,000 characters. The fixed JSON contract takes precedence. Config and skills are loaded from the trusted base checkout, so PR edits take effect after merging. Suggestions are returned in Chinese as separate JSON array entries.

OpenAI-compatible providers must implement chat completions and JSON response format; Anthropic uses its Messages API adapter. Provider/model availability, account billing and article-sharing approval are the repository owner's responsibility.

The reviewer checks the base/head diff, changed MDX, sibling translations and explicitly imported interactive modules (including a local `.ts` model). Component-only edits directly referenced by an article also trigger review. Import discovery is deliberately bounded, not a whole-program dependency analyzer; indirect dependency changes may need a small related article change to trigger review.

Before calling the model, the trusted script computes authoritative facts for each supplied file: exact head line count and supplied range, TLDR unit counts against the 120-unit limit, whether images/tables/formulas/code are present, whether the article discusses experiments or evaluations, the declared `articleType`, and which review rules apply. The model cannot make a rule applicable merely by asking for it. An article without images does not trigger `image.md`; an article without tables does not trigger `table.md`; an explicitly decision-only argument is not forced into an ablation review, and a practice article without a controlled comparison or attribution is not forced into ablation or experiment-order review.

Responses must match exactly:

```json
{
  "结论": "ac",
  "文章主线": "One sentence: the argument's main conclusion, or the practice's core artifact and evaluation takeaway.",
  "问题": [
    {
      "severity": "advisory",
      "rule": "review-rules/evidence.md",
      "file": "content/blog/example/zh.mdx",
      "line": 12,
      "endLine": 12,
      "action": "rewrite",
      "scope": "section",
      "issue": "The claim is not supported.",
      "fix": "Cite the result or narrow the conclusion."
    }
  ]
}
```

`severity` is `blocking` or `advisory` in the common output schema. Model content findings are normalized to `advisory` with an `ac` verdict; only deterministic checks such as a missing issue link or an incomplete/overlong article can produce `blocking` and `reject`. If the model returns `reject` or blocking severity, the script downgrades it and records the adjustment instead of letting sampling noise block the PR. The script rejects unknown rules, files that were not supplied, line numbers outside the supplied range, and verdict/severity mismatches. It removes findings for inapplicable rules and false TLDR-length claims based on the computed count. If the same range receives opposing `add` and `remove` instructions, a deterministic merge keeps one direction and records the decision in a `归并` array.

For `argument`, the `文章主线` field holds the one-sentence main conclusion. For `practice`, it holds the core artifact or practice and its evaluation takeaway rather than a thesis.

The reviewer reads the previous bot comment before the model call and supplies it as fallible continuity context. The model must recheck prior issues against the current HEAD rather than inventing a new direction on every synchronize event. Temperature is set to `0` where the provider honors it. DeepSeek thinking mode is explicitly enabled, so its higher token budget includes reasoning before the final JSON; model requests get up to seven minutes while GitHub API requests keep the shorter timeout.

Every article must be supplied in full. A source file above 18,000 characters, or an article that cannot fit in the remaining total context budget, produces a deterministic blocking finding under `review-rules/article-length.md`. The reviewer does not call the model or downgrade to a partial article review. This keeps length and scope discipline as an authoring requirement rather than hiding it behind a smaller review window. Diff or interactive-dependency context can still be bounded, but every issue must stay inside supplied head lines. Invalid JSON, schema failures, or contract failures receive one repair retry with validation feedback. Verdicts are advisory; they do not approve, close or merge PRs. AI technical assessments remain fallible.

One bot-authored comment is updated by a stable marker instead of repeatedly posting; the same content is written to the Actions summary and `ai-review.md` before contacting GitHub. If querying, creating or updating the comment fails, the generated review is retained and the summary marks comment publication as failed. Missing API credentials explicitly report a skipped review. Model requests, invalid model output, configuration failures, and GitHub comment operations have separate diagnostics. Invalid output is reported as `category=invalid_model_output` with the failure reason and `attempts=2`; it is distinct from a model request or review-unavailable failure. When `GITHUB_ACTIONS=true`, model output that remains invalid after the repair retry still exits non-zero. A local run keeps the retry and diagnostic but exits zero with a warning report beginning “本地 AI review 未完成，仅警告”; the warning is not an acceptance verdict and does not replace `npm run validate`, the build, or tests. Network, authentication, configuration, deterministic contract, and GitHub failures continue to exit non-zero in both environments. HTTP failures report the status and a validated GitHub Request ID when available; network failures use the fixed `network_error` category. Logs omit tokens, URLs, request/response bodies and article content. Findings redact the API key. Do not store credentials in content files.

The regression suite includes fixtures for a 115-unit TLDR, an inapplicable image/table finding, advisory-only acceptance, overlong articles rejected without a model call, out-of-range lines, conflicting add/remove instructions, repeated normalization of a 22-item review, five sampled reviews that cannot turn wording changes into blocking findings, and invalid-output repair. These tests cover the deterministic invariants without spending model tokens.

**Trust boundary:** this workflow checks out and executes the trusted **base commit** reviewer, reads PR files using `git show`, and never executes PR MDX or components with an LLM secret. It does not use `pull_request_target`. Fork and Dependabot PRs explicitly skip secret-backed review and still run deterministic checks. Changes to the reviewer itself take effect after merging. Bootstrap this system on the production branch before expecting its first review run. As with any repository secret, only grant write access to trusted collaborators who can change workflows.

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
- `.github/workflows/`: deterministic CI, advisory review, Pages deployment.
- `.agents/skills/`: repository-scoped Codex workflows, including blog drafting and its discussion, flow, and body templates, argument/practice flow branches, interactive experiment figures, reproducible experiment delivery, knowledge-gap issue capture, and a bridge to the private shared-skill repository.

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

The project skill `.agents/skills/knowledge-gap-issue/SKILL.md` turns a durable "I don't understand X" moment into a GitHub issue for later writing. It first distinguishes a concept that belongs in the current article from one that needs a standalone systematic introduction, then checks existing issues and articles for duplicates. Only the standalone case becomes an issue. Invoke it as `$knowledge-gap-issue` or let Codex discover it from the repository.

## Shared skills

Cross-project reusable skills live in the private [`PokIsemaine/myskills`](https://github.com/PokIsemaine/myskills) repository. This public repository keeps only its own authoring workflows and uses `.agents/skills/myskills/SKILL.md` to route research, retrieval, editing, review, and figure work to a local checkout.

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

Each Markdown file in the root `review-rules/` directory defines one rule. Files named with letters, digits, hyphens or underscores and a `.md` extension are automatically loaded from the trusted base checkout, in filename order. Add or edit a rule file to customize review criteria; no config registration is required. At least one rule is required. Rules and skills share the 32,000-character guidance limit.

| Category                   | What to check                                                                                                                                                                                                                                  | Rules                                                                                                                                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PR linkage                 | Does the PR description link the issue that motivates the change?                                                                                                                                                                              | [PR issue link](review-rules/pr-issue-link.md)                                                                                                                                                      |
| Article identity           | Do the title, directory/slug, and body core describe the same topic, scope, and conclusion or core artifact/evaluation, with a supported judgment, benefit, or evaluation result?                                                              | [Title and slug alignment](review-rules/title-slug-alignment.md)                                                                                                                                    |
| Contribution and main line | Does the article pass the type-specific topic-quality gate by adding an original contribution and information gain, and does it develop one main line (a conclusion, or a core artifact/practice and its evaluation takeaway)?                 | [Original contribution](review-rules/original-contribution.md), [Single conclusion](review-rules/single-conclusion.md)                                                                              |
| Practice reporting         | Does a `practice` article deliver a pinned artifact, comparable evaluation results, a decision chain, and reusable boundaries?                                                                                                                 | [Practice report](review-rules/practice-report.md)                                                                                                                                                  |
| Experiment delivery        | Are runnable experiment or practice artifacts kept outside the blog, are code/data/results pinned, does the article state what readers can reproduce, and does it keep only decision-relevant setup in the body?                               | [Reproducible experiment](review-rules/reproducible-experiment.md), [Experiment description](review-rules/experiment-description.md)                                                                |
| Summary and abstract       | Does the TLDR state the argument or practice spine without relying on undefined concepts, within 120 semantic units?                                                                                                                           | [Summary](review-rules/summary.md)                                                                                                                                                                  |
| Structure and order        | Do the first three paragraphs establish the topic from a broad scenario to a concrete case (if any), does the problem stay solution-agnostic, do sections give the overall idea before the details, and does each paragraph advance one point? | [Opening](review-rules/opening.md), [Problem section](review-rules/problem-section.md), [Overall idea first](review-rules/high-level-idea.md), [Paragraph intent](review-rules/paragraph-intent.md) |
| Problem scope              | Is the application scenario and workload concrete enough to judge applicability, and is its representativeness supported by data or a verifiable source?                                                                                       | [Workload specificity](review-rules/workload-specificity.md)                                                                                                                                        |
| Language and notation      | Are terms consistent, do formulas and symbols convey their physical meaning, and are claims and limits stated directly?                                                                                                                        | [Terminology](review-rules/terminology.md), [Notation](review-rules/notation.md), [Direct writing](review-rules/direct-writing.md), [Academic expression](review-rules/academic-expression.md)      |
| Evidence and experiments   | Do claims have support, do controlled experiments follow the evidence chain, do ablations isolate the claimed effect, and can readers rerun them?                                                                                              | [Evidence](review-rules/evidence.md), [Experiment order](review-rules/experiment-order.md), [Ablation](review-rules/ablation.md), [Reproducible ablation](review-rules/reproducible-ablation.md)    |
| Figures and tables         | Do figures and tables serve a purpose, and is their text legible at the rendered size?                                                                                                                                                         | [Images](review-rules/image.md), [Tables](review-rules/table.md)                                                                                                                                    |
| Reviewability              | Is every article small enough to be supplied and reviewed in full?                                                                                                                                                                             | [Article length](review-rules/article-length.md)                                                                                                                                                    |

Use the most specific rule for each issue. Use Title and slug alignment when the title, directory/slug, and body thesis or core artifact point to different topics, scopes, or promises, or when an otherwise aligned title is merely a topic label without a supported judgment, benefit, or evaluation result; use Single conclusion instead when the identity is coherent but the body develops competing conclusions. Use Practice report when a `practice` article lacks a pinned artifact, comparable evaluation results, a decision chain, an observation/inference distinction, or a reusable boundary. Use Workload specificity when the scenario or workload is too generic, lacks scale or access-pattern bounds, or is generalized beyond the data that supports its representativeness; use Evidence instead when the workload is concrete but a claim still exceeds the measurements. Use Opening when the first three paragraphs fail broadly to establish the topic or main point, open with an isolated narrow case readers cannot place, or stay at an abstract industry level instead of narrowing to the article's scenario. Use Problem section when solution names, implementation details, or implementation critiques leak into the problem framing; those details belong in the background, method, or evidence. Use Overall idea first when details elsewhere in the article precede the explanation readers need to follow them. A formula whose symbols are defined but whose terms are never connected to real quantities belongs under Notation. Use Experiment order when controlled experiments exist but their argument order is wrong, such as tuning before end-to-end evidence. For an attribution claim, use Ablation if the comparison fails to isolate the factor or only reports an aggregate delta without a breakdown. Use Reproducible experiment when the code/data/result boundary or launch path is missing from an experiment or practice evaluation; use Experiment description when a valid repository exists but the article dumps operational detail instead of analysis. Use Reproducible ablation when the missing detail is specific to comparing variants. A table with unclear units belongs under Tables. A claim that exceeds the evidence in that table belongs under Evidence.

`review-rules/pr-issue-link.md` and `review-rules/article-length.md` are deterministic, script-only rules. They are not sent to the content model. All other rule files are available only when the file facts make them applicable.

Each model finding must name one supplied rule and provide a concrete `issue` and `fix`, with a head line inside the supplied range. For example:

```json
{
  "结论": "ac",
  "文章主线": "该文给出一个受约束的选型判断。",
  "问题": [
    {
      "severity": "advisory",
      "rule": "review-rules/evidence.md",
      "file": "content/blog/example/zh.mdx",
      "line": 12,
      "endLine": 12,
      "action": "rewrite",
      "scope": "section",
      "issue": "将单一工作负载的结果推广到所有场景。",
      "fix": "补充测试条件并收窄结论。"
    }
  ]
}
```

This validates rule references and output structure; whether a suggestion semantically matches its rule remains an AI assessment.
