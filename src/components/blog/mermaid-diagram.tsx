"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from "react";
import type { MermaidConfig } from "mermaid";

type Props = {
  code: string;
  title?: string;
  caption?: string;
};

type MermaidApi = typeof import("mermaid").default;

const MERMAID_FONT_FAMILY =
  'system-ui, -apple-system, "PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';

let mermaidPromise: Promise<MermaidApi> | null = null;
let renderChain: Promise<void> = Promise.resolve();
let renderSequence = 0;

function loadMermaid(): Promise<MermaidApi> {
  if (!mermaidPromise) {
    mermaidPromise = import("mermaid")
      .then((mod) => mod.default)
      .catch((error) => {
        mermaidPromise = null;
        throw error;
      });
  }
  return mermaidPromise;
}

function renderQueued(
  code: string,
  idBase: string,
  isDark: boolean,
  isCancelled: () => boolean,
): Promise<string | null> {
  const task = renderChain.then(async () => {
    if (isCancelled()) return null;
    const mermaid = await loadMermaid();
    if (isCancelled()) return null;
    const renderId = `${idBase}-${++renderSequence}`;
    try {
      mermaid.initialize(buildMermaidConfig(isDark));
      const { svg } = await mermaid.render(renderId, code);
      return isCancelled() ? null : svg;
    } finally {
      document.getElementById(`d${renderId}`)?.remove();
    }
  });
  renderChain = task.then(
    () => undefined,
    () => undefined,
  );
  return task;
}

function subscribeDarkMode(callback: () => void): () => void {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function getDarkModeSnapshot(): boolean {
  return document.documentElement.classList.contains("dark");
}

function getDarkModeServerSnapshot(): boolean {
  return false;
}

/**
 * Deterministic SSR-safe height estimate for Mermaid placeholders to minimize
 * layout shift while mermaid.js loads and renders on the client.
 */
export function estimateMermaidHeight(code: string): number {
  const lines = code
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("%%") && line !== "---");
  const header = lines[0] ?? "";
  const bodyLines = lines.slice(1);
  const subgraphs = bodyLines.filter((line) =>
    /^subgraph\b/i.test(line),
  ).length;
  const contentLines = Math.max(1, bodyLines.length);

  let estimate = 220;
  if (/^(?:flowchart|graph)\s+(?:LR|RL)\b/i.test(header)) {
    estimate = 180 + Math.min(contentLines, 16) * 14 + subgraphs * 38;
  } else if (/^(?:flowchart|graph)\b/i.test(header)) {
    estimate = 200 + Math.min(contentLines, 18) * 24 + subgraphs * 42;
  } else if (/^sequenceDiagram\b/i.test(header)) {
    estimate = 180 + Math.min(contentLines, 20) * 32;
  } else if (/^(?:stateDiagram|classDiagram|erDiagram)\b/i.test(header)) {
    estimate = 200 + Math.min(contentLines, 18) * 22;
  } else {
    estimate = 200 + Math.min(contentLines, 16) * 18;
  }

  return Math.max(180, Math.min(560, Math.round(estimate)));
}

export function extractSvgWidth(svg: string): number | undefined {
  const viewBoxMatch = /\bviewBox="([^"]+)"/.exec(svg);
  if (viewBoxMatch) {
    const parts = viewBoxMatch[1].trim().split(/[\s,]+/);
    const viewBoxWidth = parts.length >= 4 ? Number(parts[2]) : NaN;
    if (Number.isFinite(viewBoxWidth) && viewBoxWidth > 0) {
      return viewBoxWidth;
    }
  }

  const widthMatch = /\bwidth="([\d.eE+-]+)(?:px)?"/.exec(svg);
  const attrWidth = widthMatch ? Number(widthMatch[1]) : NaN;
  return Number.isFinite(attrWidth) && attrWidth > 0 ? attrWidth : undefined;
}

export function buildMermaidConfig(isDark: boolean): MermaidConfig {
  return {
    startOnLoad: false,
    securityLevel: "strict",
    theme: "base",
    fontFamily: MERMAID_FONT_FAMILY,
    flowchart: {
      htmlLabels: true,
      curve: "basis",
      useMaxWidth: true,
      padding: 15,
      nodeSpacing: 40,
      rankSpacing: 50,
    },
    themeVariables: isDark
      ? {
          darkMode: true,
          background: "transparent",
          primaryColor: "#1f3a30",
          primaryTextColor: "#e6f0ea",
          primaryBorderColor: "#5bb891",
          secondaryColor: "#233340",
          secondaryTextColor: "#e6f0ea",
          secondaryBorderColor: "#6e98b8",
          tertiaryColor: "#182720",
          tertiaryTextColor: "#e6f0ea",
          tertiaryBorderColor: "#4a6b5c",
          mainBkg: "#1f3a30",
          nodeBorder: "#5bb891",
          clusterBkg: "#182720",
          clusterBorder: "#4a6b5c",
          lineColor: "#96b8a8",
          textColor: "#e6f0ea",
          titleColor: "#e6f0ea",
          edgeLabelBackground: "#142019",
          fontSize: "14px",
        }
      : {
          darkMode: false,
          background: "transparent",
          primaryColor: "#e8f3ee",
          primaryTextColor: "#192d2a",
          primaryBorderColor: "#146b52",
          secondaryColor: "#edf1f7",
          secondaryTextColor: "#192d2a",
          secondaryBorderColor: "#5b768c",
          tertiaryColor: "#f1f5ef",
          tertiaryTextColor: "#192d2a",
          tertiaryBorderColor: "#8ea89c",
          mainBkg: "#e8f3ee",
          nodeBorder: "#146b52",
          clusterBkg: "#f1f5ef",
          clusterBorder: "#8ea89c",
          lineColor: "#3f5a52",
          textColor: "#192d2a",
          titleColor: "#192d2a",
          edgeLabelBackground: "#f8f9f5",
          fontSize: "14px",
        },
  };
}

const ZOOM_LEVELS = [1, 1.5, 2] as const;

export function MermaidDiagram({ code, title, caption }: Props) {
  const rawId = useId();
  const idBase = `mmd-${rawId.replace(/[^a-zA-Z0-9_-]/g, "") || "diagram"}`;
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const isDark = useSyncExternalStore(
    subscribeDarkMode,
    getDarkModeSnapshot,
    getDarkModeServerSnapshot,
  );
  const [{ svg, renderedDark, error }, setResult] = useState<{
    svg: string | null;
    renderedDark: boolean | null;
    error: string | null;
  }>({ svg: null, renderedDark: null, error: null });
  const [zoomOpen, setZoomOpen] = useState(false);
  const [zoomScale, setZoomScale] = useState<(typeof ZOOM_LEVELS)[number]>(1);
  const [isZh, setIsZh] = useState(false);

  useEffect(() => {
    const langAttr =
      containerRef.current?.closest("[lang]")?.getAttribute("lang") ??
      document.documentElement.lang;
    setIsZh(langAttr.toLowerCase().startsWith("zh"));
  }, []);

  useEffect(() => {
    let cancelled = false;
    renderQueued(code, idBase, isDark, () => cancelled)
      .then((renderedSvg) => {
        if (!cancelled && renderedSvg !== null) {
          setResult({ svg: renderedSvg, renderedDark: isDark, error: null });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : String(err);
          setResult((prev) => ({
            svg: prev.svg,
            renderedDark: prev.renderedDark,
            error: message,
          }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [code, idBase, isDark]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (zoomOpen && !dialog.open) {
      dialog.showModal();
    } else if (!zoomOpen && dialog.open) {
      dialog.close();
      triggerRef.current?.focus();
    }
  }, [zoomOpen]);

  const cleanTitle = title?.trim() || undefined;
  const cleanCaption = caption?.trim() || undefined;
  const ariaLabel = cleanTitle ?? cleanCaption;
  const width = svg ? extractSvgWidth(svg) : undefined;
  const viewportStyle = width
    ? ({ "--mermaid-width": `${Math.ceil(width)}px` } as CSSProperties)
    : undefined;
  const estimatedHeight = estimateMermaidHeight(code);
  const isUpdating = Boolean(svg && renderedDark !== isDark);
  const enlargeText = isZh ? "放大查看" : "Enlarge";
  const closeText = isZh ? "关闭" : "Close";
  const zoomAriaLabel = ariaLabel
    ? `${enlargeText}: ${ariaLabel}`
    : enlargeText;

  const openZoom = () => {
    setZoomScale(1);
    setZoomOpen(true);
  };

  const handleCanvasClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if ((event.target as Element | null)?.closest("a")) return;
    openZoom();
  };

  const body = svg ? (
    <div
      className={`mermaid-diagram__canvas${isUpdating ? " is-updating" : ""}`}
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
      onClick={handleCanvasClick}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  ) : error ? (
    <div className="mermaid-diagram__error" role="alert">
      <p className="mermaid-diagram__error-message">
        Mermaid diagram failed to render: {error}
      </p>
      <pre className="mermaid-diagram__fallback">
        <code>{code}</code>
      </pre>
    </div>
  ) : (
    <div
      className="mermaid-diagram__placeholder"
      style={{ minHeight: `${estimatedHeight}px` }}
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
      aria-busy="true"
    >
      <span className="mermaid-diagram__skeleton" aria-hidden="true" />
      <noscript>
        <pre className="mermaid-diagram__fallback">
          <code>{code}</code>
        </pre>
      </noscript>
    </div>
  );

  const stage = (
    <div className="mermaid-diagram__stage" ref={containerRef}>
      {svg ? (
        <button
          ref={triggerRef}
          type="button"
          className="mermaid-diagram__zoom-btn"
          aria-label={zoomAriaLabel}
          onClick={openZoom}
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>{enlargeText}</span>
        </button>
      ) : null}
      <div className="mermaid-diagram__viewport" style={viewportStyle}>
        {body}
      </div>
      {svg ? (
        <dialog
          ref={dialogRef}
          className="mermaid-zoom-dialog"
          aria-label={ariaLabel ?? enlargeText}
          onClose={() => {
            setZoomOpen(false);
            triggerRef.current?.focus();
          }}
          onClick={(event) => {
            if (event.target === dialogRef.current) setZoomOpen(false);
          }}
        >
          <div className="mermaid-zoom-dialog__panel">
            <div className="mermaid-zoom-dialog__header">
              <strong className="mermaid-zoom-dialog__title">
                {cleanTitle ?? enlargeText}
              </strong>
              <div className="mermaid-zoom-dialog__controls">
                {ZOOM_LEVELS.map((level) => (
                  <button
                    key={level}
                    type="button"
                    className={`mermaid-zoom-dialog__scale${zoomScale === level ? " is-active" : ""}`}
                    aria-pressed={zoomScale === level}
                    onClick={() => setZoomScale(level)}
                  >
                    {Math.round(level * 100)}%
                  </button>
                ))}
                <button
                  type="button"
                  className="mermaid-zoom-dialog__close"
                  onClick={() => setZoomOpen(false)}
                >
                  {closeText}
                </button>
              </div>
            </div>
            <div className="mermaid-zoom-dialog__body">
              <div
                className="mermaid-zoom-dialog__canvas"
                style={
                  {
                    width: width
                      ? `${Math.ceil(width * zoomScale)}px`
                      : `${zoomScale * 100}%`,
                  } as CSSProperties
                }
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            </div>
            {cleanCaption ? (
              <p className="mermaid-zoom-dialog__caption">{cleanCaption}</p>
            ) : null}
          </div>
        </dialog>
      ) : null}
    </div>
  );

  if (ariaLabel) {
    return (
      <figure className="mermaid-diagram">
        {stage}
        {cleanCaption ? <figcaption>{cleanCaption}</figcaption> : null}
      </figure>
    );
  }

  return <div className="mermaid-diagram">{stage}</div>;
}
