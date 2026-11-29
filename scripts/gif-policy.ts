import { access, readFile } from "node:fs/promises";
import { join } from "node:path";
import { gifBudgetError, readGif } from "./gif";

export type AnimatedImageRef = {
  src: string;
  poster: string;
  alt: string;
  width: number;
  height: number;
};

function attribute(tag: string, name: string) {
  const match = new RegExp(
    String.raw`(?:^|\s)${name}=(?:"([^"]*)"|'([^']*)'|\{([^}]*)\})`,
  ).exec(tag);
  return match?.[1] ?? match?.[2] ?? match?.[3];
}

function assetPath(root: string, url: string, article: string) {
  if (!url.startsWith("/") || url.startsWith("//")) {
    throw new Error(`${article}: animated image paths must be root-relative`);
  }
  const path = decodeURIComponent(url.split(/[?#]/, 1)[0]);
  if (path.includes("..")) {
    throw new Error(`${article}: invalid asset path ${JSON.stringify(url)}`);
  }
  return join(root, path);
}

function withoutFencedCode(source: string) {
  return source.replace(/^```[^\n]*\n[\s\S]*?^```\s*$/gm, "");
}

export function extractAnimatedImages(source: string): AnimatedImageRef[] {
  return [
    ...withoutFencedCode(source).matchAll(/<AnimatedImage\b[^>]*\/>/g),
  ].map(([tag]) => {
    const src = attribute(tag, "src");
    const poster = attribute(tag, "poster");
    const alt = attribute(tag, "alt");
    const width = Number(attribute(tag, "width"));
    const height = Number(attribute(tag, "height"));
    if (!src || !poster || !alt || !width || !height) {
      throw new Error(
        "AnimatedImage requires src, poster, alt, width and height",
      );
    }
    return { src, poster, alt, width, height };
  });
}

export async function validateAnimatedImages(
  source: string,
  article: string,
  publicRoot = "public",
) {
  const refs = extractAnimatedImages(source);
  const withoutAnimatedImages = withoutFencedCode(source).replace(
    /<AnimatedImage\b[^>]*\/>/g,
    "",
  );
  if (/\.gif\b/i.test(withoutAnimatedImages)) {
    throw new Error(
      `${article}: GIFs must use AnimatedImage so reduced-motion receives a poster`,
    );
  }
  for (const ref of refs) {
    if (!ref.src.toLowerCase().endsWith(".gif")) {
      throw new Error(`${article}: AnimatedImage src must be a GIF`);
    }
    if (ref.poster.toLowerCase().endsWith(".gif")) {
      throw new Error(`${article}: AnimatedImage poster must be static`);
    }
    if (
      ref.alt.trim().length < 8 ||
      /^(image|gif|图片|动图|截图)$/i.test(ref.alt)
    )
      throw new Error(`${article}: AnimatedImage alt must describe the motion`);
    const gif = await readGif(assetPath(publicRoot, ref.src, article));
    const budgetError = gifBudgetError(ref.src, gif);
    if (budgetError) throw new Error(`${article}: ${ref.src}: ${budgetError}`);
    if (gif.info.width !== ref.width || gif.info.height !== ref.height) {
      throw new Error(
        `${article}: ${ref.src} is ${gif.info.width}×${gif.info.height}, but AnimatedImage declares ${ref.width}×${ref.height}`,
      );
    }
    const poster = assetPath(publicRoot, ref.poster, article);
    await access(poster);
    if (!(await readFile(poster)).length) {
      throw new Error(`${article}: ${ref.poster}: poster is empty`);
    }
  }
  return refs;
}
