import { readdir, appendFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { loadReferences } from "../src/lib/references";

export type LinkCheckStatus = "ok" | "warn" | "broken";

export type LinkCheckResult = {
  url: string;
  sources: string[];
  status: LinkCheckStatus;
  httpStatus?: number;
  error?: string;
};

export function classifyHttpStatus(status: number): LinkCheckStatus {
  if (status >= 200 && status < 400) return "ok";
  if (status === 404 || status === 410) return "broken";
  return "warn";
}

export async function checkSingleUrl(
  url: string,
  sources: string[],
  fetchImpl: typeof fetch = fetch,
  timeoutMs = 15000,
): Promise<LinkCheckResult> {
  const headers = {
    "User-Agent":
      "PokIsemaineBlogLinkCheck/1.0 (+https://github.com/PokIsemaine/blog)",
  };
  for (const method of ["HEAD", "GET"] as const) {
    try {
      const response = await fetchImpl(url, {
        method,
        redirect: "follow",
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (
        method === "HEAD" &&
        (response.status === 403 ||
          response.status === 405 ||
          response.status === 501)
      ) {
        continue;
      }
      return {
        url,
        sources,
        status: classifyHttpStatus(response.status),
        httpStatus: response.status,
      };
    } catch (error) {
      if (method === "HEAD") continue;
      return {
        url,
        sources,
        status: "broken",
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
  return { url, sources, status: "warn", error: "HEAD/GET fell through" };
}

export async function collectBibliographyUrls(
  root = "content/blog",
): Promise<Map<string, string[]>> {
  const map = new Map<string, string[]>();
  for (const entry of await readdir(root, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const refs = await loadReferences(entry.name, root);
    const label = `${entry.name}/references.bib`;
    for (const ref of refs) {
      const list = map.get(ref.url) ?? [];
      if (!list.includes(label)) list.push(label);
      map.set(ref.url, list);
    }
  }
  return map;
}

export function formatLinkReport(results: LinkCheckResult[]): string {
  const ok = results.filter((r) => r.status === "ok").length;
  const warn = results.filter((r) => r.status === "warn");
  const broken = results.filter((r) => r.status === "broken");
  const lines = [
    "## External Link Check",
    "",
    `- Total checked: ${results.length}`,
    `- OK: ${ok}`,
    `- Warnings (403/429/5xx): ${warn.length}`,
    `- Broken (404/410/network): ${broken.length}`,
  ];
  if (broken.length) {
    lines.push("", "### Broken links", "");
    for (const item of broken) {
      lines.push(
        `- \`${item.httpStatus ?? item.error ?? "error"}\` ${item.url} (${item.sources.join(", ")})`,
      );
    }
  }
  if (warn.length) {
    lines.push("", "### Warnings", "");
    for (const item of warn) {
      lines.push(
        `- \`${item.httpStatus ?? item.error ?? "warn"}\` ${item.url} (${item.sources.join(", ")})`,
      );
    }
  }
  return lines.join("\n") + "\n";
}

async function run() {
  const failOnBroken = process.argv.includes("--fail-on-broken");
  const urls = await collectBibliographyUrls();
  const entries = [...urls.entries()];
  const results: LinkCheckResult[] = [];
  const concurrency = 5;
  let cursor = 0;

  async function worker() {
    while (cursor < entries.length) {
      const idx = cursor++;
      const [url, sources] = entries[idx];
      results[idx] = await checkSingleUrl(url, sources);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(concurrency, entries.length) }, () =>
      worker(),
    ),
  );

  const report = formatLinkReport(results);
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) {
    await appendFile(process.env.GITHUB_STEP_SUMMARY, report);
  }
  if (failOnBroken && results.some((r) => r.status === "broken")) {
    process.exitCode = 1;
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  await run();
}
