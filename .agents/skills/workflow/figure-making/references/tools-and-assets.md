# Tools and assets

Choose an executable, editable, auditable route after the figure method is fixed. Keep the source,
data, generation command, and tool/version record with the figure when practical.

| Need                           | Preferred route                                                                 | Fallback                                                               |
| ------------------------------ | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Reuse a licensed image         | local copy + lossless crop/annotation + ledger                                  | omit or link to the source if rights or quality are insufficient       |
| Architecture or method diagram | SVG, Mermaid, Graphviz, TikZ, or a vector editor                                | hand-authored HTML/SVG with local fonts                                |
| Paper-style editable diagram   | brief → component/flow spec → layout plan → SVG/PDF → render/lint/visual review | simple SVG with the same checks and explicit assumptions               |
| Data plot                      | versioned CSV/Parquet/JSON + Python/R/Vega-Lite script                          | table or static SVG if the data are small and fully recorded           |
| Interactive figure             | React/SVG/Canvas/D3/Vega-Lite with deterministic data/model                     | static figure, short animation, or video with a readable first frame   |
| Raster illustration            | local source image or a documented generator, then inspect and caption          | simple vector schematic; do not use generated text/numbers as evidence |

Image-model generation: last resort, after reuse and redraw cannot work and SVG/Mermaid cannot
express the figure. Record model, prompt, date and terms in the
source ledger (`source_mode: original`), label the caption as AI-generated, and check every label and
relation against sources. Never use one as data or evidence; redraw as SVG/Mermaid if text is wrong.

Use the semantic systems and AI vocabulary in `systems-and-ai.md`; do not add an icon unless the
article or source gives it a meaning.

Open icon sets can be useful, but verify the exact asset and version license before copying. Material
Design Icons (Apache-2.0), Lucide (ISC), Tabler Icons (MIT), and Simple Icons (CC0 for the icon
artwork) are examples. A brand icon remains subject to trademark context. Do not add icons merely to
fill space; structure, labels, boundaries, and arrows carry the argument.
