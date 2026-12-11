import { collectCitationIds, parseCitations } from "../src/lib/citations";

/** Check authored citation markers against the article's BibTeX keys. */
export function validateCitations(
  source: string,
  references: string[],
  article: string,
) {
  const ids = new Set(references);
  for (const citation of parseCitations(source)) {
    if (citation.problems.length)
      throw new Error(
        `${article}:${citation.line}: ${citation.problems.join("; ")}`,
      );
    if (!citation.id) continue;
    if (!ids.has(citation.id))
      throw new Error(
        `${article}:${citation.line}: undefined citation ${JSON.stringify(citation.id)}; declare it in references.bib`,
      );
  }
  return collectCitationIds(source);
}
