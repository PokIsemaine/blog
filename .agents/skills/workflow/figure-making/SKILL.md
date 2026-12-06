---
name: figure-making
description: Use when a blog article needs a figure, diagram, plot, screenshot, illustration, animation, or interactive visual, including reference-image reuse, reference-guided redraw, and original system or AI figures. Also use when deciding whether a figure is needed, finding or reusing an existing image, or checking image rights.
---

# Blog figure making

Use one workflow for every blog visual. The workflow separates **intent**, **method**, and
**drawing action/tool**. A tool never decides what the figure means. The figure type describes the
reader's task; the source mode describes where the visual evidence comes from.

This skill owns figure design, source and license records, implementation choices, visual
verification, and the decision not to draw when text is clearer. It does not own the article
lifecycle, create new experimental conclusions, grant publication permission, or silently copy
material with unclear rights.

## Inputs and outputs

Inputs are the reader/task, the article flow or claim, source material or data, target location and
medium, current repository rules, and any existing figure. The output is a filled figure design card
(standalone or linked flow section) or a no-figure decision with a concrete text/table substitute, a
source/provenance ledger when material is used, an editable source or local asset, the rendered
figure, caption/alt text, and a verification record. If evidence, rights, or rendering access is
missing, return the exact gap and an executable fallback rather than claiming the figure is complete.

## The three layers

1. **Intent.** State the reader question, one main claim, audience/medium, evidence boundary, and
   what the caption must teach. A figure should make one argument easier to see; it is not a visual
   transcript of the whole article.
2. **Method.** Select the semantic figure type, source mode, layout, visual encodings, density,
   static/animated/interactive presentation, and caption convention. Keep factual structure and
   visual style separate.
3. **Action and tool.** Acquire or create assets, write the editable source, render at the target
   size, inspect the actual image, and run deterministic checks. Choose tools for auditability,
   editability, stable fonts, and export quality; do not choose a tool because its defaults look
   attractive.

## Workflow

**First decide whether a figure is needed.** If a short text chain or table states the relation more clearly, deliver that and stop. No figure is a valid completion; do not draw just because the article has a section.

### 1. Deliver the design card and acceptance targets

Before drawing, read the applicable common and type rules in
`review-rules/05-presentation/figures/`. Fill `example/figure-design-template.md` in the task's
working record: use a stable standalone path such as `content/blog/<slug>/figure-design.md`, or a
`## Figure design` section in the existing `flow.md`. Use one section per figure when the card holds
multiple figures. Return the path or link before drawing; a chat-only brief or an unlinked template
is not a delivered card. At minimum record:

- reader question and main claim;
- figure type and the relevant `RR-FIG-*` checks;
- source/data evidence and the forbidden inventions;
- target width or viewport, language, and medium;
- how facts, licenses, rendering, mobile readability, and accessibility will be checked.

Do not treat a plan, a source file, or a tool's self-report as visual verification. The rendered
asset must be viewed at its actual target size.

### 2. Write the brief and caption target

Write a short brief before drawing. List every component, sample, panel, arrow, data series, and
external object that will appear; tag each as new, existing, external, baseline, or user-supplied.
Describe the main reading path and secondary flows. Draft a caption that says what the reader learns,
including source, conditions, simplifications, and the conclusion that the figure supports.

For every arrow or flow line, record its source, target, port, direction, meaning, and label in the
same brief. A connector that cannot be described this way is still a design gap, not a drawing
detail. For splits, merges, and feedback paths, name the trunk, branches, and junction points before
choosing the path geometry.

For a systems or AI diagram, the brief must also state the system boundary, required components,
required flows, novelty highlight, and forbidden unsupported content. If the main claim or boundary
cannot be inferred and changing it would change the drawing, ask one concise question. Otherwise use
explicit assumptions and continue.

The default confirmation is one sentence: what should the reader remember or believe? Fill audience,
medium, evidence, and boundary from the flow; do not turn this into a multi-field questionnaire. Ask a
second question only when a missing relation, comparison, or number must be visible and cannot be
inferred.

If later feedback changes the claim, system boundary, or reading path, return to this brief and
re-decide whether a figure is still needed; do not continue polishing layout.

### 3. Choose a semantic type

Choose by reader task, not by software or file format. Use the type table in `references/types.md`.
The main families are evidence/media, architecture, method/mechanism, comparison/evolution,
concept/scope, experiment plot, and interactive/animation. A mixed figure is checked per subfigure;
interactive presentation is an additional rule layer, not a replacement for content type.

For AI Figure 1 and systems-paper figures, use the vocabulary in `references/systems-and-ai.md` as
layout hints, not as mandatory templates. Content and evidence determine the final arrangement.

### 4. Choose the source mode in order

Use this decision order, while stopping as soon as the evidence and rights are sufficient:

| Source mode        | Use when                                                                                           | Required treatment                                                                                                                                   |
| ------------------ | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `reuse`            | The original image itself is evidence and its license or permission allows local redistribution    | Preserve the material meaning; record URL, author, version, license, access date, third-party elements, and every crop/translation/annotation.       |
| `reference-redraw` | The source structure or facts are useful but direct reuse is unsuitable, unavailable, or too dense | Reconstruct only verifiable semantics; label the result adapted/redrawn from the source; record what was preserved, merged, omitted, or newly drawn. |
| `original`         | The article's own system, method, argument, or data needs a new visual synthesis                   | Start from the claim and evidence; do not invent components, numbers, samples, or distinctive unsupported structure.                                 |

This order is a default escalation policy, not a license exception. Citation does not grant image
rights. Open access does not automatically permit modification or redistribution. If rights are
unclear, do not copy the asset; use a reference-redraw or an original figure based on cited facts,
or omit it. For quantitative results, never trace pixels or estimate values from a reference image:
replot from the original data or table.

Record the relationship in both the ledger and caption: `reproduced`, `adapted`, `redrawn`, or
`original`. Do not call a redraw an original source image.

### 5. Design the method

Select a reading direction and layout that make the claim easy to follow. Use position, grouping,
size, arrows, line style, and labels for stable meanings. Use color as a supporting code and provide
labels, line styles, markers, or direct annotation so color is not the only carrier of meaning.

When the figure contains any connector, read `references/connector-routing.md` before placing it.
That reference is the single source for path grammar, clearance, spacing, label offset, and paint
order. Apply one routing grammar to the whole figure instead of mixing curves and elbows.

Keep repeated units in one visual grammar. Keep the main path visually dominant, secondary/control/
feedback paths distinct, and visible nesting shallow. For a paper-sized diagram, plan at print size;
for the blog, also plan the rendered mobile width. If the label budget does not fit, merge or remove
non-core content or split the figure; do not solve density by shrinking text below readability.

For data figures, choose the chart by the comparison, trend, distribution, or relationship the reader
must judge. Keep units, axis range and scale explicit; preserve failures and uncertainty that affect
the conclusion; explain smoothing, aggregation, missing data, and error-bar meaning.

For animation or interaction, first prove that static content is insufficient. A default static state
must expose the main conclusion; keyboard access, reduced-motion behavior, controls, and a static
fallback are required where applicable.

### 6. Choose and execute the tool route

Use the self-contained route in `references/tools-and-assets.md`. Typical routes are:

- local reference asset: download/copy, verify non-empty, preserve metadata, then crop or annotate;
- editable structure diagram: SVG, Mermaid, Graphviz, TikZ, or a vector editor, with local fonts and
  no remote references;
- systems or AI paper diagram: claim-first brief → component/flow spec → layout plan → editable SVG
  or raster source → render/lint → visual review;
- data plot: versioned data and script → deterministic render → source/data check → visual review;
- interactive visual: design card → deterministic data/model → component → keyboard/mobile/reduced-
  motion review.

If a preferred program or package is unavailable, use an equivalent local, versionable route and
state the substitution. Do not silently replace a requested editable/vector output with a screenshot.

### 7. Verify and hand off

Use `references/validation.md` and the same targets recorded before drawing. Verify separately:

1. semantic fidelity against the article, method text, source figure, or data;
2. provenance, license, attribution, and modification record;
3. actual rendered size, typography, clipping, overlap, arrows, hierarchy, grayscale and color-
   independent meaning;
4. target blog route, local asset path, alt text, caption, and mobile viewport;
5. source/data/tool versions and deterministic reproduction instructions.

For connectors, additionally verify that every arrow starts and ends with the intended clearance,
the arrowhead points at its target, no line crosses a box or label, splits and merges have one trunk
and one shared stem, and labels stay on the correct side of the path. Run the connector self-check
in `references/connector-routing.md` against the rendered figure, not only the source.

Hand the result to `blog-writing` with the design-card path, figure type, source mode, caption, alt
text, asset path, verification status, and unresolved limitations. This handoff does not authorize
article publication.

## Human-in-the-loop points

- **[Human-in-the-Loop] Structural ambiguity:** the assistant first reads the article, sources, and
  existing flow; the author answers only the one-sentence message or the unresolved boundary, main
  path, or claim choice that would change the figure. Do not expand this into a questionnaire. Then
  the workflow resumes at the brief.
- **[Human-in-the-Loop] Rights decision:** the assistant first checks the source page, license text,
  author, publisher terms, and third-party elements; the rights holder or author supplies only a
  missing permission or decides to omit a disputed asset. Then resume at source-mode selection.
- **[Human-in-the-Loop] Figure acceptance:** the assistant first provides the rendered asset, caption,
  ledger, checks, and known gaps; the author accepts the visual or identifies concrete changes. This
  reuses the article's existing Chinese-draft and publication gates.

## Completion criteria

The figure task is complete only when the filled design card is delivered and linked, the chosen type
and source mode are explicit, the brief and caption agree with the drawing, evidence and rights are
recorded, the source is locally reproducible, the actual rendered image has been inspected at target
and mobile sizes, every connector has a source, target, direction, and clearance that survive the
rendered check, and every unresolved check is stated. A generated image, a passing linter, or a
source file alone is not acceptance. The task is also complete when the design card shows that a
short text chain or table is clearer and that substitute is delivered; record why no figure was made.
