import type { ArticleReference } from "./schema";

export type SourceKind =
  "github" | "arxiv" | "paper" | "docs" | "video" | "web";

const GITHUB_HOSTS = new Set([
  "github.com",
  "gist.github.com",
  "raw.githubusercontent.com",
]);

const ARXIV_HOSTS = new Set(["arxiv.org", "export.arxiv.org"]);

const PAPER_HOSTS = new Set([
  "doi.org",
  "dx.doi.org",
  "dl.acm.org",
  "ieeexplore.ieee.org",
  "usenix.org",
  "www.usenix.org",
  "openreview.net",
  "proceedings.neurips.cc",
  "aclanthology.org",
  "scholar.google.com",
]);

const VIDEO_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "youtu.be",
  "bilibili.com",
  "www.bilibili.com",
  "vimeo.com",
]);

const DOCS_HOSTS = new Set([
  "kubernetes.io",
  "w3.org",
  "www.w3.org",
  "w3c.github.io",
  "drafts.csswg.org",
  "rfc-editor.org",
  "www.rfc-editor.org",
  "datatracker.ietf.org",
]);

const DOCS_HOST_PREFIXES = ["docs.", "developer.", "learn."];
const DOCS_PATH_PATTERN = /\/(?:docs?|spec|guide|manual)(?:\/|$)/i;
const PAPER_TYPES = new Set(["article", "inproceedings", "incollection"]);

/** Derive a display icon category from a reference's URL host, DOI, and BibTeX type. */
export function detectSourceKind(
  reference: Pick<ArticleReference, "url" | "doi" | "type">,
): SourceKind {
  let host = "";
  let pathname = "";
  try {
    const parsed = new URL(reference.url);
    host = parsed.hostname.toLowerCase();
    pathname = parsed.pathname;
  } catch {
    host = "";
    pathname = "";
  }

  if (GITHUB_HOSTS.has(host)) return "github";
  if (ARXIV_HOSTS.has(host)) return "arxiv";
  if (reference.doi || PAPER_HOSTS.has(host)) return "paper";
  if (VIDEO_HOSTS.has(host)) return "video";
  if (
    DOCS_HOSTS.has(host) ||
    DOCS_HOST_PREFIXES.some((prefix) => host.startsWith(prefix)) ||
    DOCS_PATH_PATTERN.test(pathname)
  ) {
    return "docs";
  }
  if (reference.type && PAPER_TYPES.has(reference.type.toLowerCase())) {
    return "paper";
  }
  return "web";
}

export function sourceKindLabel(kind: SourceKind, lang: string): string {
  const isZh = lang === "zh";
  switch (kind) {
    case "github":
      return isZh ? "GitHub 仓库或源码" : "GitHub source";
    case "arxiv":
      return isZh ? "arXiv 预印本" : "arXiv preprint";
    case "paper":
      return isZh ? "学术论文" : "Paper";
    case "docs":
      return isZh ? "官方文档或规范" : "Official docs";
    case "video":
      return isZh ? "视频" : "Video";
    case "web":
      return isZh ? "网页链接" : "Web link";
  }
}
