import { test, type TestContext } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { articleSchema } from "../src/lib/schema";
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
const reference = {
  id: "paper",
  title: "A paper",
  url: "https://example.org/paper",
  authors: "A. Author",
  year: 2024,
  version: "v2",
};

test("source declarations require unique stable IDs, titles and HTTP(S) URLs", () => {
  for (const references of [
    [reference, reference],
    [{ ...reference, id: "../paper" }],
    [{ ...reference, title: " " }],
    [{ ...reference, url: "javascript:alert(1)" }],
    [{ ...reference, url: "/relative" }],
    [{ ...reference, url: "https://user:password@example.org/paper" }],
    [{ ...reference, year: 2024.5 }],
  ]) {
    assert.equal(
      articleSchema.safeParse({ ...article, references }).success,
      false,
      JSON.stringify(references),
    );
  }
  assert.deepEqual(
    articleSchema.parse({ ...article, references: [reference] }).references,
    [reference],
  );
  assert.deepEqual(articleSchema.parse(article).references, []);
});

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "article-references-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const directory = join(root, article.slug);
  await mkdir(directory);
  return {
    root,
    async write(body: string, references = [reference]) {
      const { stringify } = await import("yaml");
      await writeFile(
        join(directory, "en.mdx"),
        `---\n${stringify({ ...article, references })}---\n\n${body}\n`,
      );
    },
  };
}

test("content validation rejects missing or nonliteral citation IDs", async (t) => {
  const f = await fixture(t);
  for (const body of [
    'A claim.<Cite id="missing" />',
    'A claim.<Cite id="paper" />',
    "<Cite />",
    "<Cite id={sourceId} />",
    "<Cite {...props} />",
    '    <Cite id="indented-live-jsx" />',
  ]) {
    await f.write(body, body.includes('id="paper"') ? [] : [reference]);
    await assert.rejects(() => validateContent(f.root), /citation|Cite/i);
  }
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
  assert.equal(await validateContent(f.root), 1);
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
  ]) {
    await f.write(body);
    await assert.rejects(() => validateContent(f.root), /Cite.*expressions/i);
  }
});

test("rendered citations share stable numbers and target the one bibliography", async () => {
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { ArticleReferences, createCitation } =
    await import("../src/components/blog/article-references");
  const references = [reference, { ...reference, id: "other", title: "Other" }];
  const Cite = createCitation(references, "zh");
  const html = renderToStaticMarkup(
    createElement(
      "div",
      null,
      createElement(Cite, { id: "other" }),
      createElement(Cite, { id: "paper" }),
      createElement(Cite, { id: "other" }),
      createElement(ArticleReferences, { references, lang: "zh" }),
    ),
  );
  assert.equal((html.match(/href="#article-ref-other"/g) ?? []).length, 2);
  assert.equal((html.match(/id="article-ref-other"/g) ?? []).length, 1);
  assert.match(html, /\[2\]/);
  assert.match(html, /参考文献/);
  assert.match(html, /A\. Author · 2024 · v2/);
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
