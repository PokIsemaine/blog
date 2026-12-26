"use client";

import {
  useEffect,
  useId,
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

export function MermaidDiagram({ code, title, caption }: Props) {
  const rawId = useId();
  const idBase = `mmd-${rawId.replace(/[^a-zA-Z0-9_-]/g, "") || "diagram"}`;
  const isDark = useSyncExternalStore(
    subscribeDarkMode,
    getDarkModeSnapshot,
    getDarkModeServerSnapshot,
  );
  const [{ svg, error }, setResult] = useState<{
    svg: string | null;
    error: string | null;
  }>({ svg: null, error: null });

  useEffect(() => {
    let cancelled = false;
    renderQueued(code, idBase, isDark, () => cancelled)
      .then((renderedSvg) => {
        if (!cancelled && renderedSvg !== null) {
          setResult({ svg: renderedSvg, error: null });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          const message = err instanceof Error ? err.message : String(err);
          setResult({ svg: null, error: message });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [code, idBase, isDark]);

  const cleanTitle = title?.trim() || undefined;
  const cleanCaption = caption?.trim() || undefined;
  const ariaLabel = cleanTitle ?? cleanCaption;
  const width = svg ? extractSvgWidth(svg) : undefined;
  const viewportStyle = width
    ? ({ "--mermaid-width": `${Math.ceil(width)}px` } as CSSProperties)
    : undefined;

  const body = svg ? (
    <div
      className="mermaid-diagram__canvas"
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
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
      role={ariaLabel ? "img" : undefined}
      aria-label={ariaLabel}
      aria-busy="true"
    >
      <noscript>
        <pre className="mermaid-diagram__fallback">
          <code>{code}</code>
        </pre>
      </noscript>
    </div>
  );

  if (ariaLabel) {
    return (
      <figure className="mermaid-diagram">
        <div className="mermaid-diagram__viewport" style={viewportStyle}>
          {body}
        </div>
        {cleanCaption ? <figcaption>{cleanCaption}</figcaption> : null}
      </figure>
    );
  }

  return (
    <div className="mermaid-diagram">
      <div className="mermaid-diagram__viewport" style={viewportStyle}>
        {body}
      </div>
    </div>
  );
}
