import { access, readFile } from "node:fs/promises";
import { join } from "node:path";

export type ArticleImageRef = {
  src: string;
  alt: string;
  form: "markdown" | "html";
};

function attribute(tag: string, name: string) {
  const match = new RegExp(
    String.raw`(?:^|\s)${name}=(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})`,
  ).exec(tag);
  const value = match?.[1] ?? match?.[2] ?? match?.[3];
  return value?.replace(/^(["'])(.*)\1$/, "$2");
}

function withoutCodeAndComments(source: string) {
  return source
    .replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/`[^`\n]*`/g, "");
}

export function extractArticleImages(source: string): ArticleImageRef[] {
  const visible = withoutCodeAndComments(source);
  const refs: ArticleImageRef[] = [];

  for (const match of visible.matchAll(
    /!\[([^\]]*)\]\(\s*(?:<([^>\s]+)>|([^\s)]+))(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g,
  )) {
    refs.push({
      src: match[2] ?? match[3],
      alt: match[1],
      form: "markdown",
    });
  }

  for (const match of visible.matchAll(/<(?:img|ArticleImage)\b[^>]*>/gi)) {
    const src = attribute(match[0], "src");
    if (src) {
      refs.push({
        src,
        alt: attribute(match[0], "alt") ?? "",
        form: "html",
      });
    }
  }

  return refs;
}

function localAssetPath(publicRoot: string, url: string, article: string) {
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(url)) {
    throw new Error(
      `${article}: image ${JSON.stringify(url)} is not a repository asset; copy it under public/blog-assets/<slug>/ and reference it with a root-relative path`,
    );
  }
  if (!url.startsWith("/")) {
    throw new Error(
      `${article}: image paths must be root-relative, received ${JSON.stringify(url)}`,
    );
  }

  let pathname: string;
  try {
    pathname = decodeURIComponent(url.split(/[?#]/, 1)[0]);
  } catch {
    throw new Error(`${article}: invalid image path ${JSON.stringify(url)}`);
  }
  if (
    !pathname ||
    pathname.includes("\0") ||
    pathname.includes("\\") ||
    pathname.split("/").includes("..")
  ) {
    throw new Error(`${article}: invalid image path ${JSON.stringify(url)}`);
  }

  return join(publicRoot, pathname);
}

export async function validateArticleImages(
  source: string,
  article: string,
  publicRoot = "public",
) {
  const refs = extractArticleImages(source);
  for (const ref of refs) {
    const path = localAssetPath(publicRoot, ref.src, article);
    try {
      await access(path);
    } catch {
      throw new Error(
        `${article}: image ${JSON.stringify(ref.src)} was not found under public/`,
      );
    }
    if (!(await readFile(path)).length) {
      throw new Error(`${article}: image ${JSON.stringify(ref.src)} is empty`);
    }
  }
  return refs;
}
