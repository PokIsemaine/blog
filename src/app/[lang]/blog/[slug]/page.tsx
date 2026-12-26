import { mdxComponents } from "@/components/blog/mdx";
import { ArticleTOC } from "@/components/blog/article-toc";
import { DocsBody, EditOnGitHub } from "fumadocs-ui/layouts/docs/page";
import Link from "@/components/blog/site-link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { readFile } from "node:fs/promises";
import { articles, findArticle } from "@/lib/articles";
import {
  resolveArticleSourcePath,
  type ArticleLang,
} from "@/lib/article-paths";
import { absolute, articleUrl } from "@/lib/site";
import { Comments } from "@/components/blog/comments";
import { collectCitationIds } from "@/lib/citations";
import { loadReferences, orderReferences } from "@/lib/references";
import { loadSeriesCatalog, resolveArticleSeries } from "@/lib/series";
import { SeriesNav, SeriesPager } from "@/components/blog/series-nav";
import {
  ArticleReferences,
  createCitation,
} from "@/components/blog/article-references";
export const dynamicParams = false;
export function generateStaticParams() {
  // Next static export requires a parameter even when the collection is empty.
  // This reserved path renders notFound(), never a placeholder article.
  return articles.length
    ? articles.map(({ lang, slug }) => ({ lang, slug }))
    : [{ lang: "en", slug: "_empty" }];
}
type Props = { params: Promise<{ lang: string; slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  const a = findArticle(lang, slug);
  if (!a) notFound();
  const languages = Object.fromEntries(
    articles
      .filter((x) => x.slug === slug)
      .map((x) => [x.lang, absolute(articleUrl(x.lang, slug))]),
  );
  return {
    title: `${a.title} | Systems Notebook`,
    description: a.description,
    robots: a.status === "draft" ? { index: false, follow: false } : undefined,
    alternates: { canonical: absolute(articleUrl(lang, slug)), languages },
  };
}
export default async function Article({ params }: Props) {
  const { lang, slug } = await params;
  const a = findArticle(lang, slug);
  if (!a) notFound();
  const other = lang === "en" ? "zh" : "en";
  const translation = findArticle(other, slug);
  const Body = a.body;
  const resolvedSource = await resolveArticleSourcePath(
    slug,
    lang as ArticleLang,
  );
  const source = await readFile(resolvedSource.path, "utf8");
  const references = orderReferences(
    await loadReferences(slug),
    collectCitationIds(source),
    `${slug}/${resolvedSource.filename}`,
  );
  const series = a.series
    ? resolveArticleSeries(a, articles, await loadSeriesCatalog())
    : undefined;
  const Cite = createCitation(references, lang);
  const footer = (
    <>
      {series ? (
        <SeriesPager prev={series.prev} next={series.next} lang={lang} />
      ) : null}
      <EditOnGitHub
        href={`https://github.com/PokIsemaine/blog/edit/main/content/blog/${slug}/${resolvedSource.filename}`}
      >
        {lang === "zh" ? "在 GitHub 上编辑" : "Edit on GitHub"}
      </EditOnGitHub>
      {a.status === "published" && <Comments articleId={slug} lang={lang} />}
    </>
  );
  return (
    <article lang={lang}>
      <Link href={`/${lang}/`}>
        ← {lang === "en" ? "All essays" : "所有文章"}
      </Link>
      <p className="eyebrow">
        {a.tags.join(" / ")} · {a.date}
      </p>
      {a.status === "draft" && (
        <p className="draft-preview">
          {lang === "zh"
            ? "草稿预览 · 尚未发布"
            : "Draft preview · Not published"}
        </p>
      )}
      <h1>{a.title}</h1>
      <p className="lead">{a.description}</p>
      <div className="language">
        {translation ? (
          <Link href={articleUrl(other, slug)}>
            {other === "zh" ? "阅读中文版" : "Read in English"} ↗
          </Link>
        ) : (
          <span>
            {lang === "en"
              ? "Chinese translation is not yet published."
              : "英文翻译尚未发布。"}
          </span>
        )}
      </div>
      {series ? <SeriesNav series={series} lang={lang} /> : null}
      <ArticleTOC
        toc={a.toc}
        lang={lang}
        references={
          references.length ? (
            <ArticleReferences references={references} lang={lang} />
          ) : undefined
        }
        footer={
          references.length ? (
            <DocsBody className="article-footer">{footer}</DocsBody>
          ) : undefined
        }
      >
        <DocsBody className="article-body">
          <Body components={{ ...mdxComponents, Cite }} />
          {!references.length && footer}
        </DocsBody>
      </ArticleTOC>
    </article>
  );
}
