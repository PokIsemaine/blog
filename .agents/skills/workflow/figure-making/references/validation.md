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
  references. Check quantitative complexity metrics from `scripts/figure-metrics.ts` (Mermaid node,
  edge, density, cyclomatic complexity, nesting, fan-out, label length; SVG element/text/font counts;
  raster size/width/aspect ratio). Check GIF poster, dimensions, size budget, and reduced-motion
  fallback where applicable.
- For interactive output, check keyboard access, default static state, reset, reduced motion, and a
  no-JavaScript or static summary path.

## Connector checks

Run these against the rendered figure and the source; a source-only check cannot prove direction or
clearance.

- Every connector has one source, one target, one direction, and one meaning that agrees with the
  prose or flow. An arrow that points against the named action is a semantic error, not a style issue.
- Straight segments are co-axial. Turns use one curve, or one consistent bus with rounded corners.
  A staircase of elbows is a failure of the chosen routing grammar.
- Arrowheads are at the target, use `markerUnits="userSpaceOnUse"`, and match the clearance and
  visible-line rules in [connector-routing](connector-routing.md).
- Adjacent boxes and multiple connectors on one side use the spacing and port separation in
  [connector-routing](connector-routing.md).
- No connector crosses a box, label, or icon. Crossings and detours follow
  [connector-routing](connector-routing.md).
- A split has one trunk and one arrow per destination. A merge has one shared stem and one arrowhead.
  T-junctions carry a junction dot or an exact stem start; two arrowheads never share one point.
- Labels use the offset and side rules in [connector-routing](connector-routing.md).
- Feedback or loop-back lines are painted above the boxes they cross; ordinary connectors sit below
  the boxes and text.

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
