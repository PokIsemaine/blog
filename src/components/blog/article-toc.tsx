"use client";
import { useEffect, useRef } from "react";
import { enhanceReferenceNotes } from "./reference-notes";
import { TOCProvider } from "fumadocs-ui/components/toc";
import { TOCItems, TOCItem } from "fumadocs-ui/components/toc/default";
import { InlineTOC } from "fumadocs-ui/components/inline-toc";
import type { TOCItemType } from "fumadocs-core/toc";
export function ArticleTOC({
  toc,
  lang,
  children,
  references,
  footer,
}: {
  toc: TOCItemType[];
  lang: string;
  children: React.ReactNode;
  references?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const reading = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (references && reading.current)
      return enhanceReferenceNotes(reading.current);
  }, [references]);
  const title = lang === "zh" ? "本文目录" : "On this page";
  return (
    <TOCProvider toc={toc}>
      <div className="mobile-toc">
        <InlineTOC items={toc}>{title}</InlineTOC>
      </div>
      <div
        ref={reading}
        className={`reading${references ? " reading-with-references" : ""}`}
      >
        <aside aria-label={title} className="article-toc">
          <strong>{title}</strong>
          <TOCItems>
            {toc.map((item) => (
              <TOCItem key={item.url} item={item} />
            ))}
          </TOCItems>
        </aside>
        {children}
        {references}
        {footer}
      </div>
    </TOCProvider>
  );
}
