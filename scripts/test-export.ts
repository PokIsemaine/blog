import { readFile, readdir, access } from "node:fs/promises";
import assert from "node:assert/strict";
import { frontmatter } from "../src/lib/frontmatter";
import { articleSchema } from "../src/lib/schema";
import { inspectGif } from "./gif";
import { extractAnimatedImages } from "./gif-policy";
const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
const origin = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://example.github.io"
).replace(/\/$/, "");
const read = (p: string) => readFile(`out/${p}`, "utf8");
const pages = [];
const documents = [];
for (const entry of await readdir("content/blog", { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const dir = entry.name;
  for (const file of await readdir(`content/blog/${dir}`, {
    withFileTypes: true,
  })) {
    if (!file.isFile() || !file.name.endsWith(".mdx")) continue;
    const source = await readFile(`content/blog/${dir}/${file.name}`, "utf8");
    const a = articleSchema.parse(frontmatter(source));
    pages.push(a);
    documents.push({ a, source });
  }
}
assert.ok((await read("index.html")).includes(`${base}/zh/`));
const routes = ["en/index.html", "zh/index.html"];
for (const a of pages) {
  const route = `${a.lang}/blog/${a.slug}/index.html`;
  if (a.status === "draft") {
    await assert.rejects(access(`out/${route}`));
    continue;
  }
  routes.push(route);
  const html = await read(route);
  assert.ok(
    !html.includes('src="[object Object]"'),
    `${route}: invalid image source`,
  );
  assert.ok(
    html.includes(`href="${origin}${base}/${a.lang}/blog/${a.slug}/"`),
    `${route}: canonical URL`,
  );
  for (const translation of pages.filter(
    (t) => t.slug === a.slug && t.status === "published",
  )) {
    assert.ok(
      new RegExp(`hreflang="${translation.lang}"`, "i").test(html),
      `${route}: language alternate`,
    );
    assert.ok(html.includes(`${base}/${translation.lang}/blog/${a.slug}/`));
  }
}
for (const route of routes) {
  const html = await read(route);
  assert.ok(
    !html.includes('src="[object Object]"'),
    `${route}: invalid image source`,
  );
  assert.ok(
    html.includes(`${base}/_next/static/`),
    `${route}: assets missing base path`,
  );
  for (const match of html.matchAll(/(?:href|src|srcset)="(\/[^"?#]*)/g)) {
    const url = match[1];
    if (url.startsWith("//")) continue;
    assert.ok(
      !base || url.startsWith(base + "/"),
      `${route}: URL outside base path ${url}`,
    );
    const relative = decodeURIComponent(url.slice(base.length));
    await access(
      "out" + relative + (relative.endsWith("/") ? "index.html" : ""),
    );
  }
}
let animatedImages = 0;
for (const { a, source } of documents) {
  const route = `${a.lang}/blog/${a.slug}/index.html`;
  for (const image of extractAnimatedImages(source)) {
    const [sourceAsset, exported] = await Promise.all([
      readFile(`public${image.src}`),
      readFile(`out${image.src}`),
    ]);
    assert.equal(
      exported.compare(sourceAsset),
      0,
      `${a.slug}: ${image.src} changed during export`,
    );
    const info = inspectGif(exported);
    assert.ok(info.frames >= 2, `${a.slug}: ${image.src} lost its animation`);
    assert.equal(info.width, image.width, `${a.slug}: GIF width changed`);
    assert.equal(info.height, image.height, `${a.slug}: GIF height changed`);
    if (a.status === "published") {
      const html = await read(route);
      assert.ok(
        html.includes(`src="${base}${image.src}"`),
        `${route}: missing animated image ${image.src}`,
      );
      assert.ok(
        html.includes(`srcset="${base}${image.poster}"`),
        `${route}: missing reduced-motion poster ${image.poster}`,
      );
      assert.match(
        html,
        /prefers-reduced-motion: reduce/,
        `${route}: missing reduced-motion fallback`,
      );
    }
    await access(`out${image.poster}`);
    animatedImages++;
  }
}
console.log(
  `Verified ${routes.length} static pages, ${animatedImages} animated GIFs, draft exclusion, links, assets and metadata at '${base || "/"}'.`,
);

const index = JSON.parse(await read("search-index.json"));
assert.ok(index.type, "Fumadocs static search export missing");

// Verify per-language <html lang>, OG/Twitter metadata, sitemap, robots, and RSS.
const enHome = await read("en/index.html");
const zhHome = await read("zh/index.html");
assert.match(enHome, /<html[^>]*lang="en"/i, "en/index.html missing lang=en");
assert.match(zhHome, /<html[^>]*lang="zh"/i, "zh/index.html missing lang=zh");

const sitemapXml = await read("sitemap.xml");
assert.ok(
  sitemapXml.includes(`${origin}${base}/en/`),
  "sitemap.xml missing /en/",
);
assert.ok(
  sitemapXml.includes(`${origin}${base}/zh/`),
  "sitemap.xml missing /zh/",
);
const robotsTxt = await read("robots.txt");
assert.ok(
  robotsTxt.includes(`${origin}${base}/sitemap.xml`),
  "robots.txt missing sitemap URL",
);
const enRss = await read("en/rss.xml");
const zhRss = await read("zh/rss.xml");
assert.match(enRss, /<rss version="2\.0"/);
assert.match(zhRss, /<rss version="2\.0"/);

for (const a of pages) {
  const fullUrl = `${origin}${base}/${a.lang}/blog/${a.slug}/`;
  const feed = a.lang === "zh" ? zhRss : enRss;
  if (a.status === "draft") {
    assert.ok(!sitemapXml.includes(fullUrl), `sitemap leaked draft ${a.slug}`);
    assert.ok(!feed.includes(fullUrl), `RSS leaked draft ${a.slug}`);
  } else {
    assert.ok(sitemapXml.includes(fullUrl), `sitemap missing ${fullUrl}`);
    assert.ok(feed.includes(fullUrl), `RSS missing ${fullUrl}`);
    const html = await read(`${a.lang}/blog/${a.slug}/index.html`);
    assert.match(
      html,
      new RegExp(`<html[^>]*lang="${a.lang}"`, "i"),
      `${a.slug}: html lang mismatch`,
    );
    assert.match(html, /property="og:title"/, `${a.slug}: missing og:title`);
    assert.match(
      html,
      /name="twitter:card"/,
      `${a.slug}: missing twitter:card`,
    );
  }
}
