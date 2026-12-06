---
name: research
description: Use when a literature survey, technology comparison, due-diligence review, or multi-source investigation must produce evidence-backed conclusions instead of a link collection, or when deciding whether a topic has enough new information to justify deeper work. Not for a single factual lookup.
---

# Research

Maintained in this repository at `.agents/skills/workflow/research/SKILL.md`. Load this workflow directly; a myskills checkout or global skill installation is not required. Invoke [channel-search](../../capabilities/channel-search/SKILL.md) and [source-read](../../capabilities/source-read/SKILL.md) capabilities for channel-specific retrieval.

Inputs are the caller's question, requested output, scope, existing evidence, and access/resource limits. Output is a task-owned research brief with actual coverage and remaining gaps, plus the search/read artifacts that support it. Research stays within the caller's current stage; it does not authorize drafting, translation, publication, or new access/spend.

Research is an evidence loop. Start from the caller's question and a defensible answer, competing hypotheses, or an explicit **unknown**. Retain material that changes the answer, confidence, mechanism, scope, comparison, or decision.

## Deliverables and paths

For a research task, deliver a task-owned artifact set:

- `README.md`: the research brief, using [the research brief template](../../../../example/research-brief-template.md);
- `search-results.md`: channel-grouped discovery packets, using [the search results template](../../../../example/search-results-template.md), when candidates were discovered;
- `sources.md`: selected-source receipts and content units, using [source-read's mixed-content schema](../../capabilities/source-read/references/mixed-content-schema.md).

Use `research/<topic>/` by default, or an existing task-owned directory such as
`content/blog/<slug>/research/<topic>/`. Return the directory and file links. A short lookup, or a
caller who explicitly requests chat-only output, may deliver the same sections inline; say that no
artifact file was requested. A chat summary without the brief, receipts, and coverage is not a
delivered research result.

## 1. Freeze the baseline

Before searching externally, write down:

| Field                  | Record                                                                      |
| ---------------------- | --------------------------------------------------------------------------- |
| Question or decision   | What must the reader or caller decide or understand?                        |
| Requested output       | The caller's deliverable and the evidence needed to finish it               |
| Current answer         | A supported candidate, competing hypotheses, or unknown                     |
| Known evidence         | Local results, prior notes, official facts, and their limitations           |
| Decision-critical gaps | A short list of unknowns; each must be able to change the answer            |
| Scope                  | Time window, product or paper versions, geography, workload, and exclusions |
| Change test            | What evidence would weaken, reverse, or materially narrow the answer        |

Give decision-critical gaps IDs and state why they matter. For lookup or summarization, answer that scope without manufacturing a research project. Do not invent a tentative winner merely to fill the baseline.

Check local material first when it exists: the current workspace, notes, PDFs, Zotero or Obsidian libraries, saved experiments, and prior research. Existing annotations often show which claims the user already trusts and which questions remain open. Recheck time-sensitive facts before relying on old notes.

When the terminology or option set is genuinely unknown, allow one bounded discovery pass to find candidates, decision dimensions, canonical names, and revised gaps. Record why the baseline changed, then focus the search. Candidate names and snippets require subsequent verification; a precise known-version question can skip discovery.

## 2. Route sources by epistemic job

Match evidence to the claim: official versioned docs/code for mechanism; papers/data/evaluation for scientific results; independent measurements/postmortems for operation and cost; community reports for leads and scoped observations. Metadata/indexes locate sources rather than prove claims. Prefer the artifact closest to the claim and keep vendor, independent, and anecdotal evidence distinguishable.

Invoke [channel-search](../../capabilities/channel-search/SKILL.md) when candidates must be discovered, and [source-read](../../capabilities/source-read/SKILL.md) for every selected source, including a URL, repository, or code object already supplied by the caller. A known URL skips discovery, not the read receipt. Pass the gap, source scope, access preference, detail priority, and disjoint lane allocation. They return separate search/read receipts. No provider package is mandatory. Record the loaded workflow and capability-skill revisions plus any dirty-content qualification for reproducible handoff, as described in [records](references/records.md).

The workflow owns evidence adequacy and synthesis. The search/read capabilities own access routing and detail depth: local/headless anonymous routes precede existing authorization, and snippets, generated answers, abstracts, and login shells remain distinct from primary passages. Do not activate new paid access or copy sessions.

## 3. Run focused evidence rounds

Set an effort budget appropriate to the question before launching work: total external requests, concurrency, and a deadline or round limit. Count retries, body reads, and each request inside a batch; a single tool call may perform several requests. Choose conservative caps when actual provider fan-out is unknown. Local file reads are separate from the external request budget. Share per-source limits across lanes and reserve request allocations before dispatch. For durable recovery, save reservations before issuing work and reconcile outstanding requests rather than reusing a stale checkpoint balance; see [records](references/records.md).

Use exact identifiers or known URLs directly for discovery; still read the selected source through `source-read`. For unfamiliar terminology, begin with a short broad query, then narrow using the canonical name, version, or counterexample discovered. Each follow-up must name the remaining gap and what result could change the answer; do not expand a search tree just because more queries can be generated.

Each round targets a named gap:

```text
Gap:
Evidence that would close it:
Queries or local files read, with source and retrieval outcome:
What changed:
Evidence effect: conclusion / confidence / mechanism / scope / comparison / conflict / none
Remaining uncertainty:
```

Retain only changes to the conclusion/strength, mechanism/assumptions, scope/cost/failure modes, comparison, next action, or resolution of a real conflict. Seek counterevidence to material claims and deduplicate dependent source families before treating agreement as corroboration.

A new example, synonym, or page repeating an existing claim does not change the decision. Do not add it to the evidence map merely to make the bibliography look comprehensive.

Negative results can be evidence. When absence matters, record the queries, sources, and limits of the search. "Not found" is not proof of nonexistence unless the searched corpus makes non-existence plausible.

Stop when the decision-critical gaps are closed, the remaining uncertainty is explicitly bounded, or two consecutive rounds add no decision-relevant evidence. No-gain rounds require completed, relevant retrieval; timeouts, blocked access, and failed extraction are coverage failures, not evidence that nothing new exists. If the budget ends first, report what remains unknown instead of filling the gap with adjacent but irrelevant material.

If the accumulated material only restates the baseline, say that no decision-relevant evidence was found. Recommend narrowing the question, changing the comparison, running an experiment, or stopping rather than padding a deliverable.

## 4. Parallelize by question, not by tool

When delegation is available and at least two gaps are genuinely independent, proactively freeze the shared baseline and assign one lane per question within the available agent slots and global budget. Use one agent for a small or tightly dependent question. Useful splits include version and mechanism, independent performance evidence, failure modes, and alternative approaches. Do not split the same question across several search engines; that creates duplicate coverage without independent judgment.

Give each lane a bounded gap, source scope/exclusions/time window, shared access/depth preferences, and a disjoint allocation of the global budget. Each lane invokes the search/read capabilities with its allocation and returns source locators, supporting excerpts, actual retrieval status, scope, uncertainty, and evidence effect; report partial findings when budget ends. Lanes do not edit the final deliverable or decide the overall conclusion. Use [lane handoff and records](references/records.md#parallel-handoff) for durable artifacts, receipts, and recovery; short tasks can use inline notes. Persistence requires actual saved records.

Cancel or stop a stalled lane once the other lanes have produced enough to decide, rather than waiting indefinitely. Use at most one targeted follow-up for a decision-critical gap. The main agent owns cross-lane deduplication, source checks, and synthesis.

Report planned versus completed lanes. A missing or failed lane is reduced coverage, not evidence that the topic is irrelevant or that no source exists.

## 5. Verify claims, not just sources

Retain an evidence map with claim, source/version, exact passage/artifact locator, supported scope, limits, and status. This can stay in working notes. **Verified** means source support within that scope; **partial** means narrower support; **conflicting** means credible disagreement; **unverified** means completed searches found no support; **unresolved** means access/budget or other limits prevented determination. Do not merge the last two or invent identifiers, quotations, or findings.

Read relevant parts of [evidence quality](references/evidence-quality.md) for identity/support checks, papers, benchmarks, or sampled reports. Match source version, workload and evaluation conditions before reconciling apparent conflicts or comparing numbers. Selected complaints/comments establish observed reports, not population prevalence or comparative risk without sampling/exposure evidence. A scope-matched counterexample can still refute a universal guarantee.

## 6. Deliver the research brief

Before composing the final answer, check material claims against the passages actually read, reconcile duplicate or dependent sources, and preserve conditions and contradictions through compression. Before delivery, audit the citations in the final text again: source identity, exact support, version, and strength. Research-agent output and a valid URL do not establish citation support. This audit can be done by the coordinating agent; another agent is optional.

Write the brief to the task-owned `README.md` using the [research brief template](../../../../example/research-brief-template.md), and link `search-results.md` / `sources.md` when they exist. For a short task or an explicit chat-only request, deliver the same sections inline. Do not force empty sections or reproduce the working map; [records](references/records.md#brief-structure) covers the supporting notes and checkpoints. Keep only the sections the task needs.

Report sources actually queried versus read, important access failures with their concrete causes, dates for time-sensitive checks, budget spent, access mode, and planned/completed lanes at a scale suitable for the task. Never count failed/unstarted retrieval as searched coverage. Separate facts from inference; unknown support for a material claim keeps the conclusion bounded.

If the answer did not change, say so directly. A well-supported unchanged conclusion is a valid research result.

Before delivery, confirm that every high-impact claim has a locator and a supported scope, counterevidence was actively sought, uncertainty is visible, and no source was added only to increase count.

## Human input and completion

Reuse the user's scope and authorization. Default source choice, tool checks, and routine retries are assistant work; do not require approval per source, round, or batch.

- **[Human-in-the-Loop] Missing decision constraint:** only when existing context and sources cannot resolve a choice that changes the answer. Prepare alternatives and a recommendation; ask the decision owner for that choice alone, then resume the affected gap. Continue independent work meanwhile.
- **[Human-in-the-Loop] Necessary access or spend:** only when adequate permitted routes are exhausted and the remaining source matters to the answer. Prepare the exact source, failure, public alternatives already tried, expected cost if known, and the minimum authorization or account action needed. The access holder supplies only that action; verify access before resuming. Otherwise deliver the bounded uncertainty. Do not request secrets in chat.

Complete when the requested brief and actual coverage are delivered, with artifact paths or the explicit chat-only exception, remaining gaps, and a stopping reason. Skill validation and synthetic scenarios are described in [eval.md](eval.md); they do not establish a measured improvement in research quality.
