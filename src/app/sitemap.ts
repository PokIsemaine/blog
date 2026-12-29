import type { MetadataRoute } from "next";
import { articles } from "@/lib/articles";
import { absolute, articleUrl } from "@/lib/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const published = articles.filter((a) => a.status === "published");
  const entries: MetadataRoute.Sitemap = [
    {
      url: absolute("/en/"),
      alternates: {
        languages: { en: absolute("/en/"), zh: absolute("/zh/") },
      },
    },
    {
      url: absolute("/zh/"),
      alternates: {
        languages: { en: absolute("/en/"), zh: absolute("/zh/") },
      },
    },
  ];

  for (const article of published) {
    const languages = Object.fromEntries(
      published
        .filter((x) => x.slug === article.slug)
        .map((x) => [x.lang, absolute(articleUrl(x.lang, article.slug))]),
    );
    entries.push({
      url: absolute(articleUrl(article.lang, article.slug)),
      lastModified: `${article.date}T00:00:00Z`,
      alternates: Object.keys(languages).length > 1 ? { languages } : undefined,
    });
  }

  return entries;
}
