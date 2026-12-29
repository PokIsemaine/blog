import { articles } from "@/lib/articles";
import { buildRssXml } from "@/lib/feed";
import { basePath, siteOrigin } from "@/lib/site";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return [{ lang: "en" }, { lang: "zh" }];
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ lang: string }> },
) {
  const { lang } = await params;
  const resolvedLang = lang === "zh" ? "zh" : "en";
  const xml = buildRssXml({
    lang: resolvedLang,
    articles,
    siteOrigin,
    basePath,
  });
  return new Response(xml, {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
}
