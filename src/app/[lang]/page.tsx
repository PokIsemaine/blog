import { notFound } from "next/navigation";
import { articles } from "@/lib/articles";
import { articleUrl } from "@/lib/site";
import { loadSeriesCatalog, resolveSeriesBadge } from "@/lib/series";
import { siteMetadata } from "@/lib/seo";
import Link from "@/components/blog/site-link";
import {
  ArticleList,
  type ArticleCardItem,
} from "@/components/blog/article-list";

export const dynamicParams = false;

export function generateStaticParams() {
  return [{ lang: "en" }, { lang: "zh" }];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  return siteMetadata(lang === "zh" ? "zh" : "en");
}

export default async function Index({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (lang !== "en" && lang !== "zh") notFound();
  const catalog = await loadSeriesCatalog();
  const items: ArticleCardItem[] = articles
    .filter((a) => a.lang === lang)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((a) => ({
      slug: a.slug,
      title: a.title,
      description: a.description,
      date: a.date,
      tags: a.tags,
      status: a.status,
      type: a.type,
      href: articleUrl(lang, a.slug),
      series: resolveSeriesBadge(a, catalog),
    }));

  const tags = Array.from(new Set(items.flatMap((item) => item.tags))).sort(
    (a, b) => a.localeCompare(b, lang),
  );

  return (
    <section lang={lang}>
      <h1 className="home-intro">{lang === "en" ? "Articles" : "文章"}</h1>
      {items.length === 0 ? (
        <p>
          {lang === "en" ? (
            <>
              No English articles yet.{" "}
              <Link href="/zh/">Read the Chinese articles →</Link>
            </>
          ) : (
            "暂无已发布文章。"
          )}
        </p>
      ) : (
        <ArticleList items={items} tags={tags} lang={lang} />
      )}
    </section>
  );
}
