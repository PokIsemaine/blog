import "fumadocs-ui/style.css";
import "@/app/style.css";
import "@/app/styles/typography.css";
import "@/app/styles/toc-highlights.css";
import "@/app/styles/references.css";
import "@/app/styles/series.css";
import "@/app/styles/note.css";
import "@/app/styles/mermaid.css";
import "@/app/styles/legacy-articles.css";
import { Providers, ThemeToggle } from "@/components/blog/providers";
import { Search } from "@/components/blog/search";
import {
  LanguageSwitch,
  type TranslationMap,
} from "@/components/blog/language-switch";
import Link from "@/components/blog/site-link";
import { articles } from "@/lib/articles";
import { basePath } from "@/lib/site";
import { feedUrl } from "@/lib/seo";

function buildTranslationMap(): TranslationMap {
  const map: TranslationMap = {};
  for (const article of articles) {
    const list = map[article.slug] ?? [];
    if (!list.includes(article.lang)) list.push(article.lang);
    map[article.slug] = list;
  }
  return map;
}

export function SiteShell({
  lang,
  children,
}: {
  lang: "en" | "zh";
  children: React.ReactNode;
}) {
  const translations = buildTranslationMap();
  return (
    <html lang={lang} suppressHydrationWarning>
      {/* eslint-disable-next-line @next/next/no-head-element -- Root layout emits static SVG favicon. */}
      <head>
        <link
          rel="icon"
          type="image/svg+xml"
          href={`${basePath}/favicon.svg`}
        />
      </head>
      <body>
        <Providers>
          <header className="site-header">
            <Link href={`/${lang}/`} className="brand">
              Systems / Notebook
            </Link>
            <span>
              {lang === "zh"
                ? "记录系统如何工作。"
                : "Notes on how things work."}
            </span>
            <nav>
              <Search />
              <ThemeToggle />
              <LanguageSwitch currentLang={lang} translations={translations} />
            </nav>
          </header>
          <main className="site-main">{children}</main>
          <footer className="site-footer">
            <span>Built with curiosity. Published from Git.</span>
            <a className="footer-rss" href={`${basePath}${feedUrl(lang)}`}>
              RSS
            </a>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
