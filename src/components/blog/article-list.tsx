"use client";

import { useState } from "react";
import Link from "./site-link";
import { formatArticleType } from "@/lib/reading-time";
import type { ArticleType } from "@/lib/schema";
import type { SeriesBadge } from "@/lib/series";

export type ArticleCardItem = {
  slug: string;
  title: string;
  description: string;
  date: string;
  tags: string[];
  status: "draft" | "published";
  type: ArticleType;
  href: string;
  series?: SeriesBadge;
};

export function ArticleList({
  items,
  tags,
  lang,
}: {
  items: ArticleCardItem[];
  /** Sorted on the server: Node and browser collation can differ. */
  tags: string[];
  lang: string;
}) {
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [selectedSeries, setSelectedSeries] = useState<string | null>(null);
  const isZh = lang === "zh";

  const seriesOptions = Array.from(
    new Map(
      items
        .filter((item): item is ArticleCardItem & { series: SeriesBadge } =>
          Boolean(item.series),
        )
        .map((item) => [item.series.id, item.series]),
    ).values(),
  );

  const showFilters = tags.length > 1 || seriesOptions.length > 0;
  const filtered = items.filter((item) => {
    if (selectedTag && !item.tags.includes(selectedTag)) return false;
    if (selectedSeries && item.series?.id !== selectedSeries) return false;
    return true;
  });
  const isFiltered = Boolean(selectedTag || selectedSeries);

  return (
    <>
      {showFilters ? (
        <div
          className="article-filters"
          role="region"
          aria-label={isZh ? "按系列或标签筛选文章" : "Filter articles"}
        >
          {seriesOptions.length > 0 ? (
            <div className="article-filter-row">
              <span className="article-filter-label">
                {isZh ? "系列" : "Series"}
              </span>
              <button
                type="button"
                className={`filter-pill${selectedSeries === null ? " is-active" : ""}`}
                aria-pressed={selectedSeries === null}
                onClick={() => setSelectedSeries(null)}
              >
                {isZh ? "全部" : "All"}
              </button>
              {seriesOptions.map((series) => (
                <button
                  type="button"
                  key={series.id}
                  className={`filter-pill${selectedSeries === series.id ? " is-active" : ""}`}
                  aria-pressed={selectedSeries === series.id}
                  onClick={() =>
                    setSelectedSeries(
                      selectedSeries === series.id ? null : series.id,
                    )
                  }
                >
                  {series.title}
                </button>
              ))}
            </div>
          ) : null}

          {tags.length > 1 ? (
            <div className="article-filter-row">
              <span className="article-filter-label">
                {isZh ? "标签" : "Tags"}
              </span>
              <button
                type="button"
                className={`filter-pill${selectedTag === null ? " is-active" : ""}`}
                aria-pressed={selectedTag === null}
                onClick={() => setSelectedTag(null)}
              >
                {isZh ? "全部" : "All"}
              </button>
              {tags.map((tag) => (
                <button
                  type="button"
                  key={tag}
                  className={`filter-pill${selectedTag === tag ? " is-active" : ""}`}
                  aria-pressed={selectedTag === tag}
                  onClick={() =>
                    setSelectedTag(selectedTag === tag ? null : tag)
                  }
                >
                  {tag}
                </button>
              ))}
            </div>
          ) : null}

          {isFiltered ? (
            <p className="article-filter-status" aria-live="polite">
              {isZh
                ? `显示 ${filtered.length} / ${items.length} 篇文章`
                : `Showing ${filtered.length} of ${items.length} articles`}
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="articles">
        {filtered.map((a) => (
          <Link className="card" href={a.href} key={a.slug}>
            <div className="card-meta">
              {a.status === "draft" ? (
                <span className="card-badge card-badge--draft">
                  {isZh ? "草稿" : "Draft"}
                </span>
              ) : null}
              <span className="card-badge">
                {formatArticleType(a.type, lang)}
              </span>
              {a.series ? (
                <span className="card-badge card-badge--series">
                  {isZh
                    ? `系列 · ${a.series.title} · 第 ${a.series.order} 篇`
                    : `${a.series.title} · Part ${a.series.order}`}
                </span>
              ) : null}
            </div>
            <small className="card-sub">
              {a.tags.length > 0 ? `${a.tags.join(" / ")} · ` : ""}
              {a.date}
            </small>
            <h2>{a.title}</h2>
            <p>{a.description}</p>
          </Link>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="article-filter-empty">
          {isZh
            ? "当前筛选条件下暂无文章。"
            : "No articles match the selected filters."}{" "}
          <button
            type="button"
            className="filter-reset-link"
            onClick={() => {
              setSelectedSeries(null);
              setSelectedTag(null);
            }}
          >
            {isZh ? "清除筛选" : "Clear filters"}
          </button>
        </p>
      ) : null}
    </>
  );
}
