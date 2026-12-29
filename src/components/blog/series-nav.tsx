import Link from "./site-link";
import type { ResolvedSeries, ResolvedSeriesItem } from "@/lib/series";

export function SeriesNav({
  series,
  lang,
  defaultOpen = false,
}: {
  series: ResolvedSeries;
  lang: string;
  defaultOpen?: boolean;
}) {
  const isZh = lang === "zh";
  const label = isZh ? `系列目录：${series.title}` : `Series: ${series.title}`;
  const totalCount = series.items.length;
  const currentNumber =
    series.currentIndex >= 0
      ? series.items[series.currentIndex].order
      : undefined;
  const hasUnpublished = series.publishedCount < totalCount;
  const countText = isZh
    ? `${currentNumber ? `第 ${currentNumber} 篇 · ` : ""}${hasUnpublished ? `已发布 ${series.publishedCount} / ` : ""}共 ${totalCount} 篇`
    : `${currentNumber ? `Part ${currentNumber} · ` : ""}${hasUnpublished ? `${series.publishedCount} / ${totalCount} published` : `${totalCount} parts`}`;

  return (
    <nav id="series-nav" className="series-nav not-prose" aria-label={label}>
      <details className="series-nav__box" open={defaultOpen}>
        <summary className="series-nav__summary">
          <span className="series-nav__summary-main">
            <span className="series-nav__eyebrow">
              {isZh ? "系列" : "Series"}
            </span>
            <strong className="series-nav__title">{series.title}</strong>
          </span>
          <span className="series-nav__summary-meta">
            <span className="series-nav__count">{countText}</span>
            <svg
              className="series-nav__chevron"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="m6 9 6 6 6-6"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
        </summary>
        {series.description ? (
          <p className="series-nav__description">{series.description}</p>
        ) : null}
        <ol className="series-nav__list">
          {series.items.map((item) => {
            const stateClass = item.isCurrent
              ? "is-current"
              : item.planned
                ? "is-planned"
                : "is-published";
            return (
              <li key={item.slug} className={`series-nav__item ${stateClass}`}>
                <span className="series-nav__node" aria-hidden="true" />
                <span className="series-nav__order" aria-hidden="true">
                  {String(item.order).padStart(2, "0")}
                </span>
                <span className="series-nav__content">
                  {item.href && !item.isCurrent ? (
                    <Link className="series-nav__link" href={item.href}>
                      <span>{item.title}</span>
                      <span className="series-nav__arrow" aria-hidden="true">
                        →
                      </span>
                    </Link>
                  ) : item.isCurrent ? (
                    <span aria-current="page" className="series-nav__current">
                      {item.title}
                    </span>
                  ) : (
                    <span className="series-nav__planned">{item.title}</span>
                  )}
                </span>
                <span className="series-nav__tags">
                  {item.isCurrent ? (
                    <span className="series-nav__tag series-nav__tag--current">
                      {isZh ? "当前" : "Current"}
                    </span>
                  ) : null}
                  {item.status === "draft" ? (
                    <span className="series-nav__tag series-nav__tag--draft">
                      {isZh ? "草稿" : "Draft"}
                    </span>
                  ) : null}
                  {item.planned ? (
                    <span className="series-nav__planned-note">
                      {isZh ? "待发布" : "Coming soon"}
                    </span>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ol>
      </details>
    </nav>
  );
}

export function SeriesPager({
  prev,
  next,
  prevEntry,
  nextEntry,
  seriesTitle,
  currentOrder,
  totalCount,
  lang,
}: {
  prev?: ResolvedSeriesItem;
  next?: ResolvedSeriesItem;
  prevEntry?: ResolvedSeriesItem;
  nextEntry?: ResolvedSeriesItem;
  seriesTitle?: string;
  currentOrder?: number;
  totalCount?: number;
  lang: string;
}) {
  const displayPrev = prev ?? (prevEntry?.planned ? prevEntry : undefined);
  const displayNext = next ?? (nextEntry?.planned ? nextEntry : undefined);
  const hasAnyLink = Boolean(prev?.href || next?.href);
  if (!displayPrev && !displayNext && !seriesTitle) return null;

  const isZh = lang === "zh";
  return (
    <nav
      className="series-pager not-prose"
      aria-label={isZh ? "系列上下篇" : "Series navigation"}
    >
      <div className="series-pager__grid">
        {prev?.href ? (
          <Link
            className="series-pager__link series-pager__prev"
            href={prev.href}
          >
            <small>← {isZh ? "上一篇" : "Previous"}</small>
            <span>{prev.title}</span>
          </Link>
        ) : displayPrev?.planned ? (
          <div className="series-pager__teaser series-pager__prev">
            <small>
              {isZh ? "上一篇（待发布）" : "Previous (coming soon)"}
            </small>
            <span>{displayPrev.title}</span>
          </div>
        ) : (
          <span className="series-pager__spacer" aria-hidden="true" />
        )}

        {next?.href ? (
          <Link
            className="series-pager__link series-pager__next"
            href={next.href}
          >
            <small>{isZh ? "下一篇" : "Next"} →</small>
            <span>{next.title}</span>
          </Link>
        ) : displayNext?.planned ? (
          <div className="series-pager__teaser series-pager__next">
            <small>{isZh ? "下一篇（待发布）" : "Next (coming soon)"}</small>
            <span>{displayNext.title}</span>
          </div>
        ) : (
          <span className="series-pager__spacer" aria-hidden="true" />
        )}
      </div>

      {!hasAnyLink && seriesTitle ? (
        <a className="series-pager__back" href="#series-nav">
          <span>
            {seriesTitle}
            {currentOrder && totalCount
              ? ` · ${currentOrder} / ${totalCount}`
              : ""}
          </span>
          <span className="series-pager__back-action">
            ↑ {isZh ? "返回系列目录" : "Back to series"}
          </span>
        </a>
      ) : null}
    </nav>
  );
}
