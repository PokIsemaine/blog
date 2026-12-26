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
  const currentNumber =
    series.currentIndex >= 0
      ? series.items[series.currentIndex].order
      : undefined;
  const countText = isZh
    ? `${currentNumber ? `第 ${currentNumber} 篇 · ` : ""}共 ${series.items.length} 篇`
    : `${currentNumber ? `Part ${currentNumber} · ` : ""}${series.items.length} parts`;

  return (
    <nav className="series-nav" aria-label={label}>
      <details className="series-nav__box" open={defaultOpen}>
        <summary className="series-nav__summary">
          <span className="series-nav__eyebrow">
            {isZh ? "系列" : "Series"}
          </span>
          <strong className="series-nav__title">{series.title}</strong>
          <span className="series-nav__count">{countText}</span>
        </summary>
        {series.description ? (
          <p className="series-nav__description">{series.description}</p>
        ) : null}
        <ol className="series-nav__list">
          {series.items.map((item) => {
            const badge = item.planned
              ? isZh
                ? "待发布"
                : "Coming soon"
              : item.status === "draft"
                ? isZh
                  ? "草稿"
                  : "Draft"
                : undefined;
            return (
              <li
                key={item.slug}
                className={`series-nav__item${item.isCurrent ? " is-current" : ""}${item.planned ? " is-planned" : ""}`}
              >
                <span className="series-nav__order" aria-hidden="true">
                  {String(item.order).padStart(2, "0")}
                </span>
                {item.href && !item.isCurrent ? (
                  <Link href={item.href}>{item.title}</Link>
                ) : item.isCurrent ? (
                  <span aria-current="page" className="series-nav__current">
                    {item.title}
                  </span>
                ) : (
                  <span className="series-nav__planned">{item.title}</span>
                )}
                {badge ? (
                  <span className="series-nav__badge">{badge}</span>
                ) : null}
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
  lang,
}: {
  prev?: ResolvedSeriesItem;
  next?: ResolvedSeriesItem;
  lang: string;
}) {
  if (!prev && !next) return null;
  const isZh = lang === "zh";
  return (
    <nav
      className="series-pager"
      aria-label={isZh ? "系列上下篇" : "Series navigation"}
    >
      {prev?.href ? (
        <Link
          className="series-pager__link series-pager__prev"
          href={prev.href}
        >
          <small>← {isZh ? "上一篇" : "Previous"}</small>
          <span>{prev.title}</span>
        </Link>
      ) : (
        <span />
      )}
      {next?.href ? (
        <Link
          className="series-pager__link series-pager__next"
          href={next.href}
        >
          <small>{isZh ? "下一篇" : "Next"} →</small>
          <span>{next.title}</span>
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
