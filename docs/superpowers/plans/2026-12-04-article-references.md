# Article references implementation plan

> **Superseded notice:** Frontmatter `references` metadata described in this historical plan was replaced by shared `content/blog/<slug>/references.bib` + `<Cite id="..." />` in PR #168 (#167). See `README.md` (`Article references`) for the current contract.

**Goal:** Implement issue #126 as option B, confirmed by the author: list an article's cited sources on the right and link to them from the body. Extend citation review alongside the feature.

**Design:** Declare optional `references` in article frontmatter; each source has a stable ID, title and HTTP(S) URL, with optional author, year and version. `<Cite id="source-id" />` resolves the declaration to a numbered fragment link. Preserve the left TOC; put the bibliography on the right on wide screens and below the body on smaller screens. Articles without references retain their layout. Source declarations are explicit; ordinary external links are not automatically classified as citations.

**Alternatives:** Extracting every external link would include incidental links and lose source identity. Markdown footnotes would reuse familiar syntax but mix explanatory notes with bibliographic sources. Explicit declarations keep source metadata and citation numbering consistent.

## Revision: references beside the cited passage

The author requested sources near the body passage that cites them, citing Hugging Face blogs as a design reference, and instructed us to continue. Replace the sticky scrolling bibliography with margin notes on wide screens. Reuse the existing metadata and markers; no new author input or article changes are required.

- On wide screens with JavaScript, align each source card to its first body citation. Resolve collisions by moving subsequent cards down with a 16px gap. Display sources without a marker after the last body passage.
- When a later occurrence of a repeated source is activated, place that source beside the activated marker, prioritize it during collision resolution, highlight it and move keyboard focus without scrolling the reader away from the passage.
- Recalculate after width, font or article/image size changes. At narrow widths, in print, or without JavaScript, retain the ordinary accessible bibliography and native fragment navigation. Keep one bibliography and one target per source.
- Verify spacing with a pure layout test, then use a real compiled MDX fixture to test early/late/repeated citations, dense clusters, image resizing, responsive switching, direct fragment navigation and keyboard activation. Update the matching citation presentation recommendation and README.

## Work and verification

- [x] Add schema and content-validator tests for unique source IDs, required metadata, safe URLs, unresolved citations, repeated citations and code/comment examples.
- [x] Extend `src/lib/schema.ts`; add the bounded MDX check in `scripts/citation-policy.ts` and call it from `scripts/validate-content.ts`. Use the MDX parser so examples and comments are not treated as live citations.
- [x] Add server-rendered citation and bibliography components; bind each article's sources in its MDX component map and pass the bibliography into the reading layout. Test numbering, fragment targets, metadata display and empty lists.
- [x] Add responsive styles: desktop columns, source-list scrolling and target highlighting, mobile document flow, long-URL wrapping and existing light/dark theme variables.
- [x] Extend `RR-OTH-CITATION`, preserving `.001`–`.006`; document the authoring contract and the review boundary between mechanical correspondence and source verification. Verify that the rule catalog discovers new checks with their intended strengths.
- [x] Run focused tests, formatting, content validation, lint, full tests, typecheck, production build and export verification. Use a temporary article fixture to exercise the complete compiled MDX route; do not publish or retain a fixture article.
- [x] Inspect wide and narrow layouts and fragment navigation in the Orca browser. Remove temporary content, inspect the final diff and report actual verification limits.

## Acceptance targets

- Body markers resolve to exactly one declared source, reuse its number and work without JavaScript. Invalid declarations and unknown/dynamic citation IDs fail validation.
- A long bibliography stays reachable and does not overflow a narrow page. No duplicate bibliography IDs are introduced for responsive layouts.
- Review distinguishes source existence/identity, faithful attribution, version correspondence and the strength of the supported claim. Unvisited or inaccessible sources are recorded as unverified; neither a URL nor HTTP success proves a claim.
- Existing ordinary links and articles without structured references remain valid. No article flow, thesis, translation or publication status changes are included.

## Initial verification record

- The 68-test suite, lint, typecheck, content validation, production build, export checks and formatting pass. The existing production article exports without changes; the temporary draft fixture is absent from the final tree.
- A compiled MDX unit test exercises the bound `Cite` component. Browser checks used a temporary draft with 20 long references: at 1440px the columns are 160/740/240px, the source panel scrolls, and keyboard Enter moves focus to the selected source; at 390px the bibliography follows the body and precedes the footer, with page width exactly 390px. Source IDs occur once and the selected source is highlighted.
- Independent code review identified expression-based citation bypasses. Regression tests now cover inline/flow expressions, dynamic IDs, JSX attributes and exports; the validator rejects those forms without executing article code. The complete revised diff received a follow-up review with no remaining concrete blockers.
- Browser checks used the light theme. Dark colors reuse the existing theme variables but were not separately inspected. External source contents were not fetched: this change adds the review contract, not a claim that any article's sources have been independently verified.

## Margin-note revision verification

- All 74 tests, lint, typecheck, production build, static export, formatting and `git diff --check` pass. No article source or generated route declaration remains changed.
- At 1440px, the first source is within 0.02px of its marker; a three-source cluster has at least 16px between cards. Activating the later occurrence of source 1 gives a 0px card-to-marker delta and leaves `scrollY` unchanged. Adding an image above the body triggers remeasurement and preserves a 0px delta.
- At 390px after resizing the same page, enhanced positioning and inline list height are cleared, the bibliography follows the body, native keyboard activation focuses its source, and document width stays 390px. One source node/target is used throughout.
- Back and Forward across the later source-1 occurrence and source 5 preserve occurrence indices and 0px alignment. Direct fragment navigation to a source in a dense cluster keeps that source aligned and visible. The History API wrapper remains synchronized with Next.js; its own fields are copied by the framework rather than bypassing its wrapper.
- Light and dark screenshots were inspected. Active-state styling suppresses a stale CSS `:target` after History API updates, so only the selected source is highlighted. Print and JavaScript-disabled layouts are supported by the shared SSR bibliography and screen-scoped positioning; a separate print/no-JavaScript browser run was not performed.
- Independent review accepted the revised diff after the history correction; six new tests cover placement, collisions and history restoration. A temporary MDX fixture was used for browser checks and removed afterwards.
- Hugging Face's RLHF and SmolLM3 article sources were retrieved from its official GitHub repository. Direct Hugging Face rendering was unavailable in the current browser/network, so this revision does not claim pixel-level correspondence with their live site.
