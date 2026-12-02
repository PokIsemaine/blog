# Repository Instructions

## Skill organization

Repository skills are grouped under `.agents/skills/workflow/` and `.agents/skills/atomic/`; see [.agents/skills/README.md](.agents/skills/README.md) for the catalog. Workflow skills coordinate stages, handoffs, confirmation gates and delivery. Atomic skills complete one bounded subtask and can be called independently or by a workflow. Classify by responsibility, not by step count. Keep article templates in `example/` and layered content acceptance criteria in `review-rules/`; follow `review-rules/README.md` from article core through section, paragraph and sentence flow to presentation, checking evidence and citations alongside each claim.

Every skill identifies its trigger, inputs, outputs, task boundary and completion criteria. Workflows name stage order, branches, confirmation points and atomic-skill handoffs; atomic skills return one bounded result. Rule strength comes from `review-rules/`, copyable templates belong in `example/`, and skills explain when to use them. Preserve existing authorization, do not expand task scope, and provide an executable fallback when dependencies are unavailable.

## Blog writing workflow

This repository keeps its authoring workflow in `.agents/skills/workflow/blog-writing/SKILL.md`. Read and follow that skill before creating or changing anything under `content/blog/`.

Each review rule separates strict prohibitions from recommendations. Honor explicit prohibitions and their applicability conditions; treat recommendations as choices with trade-offs. Do not turn a style preference into a violation. Use `example/review-result-template.md` for review results and PR review comments. Reports are Markdown with one `Review-Status: accept/reject/incomplete/skipped` line. CI checks only the status; unresolved established prohibitions mean reject, recommendations alone allow accept, and incomplete/skipped are not acceptance.

The default sequence is:

1. Read the authoring sections of `README.md` and `review-rules/README.md` and every rule file under its numbered layers.
2. Choose the article type and declare it in frontmatter: `argument` for a thesis-driven judgment, decision, or method; `practice` for a first-hand engineering practice whose main deliverables are a usable artifact (code/config repository, evaluation harness, or result package) and its evaluation results.
3. Pass the topic-quality gate: require an original contribution beyond summary, plus information gain. For `argument`, that means a technical decision or an evidence-backed conclusion. For `practice`, it means a real artifact plus a comparable evaluation (baseline or before/after, workload, metrics, protocol, cost) and a reusable engineering lesson; a documentation walkthrough, a step list without an artifact, or a result without a protocol does not pass.
4. Create `content/blog/<slug>/discussion.md` and put questions, hypotheses, sources, counterexamples, alternatives, and rejected directions there. During discussion, do not edit `zh.mdx` or `en.mdx`.
5. Distill the discussion into `content/blog/<slug>/flow.md`, using `example/article-flow-template.md` for `argument` or `example/article-flow-template-practice.md` for `practice`. Confirm a working title, stable slug, audience, one main line (the main conclusion for `argument`, or the core artifact/practice and its evaluation takeaway for `practice`), evidence, and scope. The title, slug, and main line must identify the same topic and scope. Fix the concrete application scenario and workload, including its scale, access pattern, data distribution, and the data or source showing that it is representative. For `argument`, keep one core paragraph and a section flow with supporting evidence; keep rejected material in `discussion.md`, and expand paragraph and sentence flow only after confirmation. For `practice`, retain the discussion-to-body selection table and claim-evidence map, and pin the artifact, evaluation protocol, result version, and reproduction boundary. Keep the problem framing at the task-and-constraint level and discuss existing implementations in the background. Do not draft until the user confirms the flow.
6. For articles that report experiments or practice evaluation results, confirm the external experiment or artifact repository, immutable code/data/result references, and one-click or manual entry before drafting. Keep full environment, parameter, command, and raw-log details in that repository; the article summarizes only decision-relevant setup and analysis conclusions. For controlled experiments or explicit causal attribution, order evidence as core end-to-end, ablation, scalability, then sensitivity analysis; omit inapplicable categories rather than inventing them. Break aggregate end-to-end metrics into measurable stages, components, or resources where possible, and state when instrumentation prevents a reliable breakdown. A `practice` article that reports evaluation results must pin its artifact, evaluation protocol, and results; it does not need ablation or the controlled-experiment order unless it reports a controlled comparison, ablation, or causal attribution.
7. Create only `content/blog/<slug>/zh.mdx` with `lang: zh`, `type`, and `status: draft`, using only core or supporting items selected in `flow.md`. Secondary discussion material stays out of the body or is compressed into a single contextual sentence.
8. Validate the Chinese draft and stop for review.
9. After the Chinese draft is settled, create `en.mdx` and validate again.
10. Publish only with explicit approval.

Do not create bilingual drafts in one pass. Do not translate before the Chinese draft is settled.

## Content expression ablation

When the user asks to ablate, compress, or compare the expression of an existing draft without changing its facts, argument, or practice spine, follow `.agents/skills/atomic/content-expression-ablation/SKILL.md`. This is separate from experimental ablation in `review-rules/06-other/ablation.md`.

For a controlled content-expression experiment, use `.agents/skills/workflow/content-expression-experiment/SKILL.md`; it calls the editing atom and loads its experiment protocol as needed before comparisons or empirical readability claims.

## Shared skills

Cross-project reusable skills live in the private `PokIsemaine/myskills` repository. Read `.agents/skills/atomic/myskills/SKILL.md` when a task needs research, multi-source retrieval, line editing, review, or figure work beyond the blog-specific workflow. Import selected skills into the local agent environment with `scripts/install-myskills-skills.sh`; do not copy private skill content into this public repository.
