import type { ArticleType } from "./schema";

const CJK_CHARS_PER_MINUTE = 350;
const LATIN_WORDS_PER_MINUTE = 220;
const CODE_WORDS_PER_MINUTE = 100;

export type ReadingTimeEstimate = {
  minutes: number;
  cjkChars: number;
  latinWords: number;
};

/**
 * Estimate reading time from raw MDX source. Strips frontmatter, imports,
 * JSX tags, comments, and Mermaid blocks; counts non-Mermaid code words at a
 * slower pace than prose.
 */
export function estimateReadingTime(mdxSource: string): ReadingTimeEstimate {
  let body = mdxSource.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "");
  body = body.replace(/\{\/\*[\s\S]*?\*\/\}/g, " ");
  body = body.replace(/^(?:import|export)\s+.*$/gm, " ");

  let codeWords = 0;
  body = body.replace(
    /^[ \t]*(`{3,}|~{3,})([^\n]*)\r?\n([\s\S]*?)^[ \t]*\1[ \t]*$/gm,
    (_, _fence: string, info: string, content: string) => {
      const lang = info.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
      if (lang !== "mermaid") {
        codeWords += (content.match(/[A-Za-z0-9_]+/g) ?? []).length;
      }
      return " ";
    },
  );

  body = body
    .replace(/<[^>]+>/g, " ")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_~|=-]+/g, " ");

  const cjkChars = (body.match(/[\u3400-\u9FFF\uF900-\uFAFF]/g) ?? []).length;
  const withoutCjk = body.replace(/[\u3400-\u9FFF\uF900-\uFAFF]/g, " ");
  const latinWords = (
    withoutCjk.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) ?? []
  ).length;

  const totalMinutes =
    cjkChars / CJK_CHARS_PER_MINUTE +
    latinWords / LATIN_WORDS_PER_MINUTE +
    codeWords / CODE_WORDS_PER_MINUTE;

  return {
    minutes: Math.max(1, Math.round(totalMinutes)),
    cjkChars,
    latinWords,
  };
}

export function formatReadingTime(minutes: number, lang: string): string {
  return lang === "zh" ? `预计阅读 ${minutes} 分钟` : `${minutes} min read`;
}

const ARTICLE_TYPE_LABELS: Record<ArticleType, { zh: string; en: string }> = {
  argument: { zh: "观点论证", en: "Argument" },
  practice: { zh: "工程实践", en: "Practice" },
  tutorial: { zh: "方法论教程", en: "Tutorial" },
};

export function formatArticleType(type: ArticleType, lang: string): string {
  return ARTICLE_TYPE_LABELS[type][lang === "zh" ? "zh" : "en"];
}
