# Figure-making workflow details

Companion reference for [SKILL.md](../SKILL.md). Read the sections relevant to the current figure.

## The three layers

1. **Intent.** State the reader question, one main claim, audience/medium, evidence boundary, and
   what the caption must teach. A figure makes one argument easier to see; it is not a transcript of
   the article.
2. **Method.** Select the semantic figure type, source mode, layout, visual encodings, density,
   static/animated/interactive presentation, and caption convention. Separate facts from style.
3. **Action and tool.** Acquire or create assets, write editable source, render at target size,
   inspect the actual image, and run deterministic checks (`scripts/figure-metrics.ts` and
   `npm run validate`).

## Design card and brief

Before drawing, read applicable rules in `review-rules/05-presentation/figures/` (including
`mermaid.md` for Mermaid blocks). Fill `example/figure-design-template.md` as a `## Figure design`
section in `content/blog/<slug>/discussion.md` (never in protected article files). Record:

- reader question and main claim;
- figure type and relevant `RR-FIG-*` checks;
- source/data evidence and forbidden inventions;
- target width/viewport (desktop and 390px mobile), language, and medium;
- how facts, licenses, rendering, mobile readability, and accessibility will be verified.

For every component, sample, panel, arrow, data series, and external object, tag it as new,
existing, external, baseline, or user-supplied. For every arrow or flow line, record source, target,
port, direction, meaning, and label. For splits, merges, and feedback paths, name trunk, branches,
and junction points before placing geometry. For systems/AI diagrams, also state system boundary,
required components/flows, novelty highlight, and forbidden unsupported content.

Draft the caption before drawing: source, conditions, simplifications, and supported conclusion.
Default confirmation is one sentence: what should the reader remember or believe?

## Source-mode order

Stop as soon as evidence and rights are sufficient:

| Source mode        | Use when                                                                                    | Required treatment                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `reuse`            | The original image itself is evidence and license allows local redistribution               | Preserve meaning; record URL, author, version, license, access date, third-party elements, and every crop/translation/annotation. |
| `reference-redraw` | Source structure/facts are useful but direct reuse is unsuitable, unavailable, or too dense | Reconstruct only verifiable semantics; label adapted/redrawn; record what was preserved, merged, omitted, or newly drawn.         |
| `original`         | The article's own system, method, argument, or data needs a new visual synthesis            | Start from claim and evidence; do not invent components, numbers, samples, or unsupported structure.                              |

Citation does not grant image rights; open access does not guarantee modification rights. Never
trace pixels or estimate values from a reference image — replot from original data/tables.

## Layout and method guidelines

- Use one routing grammar across the figure; read [connector-routing.md](connector-routing.md)
  whenever connectors appear.
- Keep repeated units in one visual grammar, main path dominant, secondary/control/feedback distinct,
  and visible nesting shallow (<= 2 for Mermaid subgraphs; avoid hairballs).
- Use color as a supporting code paired with labels, line styles, markers, or direct annotation.
- Plan for both desktop width and 390px mobile width; split figures rather than shrinking labels.
- For data figures, keep units, axis range/scale, failures, uncertainty, smoothing, aggregation, and
  error-bar definitions explicit.
- For animation/interaction, prove static content is insufficient first; preserve a static default,
  keyboard access, reduced-motion fallback, and controls.
