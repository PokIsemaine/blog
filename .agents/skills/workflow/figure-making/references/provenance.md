# Source modes and provenance

Record one row for every external asset, reference figure, data source, icon set, font, or generated
input. A paper citation alone is not an image license.

## Source ledger

```yaml
source_mode: reuse | reference-redraw | original
relationship: reproduced | adapted | redrawn | original
source_url:
title_or_figure:
author_or_owner:
publisher_or_repository:
version_or_revision:
accessed_at:
license:
license_url:
third_party_elements:
permitted_changes:
changes_made:
attribution_text:
local_asset:
source_hash:
notes:
```

For `reference-redraw`, also record the facts, components, flows, numbers, and caption statements
that justify each retained element. Record any merged, omitted, translated, or newly authored part.
For `original`, record the article paragraph, data file, experiment commit, or other evidence that
supports each conclusion-changing element.

## Rights decisions

- Verify the actual license and its version at the source, including attribution, share-alike,
  modification, and redistribution conditions.
- Check third-party material inside an otherwise open figure, plus trademark, privacy, and identifiable
  person restrictions where applicable.
- If the terms are missing or conflict, do not copy or describe the asset as cleared. Redraw from
  verifiable facts, link to the source in prose, or omit it.
- Keep local copies under `public/blog-assets/<stable-slug>/` with stable names. Article references
  must be root-relative and must not hotlink remote images.

## Caption language

Use precise relationships:

- `Reproduced from ...` only when the original asset is reused under permission/license.
- `Adapted/redrawn from ...` when the structure or evidence is based on a source but the visual is
  newly authored.
- `Original schematic based on ...` when the figure synthesizes cited facts without copying the source
  image.

Do not imply that an original schematic is an empirical observation or that a reference image is the
article's own result.

## Source-mode order

Stop as soon as evidence and rights are sufficient:

| Source mode        | Use when                                                                                    | Required treatment                                                                                                                |
| ------------------ | ------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `reuse`            | The original image itself is evidence and license allows local redistribution               | Preserve meaning; record URL, author, version, license, access date, third-party elements, and every crop/translation/annotation. |
| `reference-redraw` | Source structure/facts are useful but direct reuse is unsuitable, unavailable, or too dense | Reconstruct only verifiable semantics; label adapted/redrawn; record what was preserved, merged, omitted, or newly drawn.         |
| `original`         | The article's own system, method, argument, or data needs a new visual synthesis            | Start from claim and evidence; do not invent components, numbers, samples, or unsupported structure.                              |

Citation does not grant image rights; open access does not guarantee modification rights. Never
trace pixels or estimate values from a reference image — replot from original data/tables.
