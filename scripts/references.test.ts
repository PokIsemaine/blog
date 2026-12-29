import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseBibtex } from "../src/lib/bibtex";
import { collectCitationIds } from "../src/lib/citations";
import {
  formatReferenceMeta,
  orderReferences,
  referencesFromBibtex,
  unescapeLatex,
} from "../src/lib/references";
import { detectSourceKind } from "../src/lib/source-kind";
import { articleSchema, referenceSchema } from "../src/lib/schema";
import { validateContent } from "./validate-content";

const article = {
  title: "References",
  description: "An article with explicit sources.",
  type: "argument",
  slug: "references-test",
  lang: "en",
  status: "draft",
  date: "2026-12-04",
};

const bib = `% Shared bibliography
@string{ignored = "value"}

@article{paper,
  title = {A {Nested} Paper},
  author = {A. Author and B. Author},
  year = {2024},
  url = {https://example.org/paper},
  journal = {Journal of Examples},
  doi = {https://doi.org/10.1000/paper},
  urldate = {2026-12-04},
}

@misc{other,
  title = {Other Source},
  url = {https://example.org/other},
}
`;

const references = () => referencesFromBibtex(bib, "references.bib");

test("BibTeX entries map to display references", () => {
  assert.deepEqual(references(), [
    {
      id: "paper",
      title: "A Nested Paper",
      url: "https://example.org/paper",
      authors: "A. Author, B. Author",
      year: 2024,
      version: undefined,
      venue: "Journal of Examples",
      doi: "10.1000/paper",
      accessed: "2026-12-04",
      type: "article",
    },
    {
      id: "other",
      title: "Other Source",
      url: "https://example.org/other",
      authors: undefined,
      year: undefined,
      version: undefined,
      venue: undefined,
      doi: undefined,
      accessed: undefined,
      type: "misc",
    },
  ]);
});

test("BibTeX parser handles comments, quoted values, nesting and concatenation", () => {
  const entries = parseBibtex(`
@comment{<Cite id="ignored" />}
@article(key,
  title = "A {Nested} Title",
  author = {A. Author},
  note = {left} # { right},
)
`);
  assert.deepEqual(
    entries.map((entry) => entry.key),
    ["key"],
  );
  assert.equal(entries[0].fields.title, "A {Nested} Title");
  assert.equal(entries[0].fields.note, "left right");
  assert.throws(() => parseBibtex("@article{a, title={x}"), /unterminated/);
  assert.throws(
    () => parseBibtex("@article{a, title={x}, title={y}}"),
    /repeated/,
  );
});

test("bibliography entries require unique keys, titles and HTTP(S) URLs", () => {
  for (const source of [
    bib + "@misc{paper, title={Duplicate}, url={https://example.org/dup}}",
    "@article{paper, url={https://example.org/paper}}",
    "@article{paper, title={Paper}}",
    "@article{paper, title={Paper}, url={javascript:alert(1)}}",
    "@article{paper, title={Paper}, url={/relative}}",
    `@article{paper, title={Paper}, url={https://user:${["pass", "word"].join("")}@example.org/paper}}`,
    "@article{has space, title={Paper}, url={https://example.org/paper}}",
  ])
    assert.throws(() => referencesFromBibtex(source, "references.bib"));
  const reference = {
    id: "paper",
    title: "A paper",
    url: "https://example.org/paper",
  };
  assert.equal(referenceSchema.safeParse(reference).success, true);
  assert.deepEqual(articleSchema.parse(article).tags, []);
});

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "article-references-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const directory = join(root, article.slug);
  await mkdir(directory);
  return {
    root,
    async write(body: string, options: { bib?: string; lang?: string } = {}) {
      const { bib: source = bib, lang = "en" } = options;
      await writeFile(
        join(directory, `article-${lang}.mdx`),
        `---
title: References
description: An article with explicit sources.
type: argument
slug: references-test
lang: ${lang}
status: draft
date: 2026-12-04
---

${body}
`,
      );
      await writeFile(join(directory, "references.bib"), source);
    },
  };
}

test("content validation rejects missing or nonliteral citation IDs", async (t) => {
  const f = await fixture(t);
  for (const body of [
    'A claim.<Cite id="missing" />',
    "<Cite />",
    "<Cite id={sourceId} />",
    "<Cite {...props} />",
    '    <Cite id="indented-live-jsx" />',
  ])
    await assert.rejects(async () => {
      await f.write(body);
      await validateContent(f.root, () => {});
    }, /citation|Cite/i);
});

test("repeated citations work and code or comments are not live citations", async (t) => {
  const f = await fixture(t);
  await f.write(`A claim.<Cite id="paper" /> Repeated.<Cite id="paper" />

\`<Cite id="inline-example" />\`

~~~mdx
<Cite id="fenced-example" />
~~~

{/* <Cite id="comment-example" /> */}
`);
  assert.equal(await validateContent(f.root, () => {}), 1);
});

test("citations inside JavaScript expressions cannot bypass static validation", async (t) => {
  const f = await fixture(t);
  for (const body of [
    'Claim.{true && <Cite id="missing" />}',
    '{<Cite id="missing" />}',
    "Claim.{true && <Cite id={sourceId} />}",
    '{<Cite id="paper" />}',
    '<Callout title={<Cite id="missing" />}>A claim.</Callout>',
    'export const Example = () => <Cite id="missing" />',
  ])
    await assert.rejects(async () => {
      await f.write(body);
      await validateContent(f.root, () => {});
    }, /Cite.*expressions/i);
});

test("first-use order drives numbering and repeated citations reuse it", () => {
  const source =
    'One.<Cite id="other" /> Two.<Cite id="paper" /> Three.<Cite id="other" />';
  assert.deepEqual(collectCitationIds(source), ["other", "paper"]);
  const ordered = orderReferences(references(), collectCitationIds(source));
  assert.deepEqual(
    ordered.map((reference) => reference.id),
    ["other", "paper"],
  );
  assert.throws(
    () => orderReferences(references(), ["missing"]),
    /undefined citation/,
  );
});

test("uncited bibliography entries warn but do not fail validation", async (t) => {
  const f = await fixture(t);
  await f.write('A claim.<Cite id="paper" />');
  const warnings: string[] = [];
  assert.equal(
    await validateContent(f.root, (message) => warnings.push(message)),
    1,
  );
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /references\.bib.*"other".*not cited/);
});

test("entries cited by either language are not reported as uncited", async (t) => {
  const f = await fixture(t);
  await f.write('A claim.<Cite id="paper" />', { lang: "en" });
  await f.write('另一个主张。<Cite id="other" />', { lang: "zh" });
  const warnings: string[] = [];
  assert.equal(
    await validateContent(f.root, (message) => warnings.push(message)),
    2,
  );
  assert.deepEqual(warnings, []);
});

test("rendered citations share stable numbers and target the one bibliography", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { ArticleReferences, createCitation } =
    await import("../src/components/blog/article-references");
  const ordered = references();
  const Cite = createCitation(ordered, "zh");
  const html = renderToStaticMarkup(
    createElement(
      "div",
      null,
      createElement(Cite, { id: "other" }),
      createElement(Cite, { id: "paper" }),
      createElement(Cite, { id: "other" }),
      createElement(ArticleReferences, { references: ordered, lang: "zh" }),
    ),
  );
  assert.equal((html.match(/href="#article-ref-other"/g) ?? []).length, 2);
  assert.equal((html.match(/id="article-ref-other"/g) ?? []).length, 1);
  assert.match(html, /\[2\]/);
  assert.match(html, /参考文献/);
  assert.match(html, /A\. Author, B\. Author · Journal of Examples · 2024/);
  assert.match(html, /href="https:\/\/doi\.org\/10\.1000\/paper"/);
  assert.match(html, /href="https:\/\/example.org\/paper"/);
  const { evaluate } = await import("@mdx-js/mdx");
  const runtime = await import("react/jsx-runtime");
  const { default: Body } = await evaluate(
    'A compiled MDX claim.<Cite id="paper" />',
    runtime,
  );
  assert.match(
    renderToStaticMarkup(createElement(Body, { components: { Cite } })),
    /href="#article-ref-paper"/,
  );
  assert.equal(
    renderToStaticMarkup(
      createElement(ArticleReferences, { references: [], lang: "en" }),
    ),
    "",
  );
  assert.throws(
    () => renderToStaticMarkup(createElement(Cite, { id: "missing" })),
    /undefined citation/,
  );
});

test("unescapeLatex decodes common LaTeX escapes and dashes without touching braces inside escapes", () => {
  assert.equal(unescapeLatex("nvmlUtilization\\_t"), "nvmlUtilization_t");
  assert.equal(unescapeLatex("A \\& B 50\\% \\$1 \\#2"), "A & B 50% $1 #2");
  assert.equal(unescapeLatex("Map \\{a, b\\} {Grouped}"), "Map {a, b} Grouped");
  assert.equal(unescapeLatex("2020--2026 and a---b"), "2020–2026 and a—b");
  assert.equal(unescapeLatex("foo~bar"), "foo\u00A0bar");
  assert.equal(
    unescapeLatex("\\textasciitilde/a \\textbackslash b"),
    "~/a \\ b",
  );

  const parsed = referencesFromBibtex(
    `@misc{escaped,
  title = {nvmlUtilization\\_t \\& 50\\% -- overview},
  url = {https://github.com/org/repo/blob/main/a_b},
  howpublished = {release v0.0.15},
  version = {v0.0.15},
}`,
    "references.bib",
  );
  assert.equal(parsed[0].title, "nvmlUtilization_t & 50% – overview");
  assert.equal(parsed[0].url, "https://github.com/org/repo/blob/main/a_b");
  assert.equal(parsed[0].venue, "release v0.0.15");
  assert.equal(parsed[0].version, "v0.0.15");
});

test("formatReferenceMeta deduplicates version already contained in venue", () => {
  assert.equal(
    formatReferenceMeta({
      authors: "NVIDIA",
      venue: "release v0.0.15",
      year: 2026,
      version: "v0.0.15",
    }),
    "NVIDIA · release v0.0.15 · 2026",
  );
  assert.equal(
    formatReferenceMeta({
      authors: "NVIDIA",
      venue: "Release V0.0.15",
      year: undefined,
      version: "v0.0.15",
    }),
    "NVIDIA · Release V0.0.15",
  );
  assert.equal(
    formatReferenceMeta({
      authors: "Kubernetes",
      venue: "Official Docs",
      year: 2026,
      version: "v1.38.0",
    }),
    "Kubernetes · Official Docs · 2026 · v1.38.0",
  );
});

test("detectSourceKind classifies reference sources and ArticleReferences renders inline icons", async () => {
  assert.equal(
    detectSourceKind({ url: "https://github.com/volcano-sh/volcano" }),
    "github",
  );
  assert.equal(
    detectSourceKind({ url: "https://gist.github.com/user/123" }),
    "github",
  );
  assert.equal(
    detectSourceKind({ url: "https://arxiv.org/abs/2401.00001" }),
    "arxiv",
  );
  assert.equal(
    detectSourceKind({
      url: "https://example.org/paper",
      doi: "10.1000/test",
    }),
    "paper",
  );
  assert.equal(
    detectSourceKind({
      url: "https://kubernetes.io/docs/concepts/scheduling/",
    }),
    "docs",
  );
  assert.equal(
    detectSourceKind({ url: "https://www.youtube.com/watch?v=abc" }),
    "video",
  );
  assert.equal(detectSourceKind({ url: "https://example.org/post" }), "web");

  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { ArticleReferences } =
    await import("../src/components/blog/article-references");
  const html = renderToStaticMarkup(
    createElement(ArticleReferences, {
      lang: "zh",
      references: [
        {
          id: "gh",
          title: "Volcano Repo",
          url: "https://github.com/volcano-sh/volcano",
          venue: "release v1.16.1",
          version: "v1.16.1",
        },
      ],
    }),
  );
  assert.match(html, /reference-icon--github/);
  assert.match(html, /aria-hidden="true"/);
  assert.match(html, /GitHub 仓库或源码/);
  assert.equal(html.includes("release v1.16.1 · v1.16.1"), false);
  assert.match(html, /release v1.16.1/);
});

test("content validation rejects legacy frontmatter references metadata", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "legacy-frontmatter-refs-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = join(root, "legacy-refs");
  await mkdir(dir);
  await writeFile(
    join(dir, "article-en.mdx"),
    `---
title: Legacy Refs
description: Should fail validation.
type: argument
slug: legacy-refs
lang: en
status: draft
date: 2026-12-04
references:
  - id: old
    title: Old source
    url: https://example.org/old
---

Body.
`,
  );
  await assert.rejects(
    () => validateContent(root, () => {}),
    /frontmatter "references" is no longer supported/,
  );
});
