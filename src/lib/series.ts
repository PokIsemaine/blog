import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import {
  seriesCatalogSchema,
  type SeriesCatalog,
  type SeriesRef,
} from "./schema";
import { articleUrl } from "./site";

export type SeriesArticleLike = {
  slug: string;
  lang: string;
  title: string;
  status: "draft" | "published";
  series?: SeriesRef;
};

export type ResolvedSeriesItem = {
  slug: string;
  order: number;
  title: string;
  href?: string;
  status?: "draft" | "published";
  isCurrent: boolean;
  planned: boolean;
};

export type ResolvedSeries = {
  id: string;
  title: string;
  description?: string;
  items: ResolvedSeriesItem[];
  currentIndex: number;
  publishedCount: number;
  prev?: ResolvedSeriesItem;
  next?: ResolvedSeriesItem;
  prevEntry?: ResolvedSeriesItem;
  nextEntry?: ResolvedSeriesItem;
};

export type SeriesBadge = {
  id: string;
  title: string;
  order: number;
  total?: number;
};

/** Resolve lightweight series label metadata for homepage article cards. */
export function resolveSeriesBadge(
  article: Pick<SeriesArticleLike, "lang" | "series">,
  catalog: SeriesCatalog = { series: [] },
): SeriesBadge | undefined {
  if (!article.series) return undefined;
  const decl = catalog.series.find((entry) => entry.id === article.series?.id);
  return {
    id: article.series.id,
    title: pickLocalized(decl?.title, article.lang) ?? article.series.id,
    order: article.series.order,
    total: decl?.items.length ? decl.items.length : undefined,
  };
}

function pickLocalized(
  text: { zh?: string; en?: string } | undefined,
  lang: string,
): string | undefined {
  if (!text) return undefined;
  const preferred = lang === "zh" ? text.zh : text.en;
  const fallback = lang === "zh" ? text.en : text.zh;
  return preferred ?? fallback;
}

export function parseSeriesCatalog(
  source: string,
  location = "content/blog/series.yaml",
): SeriesCatalog {
  const raw = parse(source);
  const parsed = seriesCatalogSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    throw new Error(
      `${location}: ${parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; ")}`,
    );
  }
  const seenSeries = new Set<string>();
  for (const decl of parsed.data.series) {
    if (seenSeries.has(decl.id)) {
      throw new Error(
        `${location}: duplicate series id ${JSON.stringify(decl.id)}`,
      );
    }
    seenSeries.add(decl.id);
    const seenSlugs = new Set<string>();
    const seenOrders = new Set<number>();
    for (const item of decl.items) {
      if (seenSlugs.has(item.slug)) {
        throw new Error(
          `${location}: series ${JSON.stringify(decl.id)} has duplicate slug ${JSON.stringify(item.slug)}`,
        );
      }
      if (seenOrders.has(item.order)) {
        throw new Error(
          `${location}: series ${JSON.stringify(decl.id)} has duplicate order ${item.order}`,
        );
      }
      seenSlugs.add(item.slug);
      seenOrders.add(item.order);
    }
  }
  return parsed.data;
}

/** Load optional content/blog/series.yaml; missing file means no declarations. */
export async function loadSeriesCatalog(
  root = "content/blog",
): Promise<SeriesCatalog> {
  const path = join(root, "series.yaml");
  let source: string;
  try {
    source = await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return { series: [] };
    }
    throw error;
  }
  return parseSeriesCatalog(source, path);
}

/**
 * Merge visible articles sharing (lang, series.id) with optional planned entries
 * from series.yaml. Links only point to visible articles in the same language.
 */
export function resolveArticleSeries(
  article: SeriesArticleLike,
  visibleArticles: SeriesArticleLike[],
  catalog: SeriesCatalog = { series: [] },
): ResolvedSeries | undefined {
  if (!article.series) return undefined;
  const seriesId = article.series.id;
  const decl = catalog.series.find((entry) => entry.id === seriesId);
  const bySlug = new Map<string, ResolvedSeriesItem>();

  for (const candidate of visibleArticles) {
    if (candidate.lang !== article.lang || candidate.series?.id !== seriesId) {
      continue;
    }
    bySlug.set(candidate.slug, {
      slug: candidate.slug,
      order: candidate.series.order,
      title: candidate.title,
      href: articleUrl(candidate.lang, candidate.slug),
      status: candidate.status,
      isCurrent: candidate.slug === article.slug,
      planned: false,
    });
  }

  if (decl) {
    for (const planned of decl.items) {
      if (bySlug.has(planned.slug)) continue;
      bySlug.set(planned.slug, {
        slug: planned.slug,
        order: planned.order,
        title: pickLocalized(planned.title, article.lang) ?? planned.slug,
        isCurrent: planned.slug === article.slug,
        planned: true,
      });
    }
  }

  const items = [...bySlug.values()].sort(
    (a, b) => a.order - b.order || a.slug.localeCompare(b.slug),
  );
  const currentIndex = items.findIndex((item) => item.slug === article.slug);
  const publishedCount = items.filter(
    (item) => !item.planned && item.status === "published",
  ).length;
  const prevEntry = currentIndex > 0 ? items[currentIndex - 1] : undefined;
  const nextEntry =
    currentIndex >= 0 && currentIndex < items.length - 1
      ? items[currentIndex + 1]
      : undefined;

  let prev: ResolvedSeriesItem | undefined;
  for (let i = currentIndex - 1; i >= 0; i--) {
    if (items[i].href) {
      prev = items[i];
      break;
    }
  }
  let next: ResolvedSeriesItem | undefined;
  if (currentIndex >= 0) {
    for (let i = currentIndex + 1; i < items.length; i++) {
      if (items[i].href) {
        next = items[i];
        break;
      }
    }
  }

  return {
    id: seriesId,
    title: pickLocalized(decl?.title, article.lang) ?? seriesId,
    description: pickLocalized(decl?.description, article.lang),
    items,
    currentIndex,
    publishedCount,
    prev,
    next,
    prevEntry,
    nextEntry,
  };
}
