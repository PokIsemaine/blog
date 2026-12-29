import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveLanguageSwitchHref } from "../src/components/blog/language-switch";

test("resolveLanguageSwitchHref preserves article context when translation exists", () => {
  const translations = {
    bilingual: ["en", "zh"],
    "zh-only": ["zh"],
  };
  assert.equal(
    resolveLanguageSwitchHref("/zh/blog/bilingual/", "en", translations),
    "/en/blog/bilingual/",
  );
  assert.equal(
    resolveLanguageSwitchHref(
      "/blog/zh/blog/bilingual/",
      "en",
      translations,
      "/blog",
    ),
    "/en/blog/bilingual/",
  );
  assert.equal(
    resolveLanguageSwitchHref("/zh/blog/zh-only/", "en", translations),
    "/en/",
  );
  assert.equal(resolveLanguageSwitchHref("/zh/", "en", translations), "/en/");
});
