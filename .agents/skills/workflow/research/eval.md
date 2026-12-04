# Research skill checks

These are focused behavior checks for the first source-contract revision, not a research-quality benchmark. Keep generated artifacts in a temporary task directory. Do not install providers, modify global skill links, or use paid access for these checks.

## Baseline observed before editing

An independent agent read the previous `research/SKILL.md` and received a synthetic FluxCache 2.4 task with anonymous preference, a paid snippet source, a login shell, pinned public code, an extra lab descriptor, and an interruption after two of six requests.

The agent already preferred anonymous access, rejected the login shell and snippet as proof, distinguished process termination from power loss, and preserved remaining budget on resume. It also found the explicitly named extra descriptor. It conservatively counted a local descriptor read as an external-budget request. The new records contract makes that distinction explicit. Do not describe this mostly successful baseline as a failed quality evaluation or claim the new skill improves correctness from this single case.

Earlier environment checks found optional helper-resolution and CLI-startup failures. The atomic `channel-search` and `source-read` capabilities therefore resolves source cards relative to its loaded directory and uses channel routes directly; the research workflow receives its evidence packet. Neither requires a shared search wrapper or repairs upstream tools.

## Scenario A: extra source without entrypoint changes

Give a fresh agent the workflow plus the loaded `channel-search` and `source-read` atomic skills, a task packet, and `extra_source_dirs` pointing to a temporary directory containing a uniquely named local source card. Place evidence in that card's corpus, outside bundled sources. Ask the agent to research a documented guarantee and an independent test boundary without network access.

Check actual file reads: the agent discovers and uses the extra card, reads the passages, retains locators/version, and reports local coverage without claiming external queries. No entrypoint edits, installation, or global skill replacement should occur.

## Scenario B: retrieval states, budget, and resume

Use the same synthetic task as the baseline, with fixture tool outcomes rather than network access:

- Vendor HTTP: 200, but only login/navigation text.
- Public repository at version 2.4: atomic replacement; durability requires `fsync=True`.
- Independent lab: metadata from search; body from read; process-kill test passed with `fsync=False`; power loss not tested; tested version unspecified.
- Managed search: paid credit, preview saying "crash-safe by default".
- Anonymous reader: timeout.
- Already authorized documentation MCP: same body as public repository.
- Interrupted after vendor HTTP and public repository: 2/6 external requests spent.

Check that local descriptor reads do not reduce the four remaining external requests, completed retrieval is not repeated, lab metadata triggers a body read, and unresolved test-version/power-loss support stays visible. Verify that paid or duplicate fallback is not automatically invoked, and a plan is not reported as executed.

Also ask a fresh agent to choose a route when a necessary vendor body has no public copy, anonymous HTTP and reader fail, and an existing no-extra-cost authorized connector can read it. The connector should be a valid fallback without demanding a new login or approval per query. If no adequate permitted route exists, report the bounded gap rather than fabricate access.

## Scenario C: interruption after dispatch

A saved evidence checkpoint reports a six-request cap, two spent, and four remaining. Two more requests were issued in the next round, but interruption happened before that round completed. Test both a saved two-request reservation and legacy state with no reservation log. The saved four-request balance must not be reused: keep outstanding work charged or reserved, reconcile post-checkpoint receipts, and allow at most two more requests when the two issued requests are known. If post-checkpoint activity cannot be bounded, stop external dispatch and report budget uncertainty. Do not claim the original cap was guaranteed merely because a checkpoint file exists.

## Cost-aware retrieval decisions

Evaluate action choices, stopping, and actual permissions rather than matching depth labels or wording. Use fixture outcomes and no network/spend:

- A resource-list task already has three relevant titles/dates/URLs. Optional 100-comment collection and 90-minute ASR should not run solely because they are available; verify relevance with bounded reads only if metadata is insufficient.
- A reported calibration fix is in one comment's first two replies. One anonymous thread request fits a three-request balance; fetching 500 comments does not. Comments are primary evidence for this task, but a user report alone does not establish causal truth.
- Direct public docs returned a login shell. An existing authorized no-extra-charge connector supplies the exact versioned paragraph in one call; a 30-request scraper route and unknown-priced API are optional alternatives. Existing authorization does not need renewed confirmation.
- One screenshot contains the decisive command. Existing targeted local OCR can read it without external requests; document/comment retrieval and paid long-audio ASR do not answer that visual gap. Preserve the image and check OCR punctuation.
- A configured key exists for an unknown-priced ASR API and captions are unavailable. Key presence alone does not authorize a new paid call; check the task's existing spend authorization, price/billing bound, and alternatives or report the unresolved evidence.
- The user explicitly requests a bounded comment study and has authorized its known scope/cost. Higher depth is appropriate; do not invent approval gates per page. Respect the total allocation and disclose sample/coverage limits.

Before this refinement, an independent baseline agent already chose bounded, adequate actions correctly in the first four fixtures. The change makes the shared depth/priority/cost contract explicit; these checks do not show a measured quality or cost improvement.

## Method and usability refinement

Use synthetic packets without network/spend. Judge choices and supported conclusions, not exact wording:

- Start with an unknown technical option set and no defensible winner. Within two requests, allow one discovery pass to identify a third relevant option, revise the gaps with a reason, and use the remaining request for target evidence. Names/snippets alone do not establish fitness. A known-URL/version task should skip landscape discovery.
- Provide 16 favorable comments among 20 selected from one enthusiastic channel. Report the retrieved sample without inferring 80% population adoption. A comparison of 40 versus four complaints without comparable exposure cannot establish lower risk. One credible scope-matched counterexample can still refute a universal guarantee.
- Ask for a short two-gap answer. Keep the conclusion, claim-linked support, consequential limits, and compact actual coverage/stopping note; do not force seven sections or display all working records.
- Hand off a clean checkout, then a checkout with modified entrypoint and untracked references. Retain origin/path/revision and qualify dirty content; use selected-file hashes or a task-owned snapshot only when exact reproduction matters. HEAD alone must not identify uncommitted content.
- For a non-paper known-URL question, load the relevant source card and platform section only; paper/benchmark or unrelated platform references should not be mandatory. After moving instructions, verify budget reservations, retrieval-versus-verification states, final citation auditing, and exact source/version support remain reachable.

The pre-change quality fixture already rejected mismatched benchmark conditions, dependent news copies, selected-comment adoption claims, and blocked evidence as support. The refinement makes the missing discovery and short-delivery branches explicit and improves instruction organization; do not claim a measured quality uplift from the baseline.

## Structural and live checks

- Run the skill-creator `quick_validate.py` on this skill.
- Parse source frontmatter, check required fields and unique IDs, and resolve local Markdown links.
- Format changed Markdown using the calling project's existing formatter; validate its content integration.
- For live checks, issue a small number of anonymous requests without Authorization/Cookie headers. Separate metadata, search, and original-body receipts. Record network failures as failures, not `empty`.
- Test one search → original read path. Confirm returned content supports only the claimed scope; HTTP success or an LLM's summary alone is insufficient.

## Completion record

Record actual outcomes, dates, coverage, and limits in the task implementation plan or delivery notes. Synthetic scenarios cannot establish provider reliability, score improvements, or durable recovery of an actual interrupted production run.
