# Evidence receipts and recovery

Use concise inline records for short research. Use files in the task's existing notes/output directory when parallel or interrupted work needs durable handoff. Do not put user research into this skill's installation directory, a global memory store, or a public repository by default.

## Minimum records

- **Baseline:** question, current answer, evidence already available, scope/version/time window, numbered gaps, and what could change the answer.
- **Source receipts:** gap/lane/query/provider, original URL or local path, returned content kind, retrieval status, access mode, version/date/locator, and the short excerpt used. See the [research-search source contract](../../../atomic/research-search/references/source-contract.md).
- **Findings:** claim, supporting receipts, supported scope, counterevidence, evidence effect, and verification status. Preserve original locators alongside compressed notes.
- **Coverage:** planned/completed/failed lanes, sources searched versus read, source failures, requests spent, remaining uncertainty, and stopping reason.

When cost affects source selection, add the action's gap, priority/depth, expected decision effect, relevant cost estimate, and stop condition; see the [research-search retrieval priority](../../../atomic/research-search/references/retrieval-priority.md). Track actual requests, time/volume, and any known incremental spend separately from estimates. Preserve deferred actions and their reasons so a resume does not restart optional comment/media acquisition merely because it was listed. Budget reservations and selected scope must cover actual tool fan-out and defaults.

For reproducible handoff, retain the loaded skill's actual path, repository revision, and whether the selected files are modified/untracked. A dirty checkout's HEAD does not identify its loaded contents: retain hashes or a task-owned snapshot of the loaded entrypoint/references when exact recovery matters. For a short task, a dirty-content qualification in internal notes is enough. Source audits likewise need a source commit/blob or captured-content identity; do not invent a revision from a branch name. Include this metadata in the user-facing brief only when it affects reproducibility or trust in the result.

Deduplicate by canonical URL/identifier and distinguish independent evidence from mirrors, syndicated posts, and repeated vendor claims. A changed response or new version can merit rereading; an identical page returned by another search tool does not add independent corroboration.

## Parallel handoff

Every lane receives its gap ID, source scope/exclusions/time window, shared source/depth/access limits, and a concrete disjoint retrieval allocation (for example 8–12 steps when the task warrants that scale). It must return partial findings and unresolved gaps at budget exhaustion, with original locators, short supporting excerpts, retrieval statuses, supported scope, uncertainty and evidence effect. The coordinator owns cross-lane deduplication, final inference and the deliverable.

For long tasks, save each lane's structured findings and source excerpts in the task's existing record directory and pass their paths, reducing repeated summary loss. Short tasks can keep the same essentials inline. Actual completed coverage and saved state are separate from planned work. Use the checkpoint rules below when recovery is needed.

## Expanded brief

For broad/deep work, the following is an optional shape; use only applicable sections and the caller's required format. Keep critical support and uncertainty visible even in a compact answer. The evidence map can remain a linked artifact.

```markdown
## Answer

## Evidence and decision impact

## Evidence map

## Alternatives and counterexamples

## Conflicts and unresolved gaps

## Coverage receipt

## Recommended next step
```

## Budget and checkpoints

Record a shared external-request cap and per-lane allocations before launching lanes. Count search, read, extraction, retry, and provider batch fan-out against the same budget. Local reads do not spend external requests. Keep provider-specific rate limits separate from agent concurrency. Unused requests can be reassigned explicitly; do not give every lane the entire global balance.

The coordinator reserves budget before dispatch. For durable recovery, save the reservation before issuing a request/batch or launching a lane, with its request ID or lane ID and maximum allocation. Keep `available = limit - spent - reserved`; concurrent lanes cannot spend each other's reservation. When results return, convert issued requests from reserved to spent, counting failures too. Release only capacity confirmed not issued; interruption or loss of a response does not make the request free.

For long work, also checkpoint evidence and progress after a completed round or lane. Budget reservations must not wait for that checkpoint:

```yaml
question: "Does the chosen version guarantee durable writes?"
scope: "Synthetic FluxCache 2.4, documented behavior and failure tests"
gaps:
  G1: { status: addressed, evidence: [repo-docs] }
  G2: { status: open, next_action: "Read the independent failure report" }
lanes:
  guarantee: complete
  failure-boundaries: pending
sources:
  repo-docs: { status: ok, content_kind: source_code, version: v2.4 }
  public-docs: { status: auth_required, content_kind: snippet }
budget: { external_request_limit: 6, spent: 2, reserved: 2, available: 2 }
reservations:
  failure-boundaries: { requests: 2, status: dispatched, result: pending }
evidence_record: ./evidence.md
source_receipts: ./receipts.yaml
```

This illustrates the state to retain, not a required file format. Only report a checkpoint as saved when the referenced files actually exist and include the cited evidence and failures. Do not claim durable recovery from a plan, in-memory state, or use of an agent framework alone.

On resume, reconcile the latest budget reservations and request receipts, including unfinished lanes and requests issued since the last evidence checkpoint. Do not reuse a checkpoint's old balance simply because the files exist. Keep outstanding allocations reserved; conservatively charge requests whose dispatch is known but whose completion is unknown. Confirm task scope and source versions still match; refresh time-sensitive evidence selectively. Resume the open gap without automatically rerunning completed lanes.

If post-checkpoint activity cannot be reconstructed, label remaining budget uncertain and subtract the maximum possible outstanding lane allocations before deciding whether more requests fit. If that bound is unknown, stop external dispatch and deliver the coverage gap rather than claiming the original cap is guaranteed. Recover existing results and perform local synthesis meanwhile. Do not reset spent requests to zero.
