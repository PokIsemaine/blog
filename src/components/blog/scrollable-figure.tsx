import type { ComponentProps } from "react";

import { ArticleImage } from "./article-image";

type Props = {
  src: ComponentProps<typeof ArticleImage>["src"];
  alt: string;
  width: number;
  height: number;
  caption?: string;
};

export function ScrollableFigure({ src, alt, width, height, caption }: Props) {
  return (
    <figure className="article-figure">
      <div className="article-figure__viewport">
        <ArticleImage src={src} alt={alt} width={width} height={height} />
      </div>
      {caption ? <figcaption>{caption}</figcaption> : null}
    </figure>
  );
}
