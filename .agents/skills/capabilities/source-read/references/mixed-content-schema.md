# Mixed-content schema

Represent a source as content units and relationship edges instead of flattening it into one text string.

```yaml
unit_type: text | heading | image | video | caption_cue | comment | code_hunk | attachment | external_link
unit_id: stable-within-receipt-id
parent_id: containing-unit-or-source
relation: contains | quotes | replies_to | cites | references | media_for
text: optional text or transcript
url: optional original asset URL
locator: paragraph/block, path/line/commit, or start/end seconds
state: metadata_only | downloaded | ocr | transcript | vision_interpreted | unavailable
track:
  { language: unknown, kind: manual | automatic | unknown, format: unknown }
coverage:
  requested_limit: unknown
  received_count: unknown
  reported_total: unknown
  pages_read: 0
  next_cursor: null
  has_more: unknown
  reply_depth: 0
  text_truncated: false
  partial_reason: null
```

Rules:

- Keep derived local segmentation marked as derived; do not invent platform paragraph IDs.
- Retain the original body or artifact reference when a convenience wrapper drops fields.
- A link, media URL, count, cursor, or subtitle track inventory is metadata until the referenced content is actually read.
- Keep image captions/alt text separate from OCR and vision interpretation.
- Keep video descriptions, caption cues, audio ASR, and visual frames separate; they answer different evidence questions.
- Preserve parent IDs, quote IDs, reply edges, commit/path/line context, and redirect targets when the provider supplies them.
