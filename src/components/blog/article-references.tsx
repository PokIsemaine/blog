import type { ArticleReference } from "@/lib/schema";
import { formatReferenceMeta } from "@/lib/references";
import { detectSourceKind } from "@/lib/source-kind";
import { SourceIcon } from "./source-icon";

const anchor = (id: string) => `article-ref-${id}`;

/** Bind the shared MDX marker to this article's source declarations. */
export function createCitation(references: ArticleReference[], lang: string) {
  return function Cite({ id }: { id: string }) {
    const index = references.findIndex((reference) => reference.id === id);
    if (index < 0) throw new Error(`undefined citation ${JSON.stringify(id)}`);
    const reference = references[index];
    return (
      <sup className="article-citation">
        <a
          href={`#${anchor(id)}`}
          role="doc-noteref"
          aria-label={`${lang === "zh" ? "参考文献" : "Reference"} ${index + 1}: ${reference.title}`}
          title={reference.title}
        >
          [{index + 1}]
        </a>
      </sup>
    );
  };
}

export function ArticleReferences({
  references,
  lang,
}: {
  references: ArticleReference[];
  lang: string;
}) {
  if (!references.length) return null;
  return (
    <section
      className="article-references"
      role="doc-bibliography"
      aria-labelledby="article-references-title"
    >
      <h2 id="article-references-title">
        {lang === "zh" ? "参考文献" : "References"}
      </h2>
      <ol>
        {references.map((reference, index) => (
          <li id={anchor(reference.id)} key={reference.id} tabIndex={-1}>
            <span className="reference-number" aria-hidden="true">
              [{index + 1}]
            </span>
            <div>
              <a className="reference-title-link" href={reference.url}>
                <SourceIcon kind={detectSourceKind(reference)} lang={lang} />
                <span>{reference.title}</span>
              </a>
              <p className="reference-meta">{formatReferenceMeta(reference)}</p>
              {reference.doi && (
                <a
                  className="reference-doi"
                  href={`https://doi.org/${reference.doi}`}
                >
                  doi:{reference.doi}
                </a>
              )}
              <span className="reference-domain">
                {new URL(reference.url).hostname}
              </span>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
