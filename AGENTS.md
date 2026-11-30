# Repository Instructions

## Blog writing workflow

This repository keeps its authoring workflow in `.agents/skills/blog-writing/SKILL.md`. Read and follow that skill before creating or changing anything under `content/blog/`.

The default sequence is:

1. Read the authoring sections of `README.md` and every `review-rules/*.md` file.
2. Choose the article type and declare it in frontmatter: `argument` for a thesis-driven judgment, decision, or method; `practice` for a first-hand engineering practice whose main deliverables are a usable artifact (code/config repository, evaluation harness, or result package) and its evaluation results.
3. Pass the topic-quality gate: require an original contribution beyond summary, plus information gain. For `argument`, that means a technical decision or an evidence-backed conclusion. For `practice`, it means a real artifact plus a comparable evaluation (baseline or before/after, workload, metrics, protocol, cost) and a reusable engineering lesson; a documentation walkthrough, a step list without an artifact, or a result without a protocol does not pass.
4. For articles that report experiments or practice evaluation results, confirm the external experiment or artifact repository, immutable code/data/result references, reproduction level, and one-click or manual entry before drafting. Keep full environment, parameter, command, and raw-log details in that repository; the article summarizes only decision-relevant setup and analysis conclusions. For controlled experiments or explicit causal attribution, order evidence as core end-to-end, ablation, scalability, then sensitivity analysis; omit inapplicable categories rather than inventing them. Break aggregate end-to-end metrics into measurable stages, components, or resources where possible, and state when instrumentation prevents a reliable breakdown. A `practice` article that reports evaluation results must pin its artifact, evaluation protocol, and results; it does not need ablation or the controlled-experiment order unless it reports a controlled comparison, ablation, or causal attribution.
5. Confirm a working title, stable slug, audience, one main conclusion or core artifact/evaluation, evidence, and scope. For `argument`, the title needs a supported strong judgment or concrete benefit. For `practice`, it needs a concrete artifact, evaluation result, cost, failure boundary, or reusable benefit; `XX practice` alone is not enough. Keep the title, slug, and thesis/artifact on the same topic and scope; also fix the concrete application scenario and workload, including its scale, access pattern, data distribution, and the data or source showing that it is representative. Fill the one-page flow in `.agents/skills/blog-writing/references/article-flow-template.md` for `argument` or `.agents/skills/blog-writing/references/article-flow-template-practice.md` for `practice`, then discuss it with the user. Keep the problem framing at the task-and-constraint level and discuss existing implementations in the background. Do not expand details or draft until the user confirms the idea flow.
6. Create only `content/blog/<slug>/zh.mdx` with `lang: zh`, `type`, and `status: draft`.
7. Validate the Chinese draft and stop for review.
8. After the Chinese draft is settled, create `en.mdx` and validate again.
9. Publish only with explicit approval.

Do not create bilingual drafts in one pass. Do not translate before the Chinese draft is settled.

## Content expression ablation

When the user asks to ablate, compress, or compare the expression of an existing draft without changing its facts, argument, or practice spine, follow `.agents/skills/content-expression-ablation/SKILL.md`. This is separate from experimental ablation in `review-rules/ablation.md`.

For a controlled content-expression experiment, read `.agents/skills/content-expression-ablation/references/experiment-workflow.md` before defining conditions, running comparisons, or making empirical claims about readability.
