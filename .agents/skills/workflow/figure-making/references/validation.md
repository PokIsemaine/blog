# Figure validation

Return to the targets recorded before drawing. Separate static checks, rendering checks, and factual
review; none substitutes for another.

## Semantic and evidence checks

- Components, boundaries, labels, arrows, order, branches, and states match the article or source.
- Every conclusion-changing number has a source data row, table, or reproducible generation step.
- Simplification, grouping, omitted stages, and synthetic examples are stated in the caption or brief.
- Architecture boxes describe logical components and do not silently become deployment-instance counts.
- A diagram does not claim performance or causality merely because an arrow is drawn.

## Plot checks

- Axis quantity, unit, range, linear/log scale, normalization, and baseline are explicit.
- Failures, timeouts, missing values, outliers, smoothing, aggregation, and filtering are not hidden
  when they affect the conclusion.
- Error bars or intervals state whether they are standard deviation, standard error, confidence,
  prediction, or a quantile range; the independent counting unit is clear.
- Direct comparisons use compatible scales, conditions, workload, version, and metric direction.

## Visual checks

- View the actual rendered asset at article width and a narrow mobile viewport (normally 390px, or the
  current target from the article).
- Check reading start/path, whitespace, overlap, clipping, crossing lines, arrowheads, label size,
  contrast, grayscale, and color-independent meaning.
- Check SVG viewBox, local image dimensions, embedded or locally available fonts, and absence of remote
  references. Check GIF poster, dimensions, size budget, and reduced-motion fallback where applicable.
- For interactive output, check keyboard access, default static state, reset, reduced motion, and a
  no-JavaScript or static summary path.

For a systems or AI paper-style diagram, record claim fidelity, component correctness, system boundary
and flow clarity, reader path and hierarchy, typography/readability, and artifact readiness as design
targets. Treat a semantic violation as blocking only when the applicable `review-rules/` item marks it
as a strict prohibition; report typography, hierarchy, style, and visual inspection findings as
recommendations or verification gaps when their rules are advisory. Do not trade a semantic failure
for visual polish.

## Delivery checks

- Asset is non-empty and stored under the repository's local blog asset path.
- MDX uses a root-relative path and `ArticleImage`/`AnimatedImage` rules where applicable.
- Alt text says what the reader should inspect; caption states source, conditions, simplifications,
  and the supported conclusion.
- Source ledger, editable source, data/script version, generation command, and unresolved gaps are
  delivered with the figure task.
