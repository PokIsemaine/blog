import type { CSSProperties } from "react";

type Props = {
  svg: string;
  title?: string;
  caption?: string;
};

function extractSvgWidth(svg: string): number | undefined {
  const viewBoxMatch = /\bviewBox="[^"]*\s+([\d.eE+-]+)\s+([\d.eE+-]+)"/.exec(
    svg,
  );
  const viewBoxWidth = viewBoxMatch ? Number(viewBoxMatch[1]) : NaN;
  if (Number.isFinite(viewBoxWidth) && viewBoxWidth > 0) return viewBoxWidth;

  const widthMatch = /\bwidth="([\d.eE+-]+)(?:px)?"/.exec(svg);
  const attrWidth = widthMatch ? Number(widthMatch[1]) : NaN;
  return Number.isFinite(attrWidth) && attrWidth > 0 ? attrWidth : undefined;
}

export function MermaidDiagram({ svg, title, caption }: Props) {
  const cleanTitle = title?.trim() || undefined;
  const cleanCaption = caption?.trim() || undefined;
  const ariaLabel = cleanTitle ?? cleanCaption;
  const width = extractSvgWidth(svg);
  const viewportStyle = width
    ? ({ "--mermaid-width": `${Math.ceil(width)}px` } as CSSProperties)
    : undefined;

  if (ariaLabel) {
    return (
      <figure className="mermaid-diagram">
        <div className="mermaid-diagram__viewport" style={viewportStyle}>
          <div
            className="mermaid-diagram__canvas"
            role="img"
            aria-label={ariaLabel}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        </div>
        {cleanCaption ? <figcaption>{cleanCaption}</figcaption> : null}
      </figure>
    );
  }

  return (
    <div className="mermaid-diagram">
      <div
        className="mermaid-diagram__viewport"
        style={viewportStyle}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </div>
  );
}
