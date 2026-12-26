import { access } from "node:fs/promises";
import { join } from "node:path";

export type ArticleLang = "en" | "zh";

export const canonicalArticleFilename = (lang: ArticleLang) =>
  `article-${lang}.mdx`;

export const legacyArticleFilename = (lang: ArticleLang) => `${lang}.mdx`;

export function parseArticleFilename(
  filename: string,
): { lang: ArticleLang; legacy: boolean } | null {
  const canonical = /^article-(en|zh)\.mdx$/.exec(filename);
  if (canonical) {
    return { lang: canonical[1] as ArticleLang, legacy: false };
  }
  const legacy = /^(en|zh)\.mdx$/.exec(filename);
  if (legacy) {
    return { lang: legacy[1] as ArticleLang, legacy: true };
  }
  return null;
}

/**
 * Resolve an article's MDX source file, preferring canonical article-{lang}.mdx
 * and falling back to legacy {lang}.mdx during migration.
 */
export async function resolveArticleSourcePath(
  slug: string,
  lang: ArticleLang,
  root = "content/blog",
): Promise<{ path: string; filename: string; legacy: boolean }> {
  const canonical = canonicalArticleFilename(lang);
  const canonicalPath = join(root, slug, canonical);
  try {
    await access(canonicalPath);
    return { path: canonicalPath, filename: canonical, legacy: false };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const legacy = legacyArticleFilename(lang);
  return {
    path: join(root, slug, legacy),
    filename: legacy,
    legacy: true,
  };
}

/**
 * Return candidate sibling translation paths (canonical first, legacy second)
 * for a repo-relative path like content/blog/<slug>/(article-)?(en|zh).mdx.
 */
export function siblingArticleCandidates(filePath: string): string[] {
  const match = /^(.*)\/(?:article-)?(en|zh)\.mdx$/.exec(filePath);
  if (!match) return [];
  const [, dir, lang] = match;
  const other: ArticleLang = lang === "en" ? "zh" : "en";
  return [
    `${dir}/${canonicalArticleFilename(other)}`,
    `${dir}/${legacyArticleFilename(other)}`,
  ];
}
