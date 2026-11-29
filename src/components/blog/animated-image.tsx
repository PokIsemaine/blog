import type { ReactNode } from "react";
import { withBase } from "./site-link";
type Props = {
  src: string;
  poster: string;
  alt: string;
  width: number;
  height: number;
  caption?: ReactNode;
  loading?: "eager" | "lazy";
};
export function AnimatedImage({
  src,
  poster,
  alt,
  width,
  height,
  caption,
  loading = "lazy",
}: Props) {
  return (
    <figure className="animated-image">
      <picture>
        <source
          media="(prefers-reduced-motion: reduce)"
          srcSet={withBase(poster)}
        />
        <img
          src={withBase(src)}
          alt={alt}
          width={width}
          height={height}
          loading={loading}
          decoding="async"
        />
      </picture>
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  );
}
