---
name: research
description: Use when a literature survey, technology comparison, due-diligence review, or multi-source investigation must produce evidence-backed conclusions instead of a link collection. Not for a single factual lookup.
---

# Research

Local evidence-loop workflow. Invokes [channel-search](../../capabilities/channel-search/SKILL.md)
for discovery and [source-read](../../capabilities/source-read/SKILL.md) for every selected source
(including caller-supplied URLs). No `myskills` checkout required.

## Inputs, outputs, and boundary

- **Inputs:** question, requested output, scope, existing evidence, access/budget limits.
- **Outputs:** task-owned `README.md` ([brief template](../../../../example/research-brief-template.md)),
  `search-results.md` ([search template](../../../../example/search-results-template.md)), and
  `sources.md` ([mixed-content schema](../../capabilities/source-read/references/mixed-content-schema.md))
  under `research/<topic>/` (or caller's task directory; inline only if requested).
- **Boundary:** stays inside caller's stage; does not authorize drafting, translation, publication,
  or new access/spend.

## Workflow

1. **Freeze baseline.** Check local material first. Record question, current answer/unknown, known
   evidence, numbered decision-critical gaps, scope/versions, and change test
   ([records.md](references/records.md)). Allow one bounded discovery pass only when terminology is unknown.
2. **Route sources by job.** Official versioned docs/code for mechanism; papers/data for results;
   independent measurements/postmortems for operation/cost; community reports for leads. Dispatch
   `channel-search` to discover candidates and `source-read` for every selected source with disjoint
   gap/budget allocations. Anonymous/headless routes precede existing auth.
3. **Run focused rounds.** Cap total external requests, concurrency, and rounds (counting retries,
   body reads, and batch fan-out; reserve budget before dispatch per [records.md](references/records.md)).
   Retain only material that changes conclusion, mechanism, scope, comparison, conflict, or action;
   actively seek counterevidence. Stop when gaps close, uncertainty is bounded, two completed
   relevant rounds yield no gain, or budget ends.
4. **Parallelize by question.** For >= 2 independent gaps, assign one lane per gap with disjoint
   budgets; lanes return locators, excerpts, statuses, and uncertainty. Cancel stalled lanes once
   sufficient evidence exists; report planned vs completed lanes.
5. **Verify claims.** Audit claims against actually read passages using
   [evidence-quality.md](references/evidence-quality.md) and statuses in [records.md](references/records.md)
   (`verified`, `partial`, `conflicting`, `unverified`, `unresolved`). Never merge unverified with
   unresolved or treat snippets/URLs as full reads.
6. **Deliver brief.** Re-check material citations against read passages; report queried vs read
   sources, concrete failure causes, dates, budget spent, lanes, and bounded gaps.

## [Human-in-the-Loop] points

- **Missing decision constraint:** when context/sources cannot resolve a choice that changes the
  answer; prepare alternatives + recommendation, ask only that choice.
- **Necessary access or spend:** only after permitted routes fail and the source matters; prepare
  exact source, concrete failure, public alternatives tried, cost, and minimum action. Never request
  secrets in chat.

## Completion criteria

Brief and receipts delivered at task paths (or explicit chat-only), high-impact claims carry locators
and scope, counterevidence sought, uncertainty and concrete retrieval failures visible, stopping
reason stated. Evaluation notes: [eval.md](eval.md).
