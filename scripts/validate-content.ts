import { readdir, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { frontmatter } from "../src/lib/frontmatter";
import { parseArticleFilename } from "../src/lib/article-paths";
import { articleSchema } from "../src/lib/schema";
import { loadSeriesCatalog } from "../src/lib/series";
import {
  countTldrUnits,
  extractTldrBlocks,
  TLDR_MAX_UNITS,
} from "../src/lib/tldr-length";
import { validateArticleImages } from "./article-image-policy";
import { inspectArticleFigureMetrics } from "./figure-metrics";
import { validateAnimatedImages } from "./gif-policy";
import { validateCitations } from "./citation-policy";
import { referencesFromBibtex } from "../src/lib/references";
import { validateSkills } from "./skill-policy";
import { validateNotes } from "./note-policy";
import { inspectStructure } from "./structure-policy";

const workingFiles = new Set(["discussion.md"]);
const retiredWorkingFiles = new Set(["flow.md"]);

export async function validateContent(
  root = "content/blog",
  onWarning: (message: string) => void = (message) => console.warn(message),
) {
  let count = 0;
  const seen = new Set<string>();
  const seriesOrders = new Map<string, string>();
  const seriesCatalog = await loadSeriesCatalog(root);
  const seriesById = new Map(
    seriesCatalog.series.map((entry) => [entry.id, entry]),
  );

  for (const dir of await readdir(root, { withFileTypes: true })) {
    if (dir.name === ".gitkeep" || dir.name === "series.yaml") continue;
    if (!dir.isDirectory()) throw new Error(`Unexpected file: ${dir.name}`);
    const entries = await readdir(`${root}/${dir.name}`, {
      withFileTypes: true,
    });
    const bib = entries.find((file) => file.name === "references.bib");
    const references = bib
      ? referencesFromBibtex(
          await readFile(`${root}/${dir.name}/references.bib`, "utf8"),
          `${root}/${dir.name}/references.bib`,
        )
      : [];
    const cited = new Set<string>();
    const seenLangFiles = new Map<string, string>();
    for (const file of entries) {
      if (file.name === "references.bib") {
        if (!file.isFile())
          throw new Error(`Unexpected directory: ${file.name}`);
        continue;
      }
      if (workingFiles.has(file.name)) continue;
      if (retiredWorkingFiles.has(file.name)) {
        onWarning(
          `${dir.name}/${file.name}: flow.md is retired; keep outline/flow inside discussion.md and remove flow.md`,
        );
        continue;
      }
      if (file.isDirectory() && file.name === "data") continue;
      if (file.isDirectory() && file.name === "drafts") continue;
      if (file.isDirectory())
        throw new Error(`Unexpected directory: ${file.name}`);
      if (!file.name.endsWith(".mdx"))
        throw new Error(`Unexpected file: ${file.name}`);
      const path = `${root}/${dir.name}/${file.name}`;
      const fileInfo = parseArticleFilename(file.name);
      if (!fileInfo) {
        throw new Error(
          `${path}: expected article-<lang>.mdx (or legacy <lang>.mdx)`,
        );
      }
      const source = await readFile(path, "utf8");
      const rawFrontmatter = frontmatter(source);
      if (
        rawFrontmatter &&
        typeof rawFrontmatter === "object" &&
        "references" in rawFrontmatter
      ) {
        throw new Error(
          `${path}: frontmatter "references" is no longer supported; move entries to references.bib and cite with <Cite id="..." />`,
        );
      }
      const parsed = articleSchema.safeParse(rawFrontmatter);
      if (!parsed.success) throw new Error(`${path}: ${parsed.error.message}`);
      const a = parsed.data,
        key = `${a.slug}/${a.lang}`;
      if (a.slug !== dir.name || fileInfo.lang !== a.lang)
        throw new Error(`${path}: slug/lang must match directory/filename`);
      if (fileInfo.legacy) {
        onWarning(
          `${path}: legacy filename ${file.name} is deprecated; rename to article-${a.lang}.mdx`,
        );
      }
      const priorLangFile = seenLangFiles.get(a.lang);
      if (priorLangFile) {
        throw new Error(
          `${path}: duplicate language file for ${a.lang} (already have ${priorLangFile})`,
        );
      }
      seenLangFiles.set(a.lang, file.name);
      if (a.series) {
        const orderKey = `${a.series.id}/${a.lang}/${a.series.order}`;
        const owner = seriesOrders.get(orderKey);
        if (owner) {
          throw new Error(
            `${path}: duplicate series order ${a.series.order} in series ${JSON.stringify(a.series.id)} (${a.lang}); already used by ${owner}`,
          );
        }
        seriesOrders.set(orderKey, path);
        const decl = seriesById.get(a.series.id);
        const planned = decl?.items.find((item) => item.slug === a.slug);
        if (planned && planned.order !== a.series.order) {
          throw new Error(
            `${path}: series order ${a.series.order} does not match series.yaml order ${planned.order} for ${JSON.stringify(a.slug)}`,
          );
        }
      }
      let tldrBlocks: string[];
      try {
        tldrBlocks = extractTldrBlocks(source);
      } catch (error) {
        throw new Error(`${path}: ${(error as Error).message}`);
      }
      for (const block of tldrBlocks) {
        const units = countTldrUnits(block);
        if (units > TLDR_MAX_UNITS)
          throw new Error(
            `${path}: TLDR is ${units} semantic units; maximum is ${TLDR_MAX_UNITS}`,
          );
      }
      validateNotes(source, path);
      const structure = inspectStructure(source);
      if (structure.headings.length) {
        const [first] = structure.headings;
        throw new Error(`${path}:${first.line}: ${first.message}`);
      }
      for (const warning of structure.warnings)
        onWarning(`${path}:${warning.line}: ${warning.message}`);
      await validateAnimatedImages(source, path);
      await validateArticleImages(source, path);
      const metrics = await inspectArticleFigureMetrics(source, path);
      for (const warning of metrics.warnings) onWarning(warning);
      for (const id of validateCitations(
        source,
        references.map((reference) => reference.id),
        path,
      ))
        cited.add(id);
      if (seen.has(key)) throw new Error(`Duplicate ${key}`);
      seen.add(key);
      count++;
      if (
        a.status === "published" &&
        entries.some((e) => e.name === "drafts")
      ) {
        const left = (await readdir(`${root}/${dir.name}/drafts`)).filter(
          (name) => name.startsWith(`article-${a.lang}.`),
        );
        if (left.length)
          throw new Error(
            `${path}: remove drafts/${left[0]} before publishing`,
          );
      }
    }
    for (const reference of references)
      if (!cited.has(reference.id))
        onWarning(
          `${dir.name}/references.bib: entry ${JSON.stringify(reference.id)} is not cited in any article; keep it for future use or remove it`,
        );
  }
  return count;
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const articles = await validateContent();
  const skills = await validateSkills();
  console.log(
    `Validated ${articles} article files and ${skills.length} skills.`,
  );
}
