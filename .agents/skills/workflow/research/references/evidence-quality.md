# Evidence quality and scope

Use this for material claim verification, source conflicts, scientific/performance claims, or sampled community evidence. Read only applicable sections; the entrypoint keeps the always-required support and citation checks.

## Claim support and source identity

Keep an evidence map with one row per material claim:

| Claim | Source | Version or date | Exact locator | What the source establishes | Limits | Status |
| ----- | ------ | --------------- | ------------- | --------------------------- | ------ | ------ |

Use these statuses consistently:

- **verified** - the primary source was located and supports the claim within the stated scope;
- **partial** - the source supports only a narrower or weaker claim;
- **conflicting** - credible sources disagree;
- **unverified** - the applicable searches ran cleanly and found no confirming source;
- **unresolved** - access, API, language, or budget limits prevented a determination.

Do not collapse **unverified** and **unresolved** into one category. A failed lookup is not evidence of fabrication. Keep unverified or unresolved material visible with its status and reason rather than silently deleting it. If a material fraction of citations remains unverified or unresolved, pause synthesis and report the failure rate.

Identity verification is only the first layer. A real DOI or URL does not show that:

- the authors, year, title, and venue are correct;
- the cited version matches the version read;
- the source actually supports the sentence around the citation;
- the quoted words appear in the source.

Never invent an identifier, title, author, date, venue, quotation, or result. Read the exact passage or artifact for a high-impact claim, and cite the smallest useful location: section, page, line, figure, table, commit, or API endpoint.

## Papers

- resolve the DOI or arXiv record and compare title, authors, year, and venue against the canonical record, not a search-result snippet;
- deduplicate by DOI first, then arXiv ID without its version suffix, then normalized title;
- distinguish preprint, camera-ready, and peer-reviewed versions, and cite the version actually read;
- record corrections or retractions when they affect the claim;
- treat citation counts as attention, not correctness or support;
- do not cite a paper for a consensus, causal effect, or benchmark result that the paper does not establish.

## Benchmarks and performance

For benchmark and performance claims, record the dataset version and split, evaluation harness, model or tool access, comparison baseline, and measurement date. Check contamination risks such as train/test overlap, publication before the model cutoff, leaked public answers, and live-web versus frozen-web conditions. Do not compare numbers produced under incompatible snapshots or evaluators.

Label vendor claims as vendor claims. Independent experiments, primary measurements, practitioner reports, and community anecdotes are different evidence classes and should remain distinguishable in the output.

## Reports, samples, and prevalence

A selected incident or comment establishes what was reported and its described conditions. It does not establish how common the problem is or which product has a lower population risk. A prevalence/comparative-rate claim needs a defined population or sampling frame, relevant exposure/denominator, collection window, and selection/coverage limits. Installed base, repeated authors, voluntary posting, and search ranking affect interpretation; raw complaint counts are not exposure-adjusted risk.

Without that evidence, report counts only inside the retrieved sample and keep population-rate or adoption recommendations conditional. For example, 16 positive comments among 20 selected comments from one enthusiastic channel is a description of that sample, not an 80-percent developer-adoption estimate. Independent source families improve corroboration but do not create a representative sample.

A credible, scope-matched counterexample can still refute a universal claim such as “never loses writes”; no prevalence denominator is needed for that logical test. Preserve the distinction between occurrence/severity and population frequency.
