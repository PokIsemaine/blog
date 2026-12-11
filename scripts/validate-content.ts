import { readdir, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { frontmatter } from "../src/lib/frontmatter";
import { articleSchema } from "../src/lib/schema";
import {
  countTldrUnits,
  extractTldrBlocks,
  TLDR_MAX_UNITS,
} from "../src/lib/tldr-length";
import { validateArticleImages } from "./article-image-policy";
import { validateAnimatedImages } from "./gif-policy";
import { validateCitations } from "./citation-policy";
import { referencesFromBibtex } from "../src/lib/references";

const workingFiles = new Set(["discussion.md", "flow.md"]);

export async function validateContent(
  root = "content/blog",
  onWarning: (message: string) => void = (message) => console.warn(message),
) {
  let count = 0;
  const seen = new Set<string>();
  for (const dir of await readdir(root, { withFileTypes: true })) {
    if (dir.name === ".gitkeep") continue;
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
    for (const file of entries) {
      if (file.name === "references.bib") {
        if (!file.isFile())
          throw new Error(`Unexpected directory: ${file.name}`);
        continue;
      }
      if (workingFiles.has(file.name)) continue;
      if (file.isDirectory() && file.name === "data") continue;
      if (file.isDirectory())
        throw new Error(`Unexpected directory: ${file.name}`);
      if (!file.name.endsWith(".mdx"))
        throw new Error(`Unexpected file: ${file.name}`);
      const path = `${root}/${dir.name}/${file.name}`;
      const source = await readFile(path, "utf8");
      const parsed = articleSchema.safeParse(frontmatter(source));
      if (!parsed.success) throw new Error(`${path}: ${parsed.error.message}`);
      const a = parsed.data,
        key = `${a.slug}/${a.lang}`;
      if (a.slug !== dir.name || file.name !== `${a.lang}.mdx`)
        throw new Error(`${path}: slug/lang must match directory/filename`);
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
      await validateAnimatedImages(source, path);
      await validateArticleImages(source, path);
      for (const id of validateCitations(
        source,
        references.map((reference) => reference.id),
        path,
      ))
        cited.add(id);
      if (seen.has(key)) throw new Error(`Duplicate ${key}`);
      seen.add(key);
      count++;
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
  console.log(`Validated ${await validateContent()} article files.`);
}
