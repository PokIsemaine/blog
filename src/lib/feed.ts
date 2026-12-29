import { articleUrl } from "./site";

export type FeedArticle = {
  slug: string;
  lang: string;
  title: string;
  description: string;
  date: string;
  status: "draft" | "published";
  tags: string[];
};

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toRfc822(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00Z`).toUTCString();
}

function absoluteWith(siteOrigin: string, basePath: string, path: string) {
  return `${siteOrigin.replace(/\/$/, "")}${basePath}${path}`;
}

/**
 * Minimal zero-dependency RSS 2.0 generator with Atom self-link.
 * Always filters strictly to published articles in the requested language so
 * drafts never leak into feeds even during development builds.
 */
export function buildRssXml({
  lang,
  articles,
  siteOrigin,
  basePath = "",
}: {
  lang: "en" | "zh";
  articles: readonly FeedArticle[];
  siteOrigin: string;
  basePath?: string;
}): string {
  const isZh = lang === "zh";
  const channelTitle = isZh ? "Systems Notebook（中文）" : "Systems Notebook";
  const channelDescription = isZh
    ? "关于数据库、基础设施与 AI 系统的技术文章与实验记录。"
    : "Technical essays, small experiments, and notes on how systems work.";
  const homeUrl = absoluteWith(siteOrigin, basePath, `/${lang}/`);
  const selfUrl = absoluteWith(siteOrigin, basePath, `/${lang}/rss.xml`);

  const published = articles
    .filter((a) => a.status === "published" && a.lang === lang)
    .sort(
      (a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug),
    );

  const itemsXml = published
    .map((article) => {
      const link = absoluteWith(
        siteOrigin,
        basePath,
        articleUrl(lang, article.slug),
      );
      const categories = article.tags
        .map((tag) => `      <category>${escapeXml(tag)}</category>`)
        .join("\n");
      return [
        "    <item>",
        `      <title>${escapeXml(article.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <pubDate>${toRfc822(article.date)}</pubDate>`,
        `      <description>${escapeXml(article.description)}</description>`,
        categories,
        "    </item>",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n");

  const lastBuild = published.length
    ? `\n    <lastBuildDate>${toRfc822(published[0].date)}</lastBuildDate>`
    : "";

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    `    <title>${escapeXml(channelTitle)}</title>`,
    `    <link>${escapeXml(homeUrl)}</link>`,
    `    <description>${escapeXml(channelDescription)}</description>`,
    `    <language>${lang === "zh" ? "zh-CN" : "en-US"}</language>${lastBuild}`,
    `    <atom:link href="${escapeXml(selfUrl)}" rel="self" type="application/rss+xml" />`,
    itemsXml,
    "  </channel>",
    "</rss>",
    "",
  ]
    .filter((line, index) => !(index === 9 && line === ""))
    .join("\n");
}
