# Repository Instructions

## Blog writing workflow

This repository keeps its authoring workflow in `.agents/skills/blog-writing/SKILL.md`. Read and follow that skill before creating or changing anything under `content/blog/`.

The default sequence is:

1. Read the authoring sections of `README.md` and every `review-rules/*.md` file.
2. Pass the topic-quality gate: require an original contribution beyond summary, plus information gain that supports a technical decision or an evidence-backed conclusion.
3. For experiment-backed articles, confirm the external experiment repository, immutable code/data/result references, reproduction level, and one-click or manual entry before drafting. Keep full environment, parameter, command, and raw-log details in that repository; the article summarizes only decision-relevant setup and analysis conclusions. Order experiments as core end-to-end, ablation, scalability, then sensitivity analysis; omit inapplicable categories rather than inventing them. Break aggregate end-to-end metrics into measurable stages, components, or resources where possible, and state when instrumentation prevents a reliable breakdown.
4. Confirm a working title with a supported strong judgment or concrete benefit, a stable slug, audience, one main conclusion, evidence, and scope, keeping the title, slug, and thesis on the same topic and scope; also fix the concrete application scenario and workload, including its scale, access pattern, data distribution, and the data or source showing that it is representative. Fill the one-page six-part flow in `.agents/skills/blog-writing/references/article-flow-template.md`, then discuss it with the user. Keep the problem framing at the task-and-constraint level and discuss existing implementations in the background. Do not expand details or draft until the user confirms the idea flow.
5. Create only `content/blog/<slug>/zh.mdx` with `lang: zh` and `status: draft`.
6. Validate the Chinese draft and stop for review.
7. After the Chinese draft is settled, create `en.mdx` and validate again.
8. Publish only with explicit approval.

Do not create bilingual drafts in one pass. Do not translate before the Chinese draft is settled.

## Content expression ablation

When the user asks to ablate, compress, or compare the expression of an existing draft without changing its facts or argument, follow `.agents/skills/content-expression-ablation/SKILL.md`. This is separate from experimental ablation in `review-rules/ablation.md`.

For a controlled content-expression experiment, read `.agents/skills/content-expression-ablation/references/experiment-workflow.md` before defining conditions, running comparisons, or making empirical claims about readability.
