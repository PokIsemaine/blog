import { detectSourceKind } from "@/lib/source-kind";
import type { ArticleRepo } from "@/lib/schema";
import { SourceIcon } from "./source-icon";

/** Artifact repositories from frontmatter `repos`, listed under the TOC. */
export function ArticleRepos({
  repos,
  lang,
}: {
  repos: ArticleRepo[];
  lang: string;
}) {
  return (
    <ul
      className="article-repos"
      aria-label={lang === "zh" ? "关联产物仓库" : "Artifact repositories"}
    >
      {repos.map(({ url, label }) => (
        <li key={url}>
          <a href={url} target="_blank" rel="noreferrer">
            <SourceIcon kind={detectSourceKind({ url })} lang={lang} />
            {label ??
              (new URL(url).pathname.replace(/^\/|(\.git)?\/?$/g, "") ||
                new URL(url).hostname)}
          </a>
        </li>
      ))}
    </ul>
  );
}
