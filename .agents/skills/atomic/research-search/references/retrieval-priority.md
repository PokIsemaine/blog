# Retrieval depth, priority, and cost

Use this when choosing between detail reads, comment/reply expansion, media processing, or other nontrivial retrieval costs. The goal is the least costly adequate evidence for the requested decision. Depth, importance, and cost are separate dimensions; a deeper read is not automatically better or more expensive.

## Depth: expand only the scope the gap needs

| Depth                      | Scope                                   | Examples                                                                                                               | Default boundary                                                                                                          |
| -------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| L0 — discovery             | Identify and select sources             | Titles, URLs, dates, authors, versions, counts, caption-track inventory                                                | Stop here for a resource-list task if these fields satisfy it; do not use previews to verify substantive claims           |
| L1 — target evidence       | Read the specific source unit needed    | Article/answer passage, exact-version code/diff, selected comment, caption passage, one relevant image                 | Read enough context to support the claim; retain the original body/track when a tool returns it in one cheap operation    |
| L2 — bounded context       | Expand relationships and corroboration  | Parent and selected replies, adjacent subtitle cues, another part, one comparison version, a limited independent check | State page/item/reply-depth/time-range caps and the unresolved gap before expansion                                       |
| L3 — extensive acquisition | Broad coverage or large transformations | Many comment pages, deep conversations, account history, many videos/images, long audio ASR, corpus-wide OCR           | Use only for a task that needs that scope or a decisive unresolved gap, within existing access and resource authorization |

These are scope defaults, not a mandatory ladder. Skip discovery when a URL/ID is known. Jump directly to the relevant scope when needed; do not spend budget visiting every lower level first. A complaint-analysis task can make comments primary L1 evidence. One decisive screenshot with existing local OCR can be L1; OCR of hundreds of images is L3. The same applies to one necessary caption passage versus transcribing an entire channel.

## Priority: what can change the requested answer?

- **P0 — necessary:** required to answer the user's question, verify a material claim, resolve an important contradiction, or establish a decisive counterexample. User-requested comments, replies, screenshots, or media are not automatically low priority.
- **P1 — useful:** reduces a material uncertainty about mechanism, applicability, failure boundaries, or an alternative, but is not yet needed for the core answer.
- **P2 — optional:** repeats established evidence, adds examples, polish, or completeness without a decision-relevant effect. Defer or skip by default.

Choose the next useful P0 action first; then P1 if budget and remaining uncertainty justify it. Reserve coverage for other critical gaps before spending the shared balance on one source's optional detail. Within a priority, prefer direct adequate evidence and lower marginal cost. P2 does not become necessary because a tool exposes it. A high priority does not grant new spend, permissions, or an unlimited crawl; if no adequate permitted action fits, report the gap.

## Cost: compare the actual operation

Estimate only the relevant dimensions, marking unknowns explicitly:

- External requests, pagination, provider fan-out, and shared quota.
- Wall time, retries, browser startup/session availability, and local processing/context volume.
- Incremental money: API credits, metered model/image calls, ASR minutes, storage or compute. A configured key or free tier is not proof of zero marginal cost; unknown price is not zero.
- Human effort: a new login, service permission, account setup, or manual recovery. Existing authorized access does not require renewed approval per query.

Among adequate routes preserve the headless/anonymous preference, but keep it bounded. After a public route fails, an existing authorized no-extra-charge connector can be the next action; do not exhaust dozens of anonymous scrapers first. An anonymous bulk crawl can cost more time, requests, and context than one permitted targeted read. Reuse cached bodies and receipts rather than buying or fetching the same evidence again, checking that their version and freshness still fit the task.

Use ordinal estimates such as low/medium/high/unknown with concrete request/page/item bounds when possible. Do not fabricate a numerical information-gain score, multiply speculative probabilities into a precise ROI, or publish estimated savings as measured results. Monetary estimates need a source/date or the caller's existing limit.

## Escalation and stopping

Before a meaningful expansion, record briefly in the current gap/lane notes:

```yaml
gap: G2
priority: P0
depth: L2
reason: "The reported fix is in this comment's replies."
expected_change: "Verify the calibration setting and its version scope."
action: "Read this one thread, first two replies."
cost_estimate:
  {
    external_requests_max: 1,
    reply_items_max: 2,
    money: "no extra charge on the selected existing route",
  }
stop_when: "The setting and scope are supported, or the bounded reply read ends."
```

This is an example decision note, not a claim about a real provider's billing. Short tasks can use one sentence instead of YAML. Do not create a new approval gate per depth, comment page, or batch.

If sufficient evidence arrives, stop regardless of unused budget. If a bounded expansion adds no relevant evidence, reconsider the question/route or stop; do not automatically advance to L3. If a request is blocked, apply the source's failure rules rather than calling the failure an absence of information. Existing task authorization and the conditional human-input rules in [the research workflow](../../../workflow/research/SKILL.md) continue to control any new access or spend.

## Platform defaults

| Platform    | Start with selected L1 evidence                                        | Expand only when the gap needs it                         | Defer without a scope reason                                      |
| ----------- | ---------------------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------- |
| WeChat      | One article's text and source metadata                                 | Relevant figures/code and neighboring paragraphs          | Bulk image downloads/OCR or account history                       |
| Zhihu       | Full selected answer/article                                           | Target root comments and replies; independent answers     | All answers/comments or unbounded user history                    |
| Xiaohongshu | Selected note description; relevant image if visual content is primary | Specific comments/replies or a necessary subtitle track   | All media, every comment, full-account notes                      |
| X           | Full selected post/Article and immediate context when required         | Target parents/replies and independent reports            | Broad follower/timeline history or complete conversation crawling |
| YouTube     | Relevant description or an existing caption passage                    | Neighboring cues/chapters and selected comments           | Whole-video ASR when captions suffice; many-video transcription   |
| Bilibili    | Description/selected part and an accessible relevant caption passage   | Timed danmaku or selected replies for a concrete question | Full comment/history collection or media download                 |
| GitHub      | Exact-version docs/code/diff or the relevant issue body                | Selected comments, review thread, another version         | Whole-repository history or every related discussion              |

Check the tool's actual side effects and defaults before relying on these boundaries. Weixin export downloads images by default, some thread/comment commands fetch several pages, and caption/ASR wrappers can discard time information. Prefer a text-only/limited mode if one exists. Otherwise choose another adequate route or count the unavoidable work; do not claim a low-cost targeted read while launching a bulk operation. See [platform details](platform-details.md) for the audited limits.
