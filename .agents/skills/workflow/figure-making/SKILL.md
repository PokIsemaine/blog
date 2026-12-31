---
name: figure-making
description: Use when a blog article needs a figure, diagram, plot, screenshot, animation, Mermaid block, or interactive visual, including reuse, redraw, and original diagrams. Also use to decide whether a figure is needed or to audit rights and complexity.
---

# Blog figure making

Separates **intent**, **method**, and **tool action** for every blog visual. A tool never decides
what a figure means; a no-figure decision with a text/table substitute is a valid completion.

## Inputs, outputs, and boundary

- **Inputs:** reader/task, article claim/outline, sources/data, target medium/viewport, repo rules.
- **Outputs:** design card (`## Figure design` in `content/blog/<slug>/discussion.md`, never in
  protected article files) or no-figure substitute, source/license ledger, editable source or local
  asset under `public/blog-assets/<slug>/` (or inline Mermaid), caption/alt, and verification record.
- **Boundary:** owns visual design, provenance, implementation choice, and verification; does not
  own the article lifecycle, invent evidence, or grant publication rights.

## Workflow

First decide if a short text chain or table is clearer; if so, deliver that and stop.

1. **Design card & targets.** Read applicable `review-rules/05-presentation/figures/` rules
   (including `mermaid.md` for Mermaid). Fill `example/figure-design-template.md` in `discussion.md`
   before drawing; record `RR-FIG-*` targets, evidence, forbidden inventions, and desktop/390px
   checks. Details: [workflow-details.md](references/workflow-details.md).
2. **Brief & caption.** Tag every component/arrow/data series and record source, target, direction,
   meaning, and label; draft the caption. Ask one sentence only if main claim/boundary is unclear.
3. **Type & source mode.** Pick semantic type from [types.md](references/types.md) (layout hints in
   [systems-and-ai.md](references/systems-and-ai.md)). Follow this order, stepping down only when the
   previous route cannot work: (1) a good figure already in the sources: use it (`reuse`, license
   permitting); (2) otherwise redraw with it as reference (`reference-redraw`); (3) only then create
   your own (`original`: SVG/Mermaid, or an image model). Record why earlier routes were rejected,
   with provenance/license per [source-modes-and-provenance.md](references/source-modes-and-provenance.md).
4. **Method & routing.** Keep one reading direction and visual grammar; color never carries meaning
   alone. When connectors exist, follow [connector-routing.md](references/connector-routing.md).
5. **Tool route.** Follow [tools-and-assets.md](references/tools-and-assets.md) (local asset,
   Mermaid/SVG, versioned plot script, or interactive component); state any tool substitution.
6. **Verify & hand off.** Run `npm run validate` (includes `scripts/figure-metrics.ts`) and inspect
   the actual rendered output at desktop and 390px mobile (plus light/dark for Mermaid) against
   [validation.md](references/validation.md). Hand asset path, caption, alt, metrics, and gaps to
   `blog-writing`.

## [Human-in-the-Loop] points

- **Structural ambiguity:** assistant prepares assumptions from outline/sources; author answers only
  the unresolved claim or boundary choice.
- **Rights decision:** assistant checks license/terms; rights holder/author supplies missing
  permission or chooses redraw/omit.
- **Figure acceptance:** reuses the article's Chinese-draft and publication gates; assistant delivers
  rendered output, ledger, metrics, and gaps first.

## Completion criteria

Design card linked in `discussion.md`, type and source mode explicit, provenance/rights recorded,
local reproducible source delivered, actual rendered image inspected at desktop and 390px (or no-figure
substitute delivered), and all unverified items stated. Source files or passing linters alone never
count as visual acceptance.
