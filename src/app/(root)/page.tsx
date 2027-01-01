import Link from "@/components/blog/site-link";
import { articles } from "@/lib/articles";
import { basePath } from "@/lib/site";

export default function Home() {
  // Without published English articles, sending anyone to /en/ shows nothing.
  const hasEnglish = articles.some(
    (a) => a.lang === "en" && a.status === "published",
  );
  const zh = `${basePath}/zh/`;
  const redirect = hasEnglish
    ? `var l=(navigator.languages||[navigator.language]).find(function(x){return /^(zh|en)\\b/i.test(x)});location.replace(/^zh/i.test(l||"")?${JSON.stringify(zh)}:${JSON.stringify(`${basePath}/en/`)})`
    : `location.replace(${JSON.stringify(zh)})`;
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: redirect }} />
      <noscript>
        <meta httpEquiv="refresh" content={`0;url=${zh}`} />
      </noscript>
      <h1 className="page-title">PokIsemaine&apos;s Blog</h1>
      <Link href="/zh/">进入博客 →</Link> · <Link href="/en/">English →</Link>
    </>
  );
}
