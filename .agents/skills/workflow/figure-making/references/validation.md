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
  visible-line rules in [connector routing](#connector-routing).
- Adjacent boxes and multiple connectors on one side use the spacing and port separation in
  [connector routing](#connector-routing).
- No connector crosses a box, label, or icon. Crossings and detours follow
  [connector routing](#connector-routing).
- A split has one trunk and one arrow per destination. A merge has one shared stem and one arrowhead.
  T-junctions carry a junction dot or an exact stem start; two arrowheads never share one point.
- Labels use the offset and side rules in [connector routing](#connector-routing).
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

## Connector routing

Use this reference when a figure contains arrows, flow lines, or a relationship graph. It fixes
geometry and readability; the meaning of each connector still comes from [the vocabulary](selection.md#systems-and-ai-vocabulary) and the
article's claim.

### A connector is a claim

- Give every connector one source, one target, one direction, and one meaning. If a line can be read
  as two different relations, split it or label it.
- Put the arrowhead at the target. A line without an arrowhead is containment or association only
  when the label, legend, or surrounding text says so.
- Solid lines carry the main flow. Reserve dashed or dotted lines for one declared meaning such as
  control, feedback, optional, or failure; do not use dash style as decoration.
- Keep the connector color tied to the same semantic state as its source or target. A color change
  must mark a change in state or relation, not emphasis.

### Choose the path

| Situation                            | Use                                                | Avoid                                   |
| ------------------------------------ | -------------------------------------------------- | --------------------------------------- |
| Ends share an x or y axis            | One straight `L`                                   | A diagonal `L`                          |
| The path turns and the gap allows it | One `C` or `Q` curve                               | A staircase of right-angle segments     |
| Tight fan-out or merge               | One bus with rounded corners and a junction marker | A different elbow for every branch      |
| An obstacle is in the way            | Route at least 20px outside it; cross at a gap     | A line through a box, label, or icon    |
| A feedback path spans layers         | Paint it after the boxes                           | Hide it under the boxes it returns from |

- Use a straight segment only when both ends are co-axial within 0.5px. A diagonal straight run is
  neither a flow nor a boundary; make it a curve or move an endpoint.
- A turn is one smooth curve. If the route needs two turns, use a bus rather than a chain of elbows.
- Do not mix curve routing and bus routing in one figure. Pick the grammar that fits the available
  gap and repeat it.
- Keep the main path on the shortest direct route. Secondary, control, and failure paths take the
  outer channel.
- Cross other connectors at roughly 90 degrees and never through text. If two lines would overlap,
  offset them by at least 4px so both remain traceable.

### Arrowheads and clearance

For hand-authored SVG, use one marker definition per semantic color, with
`markerUnits="userSpaceOnUse"`. Without it the arrowhead scales with `stroke-width`; a 2px line then
gets a head twice the intended size and eats the clearance at both ends. When a layout tool owns the
markers, set the equivalent marker size and spacing options, then check the rendered result against
the same clearance targets.

```xml
<marker id="arrow" markerWidth="8" markerHeight="8" refX="2" refY="4"
        orient="auto" markerUnits="userSpaceOnUse">
  <path d="M0,0 L8,4 L0,8 L2,4 z" fill="#64748b"/>
</marker>
```

| Line `stroke-width` | Marker  | `refX` | Tip past the path end | Target edge offset |
| ------------------- | ------- | ------ | --------------------- | ------------------ |
| `<= 1.5`            | `8x8`   | `2`    | 6px                   | 11px               |
| `1.5 - 2.5`         | `12x12` | `3`    | 9px                   | 14px               |
| `> 2.5`             | `16x16` | `4`    | 12px                  | 17px               |

- Start 5px clear of the source edge. End the path `target edge - offset` so the painted tip stops
  5px short of the target edge.
- Leave at least 6px of visible line between the source clearance and the marker tail. If the gap
  cannot hold it, increase the block spacing or remove the connector.
- Space adjacent boxes by 25–30px. This is the smallest gap that holds 5px source clearance, an 11px
  target clearance, and a visible segment.
- When two connectors share one side of a box, distribute their endpoints at least 12px apart.
  Do not stack them on the same port unless they are the same relation.

### Fan-out and fan-in

A split and a merge are one trunk with branches, not several independent arrows that happen to meet.

- Give the split one trunk from the source, one bus, and one arrow into each destination. The
  branches may share the first few pixels of the trunk; they must not overlap after the bus.
- For a symmetric split, mirror the control points and keep the same bend radius. For an asymmetric
  split, keep the branch order equal to the reading order.
- A merge has no arrowheads on the incoming legs. The legs meet at a bus, then one shared stem
  carries a single arrowhead into the target.
- Mark a T-junction with a small filled dot in the connector color (`r` around 3px) or start the
  stem exactly at the bus. An unmarked T can read as a crossing rather than a join.
- Never place two arrowheads at the same point. Merge first, then draw one head.

```xml
<!-- Split: source bottom 200, targets top 228, 28px gap. Corners are rounded. -->
<path d="M200,205 L200,207 Q200,211 196,211 L124,211 Q120,211 120,215 L120,217" marker-end="url(#arrow)"/>
<path d="M200,211 L276,211 Q280,211 280,215 L280,217" marker-end="url(#arrow)"/>
<circle cx="200" cy="211" r="3" fill="#64748b"/>

<!-- Merge: sources bottom 300, target top 328. One stem, one arrowhead. -->
<path d="M120,305 L120,307 Q120,311 124,311 L200,311"/>
<path d="M280,305 L280,307 Q280,311 276,311 L200,311"/>
<line x1="200" y1="311" x2="200" y2="317" marker-end="url(#arrow)"/>
<circle cx="200" cy="311" r="3" fill="#64748b"/>
```

### Labels

- Keep 10px between a label and a straight connector, and 15px from a curve.
- Put a label above a downward bend and below an upward bend, on the convex or concave side that
  does not touch the path.
- Center the label on the gap (`text-anchor="middle"`), not on the box edge. A label at the midpoint
  reads as belonging to the whole relation.
- Label the branch condition, state, or relation. Do not repeat the box names on every arrow.
- If the label does not fit between the source and target, move it to the side with a leader line or
  split the figure. Do not shrink the text below the figure's body size.

### Paint order

SVG has no z-index; later elements sit on top. Use this order:

1. Background and grouping containers.
2. Ordinary connectors and their arrowheads.
3. Boxes, shapes, and text.
4. Cross-layer loop-backs and feedback paths that must remain visible over boxes.

Connectors that should disappear under a box belong in layer 2. A loop-back that must remain visible
belongs in layer 4; do not solve a hidden line by moving every box.

### Self-check before handoff

- Every connector has a source, target, direction, and meaning.
- Straight lines are co-axial; turns are curves or one consistent bus.
- Arrowheads stop 5px short of the target and are not scaled by `stroke-width`.
- The visible line is at least 6px; adjacent boxes are 25–30px apart.
- No connector crosses a box, label, or icon; crossings are near 90 degrees.
- A split has one trunk and one arrow per destination; a merge has one stem and one arrowhead.
- Labels are clear of the path and centered on the gap.
- Feedback lines are painted above the boxes they return across.
- The actual rendered figure was inspected at article width and at a narrow mobile viewport.
