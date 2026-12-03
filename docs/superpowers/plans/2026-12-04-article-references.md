# Article references implementation plan

**Goal:** Implement issue #126 as option B, confirmed by the author: list an article's cited sources on the right and link to them from the body. Extend citation review alongside the feature.

**Design:** Declare optional `references` in article frontmatter; each source has a stable ID, title and HTTP(S) URL, with optional author, year and version. `<Cite id="source-id" />` resolves the declaration to a numbered fragment link. Preserve the left TOC; put the bibliography on the right on wide screens and below the body on smaller screens. Articles without references retain their layout. Source declarations are explicit; ordinary external links are not automatically classified as citations.

**Alternatives:** Extracting every external link would include incidental links and lose source identity. Markdown footnotes would reuse familiar syntax but mix explanatory notes with bibliographic sources. Explicit declarations keep source metadata and citation numbering consistent.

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

## Verification record

- The 68-test suite, lint, typecheck, content validation, production build, export checks and formatting pass. The existing production article exports without changes; the temporary draft fixture is absent from the final tree.
- A compiled MDX unit test exercises the bound `Cite` component. Browser checks used a temporary draft with 20 long references: at 1440px the columns are 160/740/240px, the source panel scrolls, and keyboard Enter moves focus to the selected source; at 390px the bibliography follows the body and precedes the footer, with page width exactly 390px. Source IDs occur once and the selected source is highlighted.
- Independent code review identified expression-based citation bypasses. Regression tests now cover inline/flow expressions, dynamic IDs, JSX attributes and exports; the validator rejects those forms without executing article code. The complete revised diff received a follow-up review with no remaining concrete blockers.
- Browser checks used the light theme. Dark colors reuse the existing theme variables but were not separately inspected. External source contents were not fetched: this change adds the review contract, not a claim that any article's sources have been independently verified.
