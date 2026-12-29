"use client";
/* eslint-disable @next/next/no-img-element -- Static assets need no runtime optimizer. */
import type { ComponentProps } from "react";
import { ImageZoom } from "fumadocs-ui/components/image-zoom";
import { withBase } from "./site-link";

type StaticImage = { src: string; width?: number; height?: number };
type Props = Omit<ComponentProps<"img">, "src"> & {
  src?: ComponentProps<"img">["src"] | StaticImage;
};

export function ArticleImage({
  src,
  alt = "",
  width,
  height,
  loading = "lazy",
  ...props
}: Props) {
  const image = typeof src === "object" && "src" in src ? src : undefined;
  const path = typeof src === "string" ? src : image?.src;
  const resolvedSrc = path ? withBase(path) : undefined;
  const img = (
    <img
      {...props}
      alt={alt}
      width={width ?? image?.width}
      height={height ?? image?.height}
      src={resolvedSrc}
      loading={loading}
    />
  );
  if (!resolvedSrc) return img;
  return (
    <ImageZoom
      src={resolvedSrc}
      alt={alt}
      width={width ?? image?.width}
      height={height ?? image?.height}
      zoomInProps={{ alt }}
    >
      {img}
    </ImageZoom>
  );
}
