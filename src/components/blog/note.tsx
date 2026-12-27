import type { ReactNode } from "react";

type Props = {
  title?: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
  children?: ReactNode;
};

/**
 * Secondary note block (e.g. pinned system versions, environment scope, caveats).
 * Defaults to a collapsed native <details> element so prose stays uncluttered
 * while working without JavaScript and staying searchable via browser find.
 */
export function Note({
  title = "Note",
  collapsible = true,
  defaultOpen = false,
  children,
}: Props) {
  if (!collapsible) {
    return (
      <aside className="article-note article-note--static">
        {title ? <p className="article-note__title">{title}</p> : null}
        <div className="article-note__body">{children}</div>
      </aside>
    );
  }
  return (
    <aside className="article-note">
      <details className="article-note__details" open={defaultOpen}>
        <summary className="article-note__summary">{title}</summary>
        <div className="article-note__body">{children}</div>
      </details>
    </aside>
  );
}
