# Repository Instructions

## Blog writing workflow

This repository keeps its authoring workflow in `.agents/skills/blog-writing/SKILL.md`. Read and follow that skill before creating or changing anything under `content/blog/`.

The default sequence is:

1. Read the authoring sections of `README.md` and every `review-rules/*.md` file.
2. Choose the article type and declare it in frontmatter: `argument` for a thesis-driven judgment, decision, or method; `practice` for a first-hand engineering practice whose main deliverables are a usable artifact (code/config repository, evaluation harness, or result package) and its evaluation results.
3. Pass the topic-quality gate: require an original contribution beyond summary, plus information gain. For `argument`, that means a technical decision or an evidence-backed conclusion. For `practice`, it means a real artifact plus a comparable evaluation (baseline or before/after, workload, metrics, protocol, cost) and a reusable engineering lesson; a documentation walkthrough, a step list without an artifact, or a result without a protocol does not pass.
4. Create `content/blog/<slug>/discussion.md` and put questions, hypotheses, sources, counterexamples, alternatives, and rejected directions there. During discussion, do not edit `zh.mdx` or `en.mdx`.
5. Distill the discussion into `content/blog/<slug>/flow.md`, using `article-flow-template.md` for `argument` or `article-flow-template-practice.md` for `practice`. Confirm a working title, stable slug, audience, one main line (the main conclusion for `argument`, or the core artifact/practice and its evaluation takeaway for `practice`), evidence, and scope. The title, slug, and main line must identify the same topic and scope. Fix the concrete application scenario and workload, including its scale, access pattern, data distribution, and the data or source showing that it is representative. Include a discussion-to-body selection table and a claim-evidence map; for `practice`, also pin the artifact, evaluation protocol, result version, and reproduction boundary. Keep the problem framing at the task-and-constraint level and discuss existing implementations in the background. Do not draft until the user confirms the flow.
6. For articles that report experiments or practice evaluation results, confirm the external experiment or artifact repository, immutable code/data/result references, reproduction level, and one-click or manual entry before drafting. Keep full environment, parameter, command, and raw-log details in that repository; the article summarizes only decision-relevant setup and analysis conclusions. For controlled experiments or explicit causal attribution, order evidence as core end-to-end, ablation, scalability, then sensitivity analysis; omit inapplicable categories rather than inventing them. Break aggregate end-to-end metrics into measurable stages, components, or resources where possible, and state when instrumentation prevents a reliable breakdown. A `practice` article that reports evaluation results must pin its artifact, evaluation protocol, and results; it does not need ablation or the controlled-experiment order unless it reports a controlled comparison, ablation, or causal attribution.
7. Create only `content/blog/<slug>/zh.mdx` with `lang: zh`, `type`, and `status: draft`, using only core or supporting items selected in `flow.md`. Secondary discussion material stays out of the body or is compressed into a single contextual sentence.
8. Validate the Chinese draft and stop for review.
9. After the Chinese draft is settled, create `en.mdx` and validate again.
10. Publish only with explicit approval.

Do not create bilingual drafts in one pass. Do not translate before the Chinese draft is settled.

## Content expression ablation

When the user asks to ablate, compress, or compare the expression of an existing draft without changing its facts, argument, or practice spine, follow `.agents/skills/content-expression-ablation/SKILL.md`. This is separate from experimental ablation in `review-rules/ablation.md`.

For a controlled content-expression experiment, read `.agents/skills/content-expression-ablation/references/experiment-workflow.md` before defining conditions, running comparisons, or making empirical claims about readability.

## Shared skills

Cross-project reusable skills live in the private `PokIsemaine/myskills` repository. Read `.agents/skills/myskills/SKILL.md` when a task needs research, multi-source retrieval, line editing, review, or figure work beyond the blog-specific workflow. Import selected skills into the local agent environment with `scripts/install-myskills-skills.sh`; do not copy private skill content into this public repository.
