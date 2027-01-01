"use client";
import { useEffect, useRef, useState } from "react";
import { enhanceReferenceNotes } from "./reference-notes";
import {
  TOCProvider,
  useActiveAnchor,
  useActiveAnchors,
} from "fumadocs-ui/components/toc";
import { TOCItems, TOCItem } from "fumadocs-ui/components/toc/default";
import { InlineTOC } from "fumadocs-ui/components/inline-toc";
import type { TOCItemType } from "fumadocs-core/toc";

type HighlightTarget = "mark" | "strong" | null;

/**
 * Given the TOC tree order and the IDs of headings that directly own at least
 * one highlighted element, also mark their enclosing parent headings so chapter
 * rows stay lit when any nested subsection contains a highlight.
 */
export function computeHighlightedSectionIds(
  toc: readonly Pick<TOCItemType, "url" | "depth">[],
  directHeadingIds: Iterable<string>,
): Set<string> {
  const direct = new Set(directHeadingIds);
  const result = new Set<string>();
  const stack: Array<{ id: string; depth: number }> = [];

  for (const item of toc) {
    const id = item.url.replace(/^#/, "");
    while (stack.length > 0 && stack[stack.length - 1].depth >= item.depth) {
      stack.pop();
    }
    stack.push({ id, depth: item.depth });
    if (direct.has(id)) {
      for (const ancestor of stack) {
        result.add(ancestor.id);
      }
    }
  }
  return result;
}

function collectHighlightTargets(body: HTMLElement): {
  kind: HighlightTarget;
  elements: HTMLElement[];
} {
  const marks = [...body.querySelectorAll<HTMLElement>("mark")].filter(
    (el) => !el.closest(".not-prose"),
  );
  if (marks.length > 0) return { kind: "mark", elements: marks };

  const strongs = [...body.querySelectorAll<HTMLElement>("strong")].filter(
    (el) =>
      !el.closest(".not-prose") &&
      !el.closest("h1, h2, h3, h4, h5, h6") &&
      !el.closest("pre, code, table thead"),
  );
  if (strongs.length > 0) return { kind: "strong", elements: strongs };

  return { kind: null, elements: [] };
}

function HighlightsToggle({
  checked,
  lang,
  onToggle,
}: {
  checked: boolean;
  lang: string;
  onToggle: () => void;
}) {
  const isZh = lang === "zh";
  const label = isZh ? "重点" : "Highlights";
  return (
    <div className="toc-highlights">
      <span className="toc-highlights__label">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={isZh ? "切换重点阅读模式" : "Toggle highlights mode"}
        className={`toc-highlights-switch${checked ? " is-on" : ""}`}
        onClick={onToggle}
      >
        <span className="toc-highlights-switch__thumb" aria-hidden="true" />
      </button>
    </div>
  );
}

function DesktopTOC({
  toc,
  lang,
  title,
  highlightKind,
  highlightsOn,
  highlightedSections,
  onToggleHighlights,
  repos,
}: {
  repos?: React.ReactNode;
  toc: TOCItemType[];
  lang: string;
  title: string;
  highlightKind: HighlightTarget;
  highlightsOn: boolean;
  highlightedSections: Set<string>;
  onToggleHighlights: () => void;
}) {
  const isZh = lang === "zh";
  const activeAnchor = useActiveAnchor();
  const activeAnchors = useActiveAnchors();
  const activeId =
    activeAnchor ?? activeAnchors[0] ?? toc[0]?.url.replace(/^#/, "");

  const [pinned, setPinned] = useState(false);
  const [hoverOpen, setHoverOpen] = useState(false);
  const [focusOpen, setFocusOpen] = useState(false);
  const openTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressHoverRef = useRef(false);
  const asideRef = useRef<HTMLElement>(null);

  const clearTimers = () => {
    if (openTimerRef.current !== null) {
      clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  useEffect(() => clearTimers, []);

  const expanded = pinned || hoverOpen || focusOpen;

  const handleMouseEnter = () => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (suppressHoverRef.current || pinned || hoverOpen) return;
    if (openTimerRef.current === null) {
      openTimerRef.current = setTimeout(() => {
        openTimerRef.current = null;
        if (!suppressHoverRef.current) setHoverOpen(true);
      }, 150);
    }
  };

  const handleMouseLeave = () => {
    clearTimers();
    suppressHoverRef.current = false;
    if (pinned) return;
    closeTimerRef.current = setTimeout(() => {
      setHoverOpen(false);
      closeTimerRef.current = null;
    }, 160);
  };

  const handleFocus = (event: React.FocusEvent<HTMLElement>) => {
    // Only expand on keyboard focus (:focus-visible) so mouse pointerdown on the
    // minimap never hides it before click fires.
    if ((event.target as Element | null)?.matches?.(":focus-visible")) {
      setFocusOpen(true);
    }
  };

  const handleBlur = (event: React.FocusEvent<HTMLElement>) => {
    if (
      asideRef.current &&
      !asideRef.current.contains(event.relatedTarget as Node | null)
    ) {
      setFocusOpen(false);
    }
  };

  const collapseAll = () => {
    clearTimers();
    suppressHoverRef.current = true;
    setPinned(false);
    setHoverOpen(false);
    setFocusOpen(false);
    if (asideRef.current?.contains(document.activeElement)) {
      (document.activeElement as HTMLElement).blur();
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      collapseAll();
    }
  };

  const handleToggleButton = () => {
    if (pinned) {
      collapseAll();
    } else {
      clearTimers();
      suppressHoverRef.current = false;
      setPinned(true);
    }
  };

  const toggleLabel = pinned
    ? isZh
      ? "收起目录"
      : "Collapse"
    : isZh
      ? "固定目录"
      : "Pin";

  return (
    <aside
      ref={asideRef}
      aria-label={title}
      className="article-toc"
      data-expanded={expanded ? "true" : "false"}
      data-pinned={pinned ? "true" : "false"}
      data-highlights-active={highlightsOn ? "true" : "false"}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
    >
      <button
        type="button"
        className="article-toc__minimap"
        aria-expanded={expanded}
        aria-label={isZh ? "展开本文目录" : "Expand table of contents"}
        onClick={() => {
          clearTimers();
          suppressHoverRef.current = false;
          setPinned(true);
        }}
      >
        {toc.map((item) => {
          const itemId = item.url.replace(/^#/, "");
          const isActive = itemId === activeId;
          const hasHighlights = highlightedSections.has(itemId);
          return (
            <span
              key={item.url}
              className="article-toc__bar"
              data-depth={item.depth}
              data-active={isActive ? "true" : "false"}
              data-has-highlights={hasHighlights ? "true" : "false"}
              aria-hidden="true"
            />
          );
        })}
        {highlightsOn ? (
          <span className="article-toc__minimap-dot" aria-hidden="true" />
        ) : null}
      </button>

      <div className="article-toc__panel">
        <div className="article-toc__header">
          <strong className="article-toc__title">{title}</strong>
          <button
            type="button"
            className="article-toc__toggle"
            aria-label={toggleLabel}
            aria-pressed={pinned}
            title={toggleLabel}
            onClick={handleToggleButton}
          >
            {pinned ? (
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="m15 18-6-6 6-6"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : (
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M12 17v5M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>
        </div>
        <div className="article-toc__items">
          <TOCItems>
            {toc.map((item) => {
              const itemId = item.url.replace(/^#/, "");
              const hasHighlights = highlightedSections.has(itemId);
              return (
                <TOCItem
                  key={item.url}
                  item={item}
                  data-has-highlights={hasHighlights ? "true" : "false"}
                />
              );
            })}
          </TOCItems>
        </div>
        {repos}
        {highlightKind ? (
          <HighlightsToggle
            checked={highlightsOn}
            lang={lang}
            onToggle={onToggleHighlights}
          />
        ) : null}
      </div>
    </aside>
  );
}

export function ArticleTOC({
  toc,
  lang,
  children,
  references,
  footer,
  repos,
}: {
  repos?: React.ReactNode;
  toc: TOCItemType[];
  lang: string;
  children: React.ReactNode;
  references?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const reading = useRef<HTMLDivElement>(null);
  const [highlightsOn, setHighlightsOn] = useState(false);
  const [highlightKind, setHighlightKind] = useState<HighlightTarget>(null);
  const [highlightedSections, setHighlightedSections] = useState<Set<string>>(
    () => new Set(),
  );

  useEffect(() => {
    if (references && reading.current)
      return enhanceReferenceNotes(reading.current);
  }, [references]);

  useEffect(() => {
    const body = reading.current?.querySelector<HTMLElement>(".article-body");
    if (!body) return;
    const { kind, elements } = collectHighlightTargets(body);
    setHighlightKind(kind);

    const tocIds = new Set(toc.map((item) => item.url.replace(/^#/, "")));
    const headings = [
      ...body.querySelectorAll<HTMLElement>(
        "h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]",
      ),
    ].filter((heading) => tocIds.has(heading.id));

    if (!kind) {
      delete body.dataset.highlightsReady;
      delete body.dataset.highlights;
      delete body.dataset.highlightTarget;
      for (const heading of headings) {
        delete heading.dataset.sectionHighlighted;
      }
      setHighlightedSections(new Set());
      return;
    }

    body.dataset.highlightsReady = "true";
    body.dataset.highlightTarget = kind;
    elements.forEach((el, index) => {
      el.style.setProperty("--highlight-order", String(Math.min(index, 12)));
    });

    const directIds = new Set<string>();
    for (const el of elements) {
      let owner: HTMLElement | undefined;
      for (const heading of headings) {
        if (
          heading.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING
        ) {
          owner = heading;
        } else {
          break;
        }
      }
      if (owner) directIds.add(owner.id);
    }

    const sectionIds = computeHighlightedSectionIds(toc, directIds);
    for (const heading of headings) {
      heading.dataset.sectionHighlighted = sectionIds.has(heading.id)
        ? "true"
        : "false";
    }
    setHighlightedSections(sectionIds);
  }, [children, toc]);

  useEffect(() => {
    const body = reading.current?.querySelector<HTMLElement>(".article-body");
    if (!body || !highlightKind) return;
    if (highlightsOn) {
      body.dataset.highlights = "true";
      body.dataset.highlightTarget = highlightKind;
    } else {
      delete body.dataset.highlights;
    }
  }, [highlightsOn, highlightKind]);

  const title = lang === "zh" ? "本文目录" : "On this page";
  const toggle = () => setHighlightsOn((prev) => !prev);

  return (
    <TOCProvider toc={toc}>
      <div className="mobile-toc">
        <InlineTOC items={toc}>{title}</InlineTOC>
        {repos}
        {highlightKind ? (
          <div className="mobile-toc__highlights">
            <HighlightsToggle
              checked={highlightsOn}
              lang={lang}
              onToggle={toggle}
            />
          </div>
        ) : null}
      </div>
      <div
        ref={reading}
        className={`reading${references ? " reading-with-references" : ""}`}
      >
        <DesktopTOC
          toc={toc}
          lang={lang}
          title={title}
          highlightKind={highlightKind}
          highlightsOn={highlightsOn}
          highlightedSections={highlightedSections}
          onToggleHighlights={toggle}
          repos={repos}
        />
        {children}
        {references}
        {footer}
      </div>
    </TOCProvider>
  );
}
