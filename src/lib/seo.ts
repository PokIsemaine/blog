import type { Metadata } from "next";
import { absolute, articleUrl } from "./site";

export const SITE_NAME = "PokIsemaine's Blog";

export function feedUrl(lang: string): string {
  return `/${lang}/rss.xml`;
}

export function feedAlternates(lang: string): Record<string, string> {
  return {
    "application/rss+xml": absolute(feedUrl(lang)),
  };
}

export function siteMetadata(lang: "en" | "zh"): Metadata {
  const isZh = lang === "zh";
  const title = isZh ? `${SITE_NAME}（中文）` : SITE_NAME;
  const description = isZh
    ? "技术文章、交互实验，以及可以拆解的想法。"
    : "Technical essays, small experiments, and ideas you can take apart.";
  const url = absolute(`/${lang}/`);
  return {
    title,
    description,
    alternates: {
      canonical: url,
      languages: { en: absolute("/en/"), zh: absolute("/zh/") },
      types: feedAlternates(lang),
    },
    openGraph: {
      type: "website",
      title,
      description,
      url,
      siteName: SITE_NAME,
      locale: isZh ? "zh_CN" : "en_US",
    },
    twitter: {
      card: "summary",
      title,
      description,
    },
  };
}

export function articleMetadata(
  article: {
    slug: string;
    title: string;
    description: string;
    date: string;
    status: "draft" | "published";
    tags: string[];
  },
  lang: string,
  languages: Record<string, string>,
): Metadata {
  const url = absolute(articleUrl(lang, article.slug));
  return {
    title: `${article.title} | ${SITE_NAME}`,
    description: article.description,
    robots:
      article.status === "draft" ? { index: false, follow: false } : undefined,
    alternates: {
      canonical: url,
      languages,
      types: feedAlternates(lang),
    },
    openGraph: {
      type: "article",
      title: article.title,
      description: article.description,
      url,
      siteName: SITE_NAME,
      locale: lang === "zh" ? "zh_CN" : "en_US",
      publishedTime: `${article.date}T00:00:00Z`,
      tags: article.tags,
    },
    twitter: {
      card: "summary",
      title: article.title,
      description: article.description,
    },
  };
}
