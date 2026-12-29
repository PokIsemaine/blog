"use client";

import { usePathname } from "next/navigation";
import Link from "./site-link";
import { basePath, articleUrl } from "@/lib/site";

export type TranslationMap = Record<string, string[]>;

/**
 * Resolve the target URL for the header language switcher.
 * On an article page, jumps directly to the matching translation if it exists;
 * otherwise falls back to the target language's index page.
 */
export function resolveLanguageSwitchHref(
  pathname: string,
  targetLang: "en" | "zh",
  translations: TranslationMap,
  prefix = "",
): string {
  const normalized =
    prefix && pathname.startsWith(prefix)
      ? pathname.slice(prefix.length) || "/"
      : pathname;
  const match = /^\/(?:en|zh)\/blog\/([^/]+)\/?$/.exec(normalized);
  if (match) {
    const slug = match[1];
    if (translations[slug]?.includes(targetLang)) {
      return articleUrl(targetLang, slug);
    }
  }
  return `/${targetLang}/`;
}

export function LanguageSwitch({
  currentLang,
  translations,
}: {
  currentLang: "en" | "zh";
  translations: TranslationMap;
}) {
  const pathname = usePathname() || `/${currentLang}/`;
  const enHref = resolveLanguageSwitchHref(
    pathname,
    "en",
    translations,
    basePath,
  );
  const zhHref = resolveLanguageSwitchHref(
    pathname,
    "zh",
    translations,
    basePath,
  );
  return (
    <>
      <Link
        href={enHref}
        aria-current={currentLang === "en" ? "true" : undefined}
        className="lang-switch-link"
      >
        English
      </Link>
      <Link
        href={zhHref}
        lang="zh"
        aria-current={currentLang === "zh" ? "true" : undefined}
        className="lang-switch-link"
      >
        中文
      </Link>
    </>
  );
}
