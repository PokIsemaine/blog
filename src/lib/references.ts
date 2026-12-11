import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseBibtex } from "./bibtex";
import { referenceSchema, type ArticleReference } from "./schema";

const clean = (value: string | undefined) =>
  value?.replace(/[{}]/g, "").replace(/\s+/g, " ").trim() || undefined;

/** Map BibTeX entries onto the display schema, failing on missing key data. */
export function referencesFromBibtex(
  source: string,
  article: string,
): ArticleReference[] {
  const seen = new Set<string>();
  return parseBibtex(source).map((entry) => {
    if (seen.has(entry.key))
      throw new Error(
        `${article}: duplicate citation key ${JSON.stringify(entry.key)}`,
      );
    seen.add(entry.key);
    const fields = entry.fields;
    if (!fields.title)
      throw new Error(
        `${article}: @${entry.type}{${entry.key}} is missing required field title`,
      );
    if (!fields.url)
      throw new Error(
        `${article}: @${entry.type}{${entry.key}} is missing required field url`,
      );
    const year = fields.year
      ? Number(fields.year)
      : fields.date
        ? Number(fields.date.slice(0, 4))
        : undefined;
    const parsed = referenceSchema.safeParse({
      id: entry.key,
      title: clean(fields.title),
      url: fields.url.trim(),
      authors: clean(fields.author ?? fields.editor)?.replace(
        /\s+and\s+/g,
        ", ",
      ),
      year,
      version: clean(fields.version ?? fields.edition),
      venue: clean(
        fields.journal ??
          fields.booktitle ??
          fields.publisher ??
          fields.school ??
          fields.institution ??
          fields.howpublished,
      ),
      doi: clean(fields.doi)?.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, ""),
      accessed: fields.urldate?.trim(),
      type: entry.type,
    });
    if (!parsed.success)
      throw new Error(
        `${article}: ${entry.key}: ${parsed.error.issues.map((issue) => issue.message).join("; ")}`,
      );
    return parsed.data;
  });
}

/** Read content/blog/<slug>/references.bib; a missing file means no sources. */
export async function loadReferences(
  slug: string,
  root = "content/blog",
): Promise<ArticleReference[]> {
  const path = join(root, slug, "references.bib");
  let source: string;
  try {
    source = await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  return referencesFromBibtex(source, path);
}

/** Cite order, deduplicated, resolving every key against the bibliography. */
export function orderReferences(
  references: ArticleReference[],
  citedIds: string[],
  article = "article",
): ArticleReference[] {
  const byId = new Map(
    references.map((reference) => [reference.id, reference]),
  );
  return citedIds.map((id) => {
    const reference = byId.get(id);
    if (!reference)
      throw new Error(
        `${article}: undefined citation ${JSON.stringify(id)}; declare it in references.bib`,
      );
    return reference;
  });
}
