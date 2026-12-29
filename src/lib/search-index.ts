import { createSearchAPI } from "fumadocs-core/search/server";
import { articles } from "./articles";
import { articleUrl, basePath } from "./site";

// zbsearch's "multilingual" language uses Intl.Segmenter for CJK word boundaries.
// Setting threshold: 0 prevents unrelated multi-character Chinese queries from
// matching every document via shared single characters (e.g. "的").
export const searchIndex = createSearchAPI("advanced", {
  localeFilter: true,
  language: "multilingual",
  search: { threshold: 0 },
  indexes: articles.map((a) => ({
    id: `${a.lang}/${a.slug}`,
    title: a.title,
    description: a.description,
    locale: a.lang,
    url: `${basePath}${articleUrl(a.lang, a.slug)}`,
    structuredData: a.structuredData,
    tag: a.tags,
  })),
});
