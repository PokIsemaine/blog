import Link from "@/components/blog/site-link";
import { notFound } from "next/navigation";
import { articles } from "@/lib/articles";
import { articleUrl } from "@/lib/site";
import { loadSeriesCatalog, resolveSeriesBadge } from "@/lib/series";
import { siteMetadata } from "@/lib/seo";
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

  return (
    <section lang={lang}>
      <p className="eyebrow">FIELD NOTES · DATABASES &amp; INFRASTRUCTURE</p>
      <h1 className="page-title">
        {lang === "en" ? "Understand the machinery." : "理解系统背后的机制。"}
      </h1>
      <p className="lead">
        {lang === "en"
          ? "Technical essays, small experiments, and ideas you can take apart."
          : "技术文章、交互实验，以及可以拆解的想法。"}
      </p>
      {items.length === 0 ? (
        <p>
          {lang === "en"
            ? "No articles published yet."
            : "\u6682\u65e0\u5df2\u53d1\u5e03\u6587\u7ae0\u3002"}
        </p>
      ) : (
        <ArticleList items={items} lang={lang} />
      )}
      <p className="index-lang-switch">
        {lang === "zh" ? "切换语言：" : "Looking for another language?"}{" "}
        <Link href={lang === "en" ? "/zh/" : "/en/"}>
          {lang === "zh" ? "浏览英文文章 →" : "浏览中文文章 →"}
        </Link>
      </p>
    </section>
  );
}
