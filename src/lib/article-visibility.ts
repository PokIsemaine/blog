export function sortArticlesByDateDesc<
  T extends { date: string; slug: string },
>(articles: readonly T[]): T[] {
  return [...articles].sort(
    (a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug),
  );
}

type VisibleArticle = {
  status: "draft" | "published";
  date?: string;
  slug?: string;
};

export function selectVisibleArticles<T extends VisibleArticle>(
  articles: readonly T[],
  nodeEnv: string | undefined,
): T[] {
  const includeDrafts = nodeEnv === "development";
  const visible = articles.filter(
    (article) => article.status === "published" || includeDrafts,
  );
  return visible.every(
    (article) =>
      typeof article.date === "string" && typeof article.slug === "string",
  )
    ? sortArticlesByDateDesc(
        visible as Array<T & { date: string; slug: string }>,
      )
    : visible;
}
