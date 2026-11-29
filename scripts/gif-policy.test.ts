import { test } from "node:test";
import assert from "node:assert/strict";
import { extractAnimatedImages, validateAnimatedImages } from "./gif-policy";

const valid = `<AnimatedImage
  src="/fixtures/gif-loop.gif"
  poster="/fixtures/gif-loop-poster.png"
  alt="令牌依次穿过前奏、四次核心复用和收尾，首帧已完成一次复用"
  width={640}
  height={360}
  loading="eager"
/>`;

test("AnimatedImage extracts the required static fallback attributes", () => {
  assert.deepEqual(
    extractAnimatedImages(`${valid}

\`\`\`mdx
${valid}
\`\`\``),
    [
      {
        src: "/fixtures/gif-loop.gif",
        poster: "/fixtures/gif-loop-poster.png",
        alt: "令牌依次穿过前奏、四次核心复用和收尾，首帧已完成一次复用",
        width: 640,
        height: 360,
      },
    ],
  );
});

test("GIF validation requires a reduced-motion poster and matching dimensions", async () => {
  assert.equal((await validateAnimatedImages(valid, "valid.mdx")).length, 1);
  await assert.rejects(
    validateAnimatedImages(
      valid.replace("poster=", "data-poster="),
      "missing-poster.mdx",
    ),
    /requires src, poster, alt, width and height/,
  );
  await assert.rejects(
    validateAnimatedImages(
      valid.replace("width={640}", "width={641}"),
      "wrong-size.mdx",
    ),
    /declares 641/,
  );
  await assert.rejects(
    validateAnimatedImages(
      `${valid}\n<img src="/fixtures/gif-loop.gif" />`,
      "raw-gif.mdx",
    ),
    /must use AnimatedImage/,
  );
});
