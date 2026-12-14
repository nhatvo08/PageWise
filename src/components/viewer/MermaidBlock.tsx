"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Maximize2,
  X,
  Code2,
  Eye,
  Copy,
  Check,
  Download,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { useApp, type ThemeMode } from "@/components/providers/AppProvider";

// Global in-memory SVG cache & serialized render queue so multiple diagrams never race
const svgCache = new Map<string, string>();
let renderQueue: Promise<void> = Promise.resolve();
let mermaidCounter = 0;

function detectDiagramType(code: string): string {
  const first = code
    .split("\n")
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith("%%"));
  if (!first) return "mermaid";
  const token = first.split(/[\s(]/)[0];
  return token || "mermaid";
}

function getMermaidThemeConfig(theme: ThemeMode) {
  if (theme === "dark") {
    return {
      theme: "dark" as const,
      themeVariables: {
        primaryColor: "#233b31",
        primaryTextColor: "#eceae4",
        primaryBorderColor: "#5fa88a",
        lineColor: "#8b949e",
        secondaryColor: "#232220",
        tertiaryColor: "#1c1b19",
        background: "#1c1b19",
      },
    };
  }
  if (theme === "sepia") {
    return {
      theme: "base" as const,
      themeVariables: {
        primaryColor: "#eadbc9",
        primaryTextColor: "#2d2419",
        primaryBorderColor: "#7a4b2a",
        lineColor: "#7a5e42",
        secondaryColor: "#f5eedf",
        tertiaryColor: "#fbf6eb",
        background: "#fbf6eb",
      },
    };
  }
  return {
    theme: "base" as const,
    themeVariables: {
      primaryColor: "#e7f0ec",
      primaryTextColor: "#1a1917",
      primaryBorderColor: "#2c5f4b",
      lineColor: "#5c5952",
      secondaryColor: "#f3f2ee",
      tertiaryColor: "#ffffff",
      background: "#ffffff",
    },
  };
}

function renderMermaidQueued(code: string, theme: ThemeMode): Promise<string> {
  const cacheKey = `${theme}::${code}`;
  const cached = svgCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  return new Promise<string>((resolve, reject) => {
    renderQueue = renderQueue
      .catch(() => {})
      .then(async () => {
        const hit = svgCache.get(cacheKey);
        if (hit) {
          resolve(hit);
          return;
        }
        const mermaid = (await import("mermaid")).default;
        const themeCfg = getMermaidThemeConfig(theme);
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          suppressErrorRendering: true,
          fontFamily: "var(--font-sans), Inter, system-ui, sans-serif",
          flowchart: { curve: "basis", htmlLabels: true, padding: 14 },
          sequence: { mirrorActors: false, useMaxWidth: true },
          ...themeCfg,
        });

        const id = `pw_mmd_${++mermaidCounter}_${Date.now()}`;
        try {
          const { svg } = await mermaid.render(id, code);
          svgCache.set(cacheKey, svg);
          resolve(svg);
        } catch (err) {
          // Clean up any stray element created by Mermaid on syntax error
          const stray = document.getElementById(`d${id}`) || document.getElementById(id);
          stray?.remove();
          reject(err);
        }
      });
  });
}

interface MermaidBlockProps {
  code: string;
}

export const MermaidBlock = React.memo(function MermaidBlock({
  code,
}: MermaidBlockProps) {
  const { theme } = useApp();
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(false);
  const [svg, setSvg] = useState<string>(() => svgCache.get(`${theme}::${code}`) || "");
  const [error, setError] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [modalZoom, setModalZoom] = useState(1.1);
  const [copied, setCopied] = useState(false);

  const diagramType = detectDiagramType(code);

  // Lazy trigger render only when scrolled near viewport
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "320px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!inView) return;
    let cancelled = false;
    const cached = svgCache.get(`${theme}::${code}`);
    if (cached) {
      setSvg(cached);
      setError(null);
      setRendering(false);
      return;
    }

    setRendering(true);
    setError(null);
    renderMermaidQueued(code, theme)
      .then((renderedSvg) => {
        if (!cancelled) {
          setSvg(renderedSvg);
          setRendering(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Mermaid render error");
          setRendering(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [inView, code, theme]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen]);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const handleDownloadSvg = () => {
    if (!svg) return;
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pagewise_${diagramType}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <div
        ref={wrapperRef}
        className="my-5 rounded-xl border overflow-hidden font-sans not-prose"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {/* Header Bar */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px]"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <div className="flex items-center gap-2">
            <span
              className="rounded px-1.5 py-0.5 font-mono font-semibold"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              mermaid
            </span>
            <span className="font-mono opacity-80">{diagramType}</span>
          </div>

          <div className="flex items-center gap-1">
            {!showSource && svg && (
              <>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.15).toFixed(2)))}
                  className="rounded p-1 hover:opacity-80 cursor-pointer"
                  title="Zoom out"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="font-mono text-[10px] w-9 text-center">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.15).toFixed(2)))}
                  className="rounded p-1 hover:opacity-80 cursor-pointer"
                  title="Zoom in"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
                {zoom !== 1 && (
                  <button
                    type="button"
                    onClick={() => setZoom(1)}
                    className="rounded p-1 hover:opacity-80 cursor-pointer"
                    title="Reset zoom"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setModalZoom(1.1);
                    setFullscreen(true);
                  }}
                  className="rounded p-1 hover:opacity-80 cursor-pointer"
                  title="Xem toàn màn hình"
                >
                  <Maximize2 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSvg}
                  className="rounded p-1 hover:opacity-80 cursor-pointer"
                  title="Tải xuống SVG"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setShowSource((s) => !s)}
              className="rounded px-1.5 py-0.5 inline-flex items-center gap-1 hover:opacity-80 cursor-pointer"
              title={showSource ? "Xem sơ đồ" : "Xem mã nguồn"}
            >
              {showSource ? (
                <>
                  <Eye className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Diagram</span>
                </>
              ) : (
                <>
                  <Code2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Code</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleCopy}
              className="rounded p-1 hover:opacity-80 cursor-pointer"
              title="Copy Mermaid"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-green-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Body */}
        {showSource ? (
          <pre
            className="m-0 p-4 overflow-x-auto text-xs font-mono leading-relaxed"
            style={{
              backgroundColor: "var(--bg-primary)",
              color: "var(--text-primary)",
              border: "none",
              borderRadius: 0,
            }}
          >
            <code>{code}</code>
          </pre>
        ) : rendering ? (
          <div className="flex h-36 items-center justify-center gap-2 text-xs" style={{ color: "var(--text-muted)" }}>
            <Loader2 className="h-4 w-4 animate-spin" style={{ color: "var(--accent)" }} />
            <span>Đang vẽ sơ đồ...</span>
          </div>
        ) : error ? (
          <div className="p-3.5 space-y-2">
            <div
              className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger)",
              }}
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Không thể render sơ đồ Mermaid: {error}</span>
            </div>
            <pre
              className="m-0 p-3 rounded-lg overflow-x-auto text-xs font-mono"
              style={{ backgroundColor: "var(--bg-secondary)" }}
            >
              <code>{code}</code>
            </pre>
          </div>
        ) : svg ? (
          <div className="overflow-auto p-4 flex justify-center">
            <div
              className="mermaid-svg-host transition-transform origin-top"
              style={{
                transform: zoom === 1 ? undefined : `scale(${zoom})`,
              }}
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          </div>
        ) : (
          <div className="h-28" />
        )}
      </div>

      {/* Fullscreen Lightbox Modal */}
      {fullscreen && svg && (
        <div
          className="fixed inset-0 z-50 flex flex-col p-4 sm:p-6"
          style={{ backgroundColor: "rgba(0,0,0,0.72)" }}
          onClick={() => setFullscreen(false)}
        >
          <div
            className="mx-auto flex h-full w-full max-w-6xl flex-col rounded-2xl border overflow-hidden shadow-2xl"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-strong)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center justify-between border-b px-4 py-2.5 text-xs"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <span className="font-mono font-semibold">
                Mermaid · {diagramType}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setModalZoom((z) => Math.max(0.4, +(z - 0.2).toFixed(2)))}
                  className="rounded-lg border p-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <span className="font-mono w-12 text-center">
                  {Math.round(modalZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setModalZoom((z) => Math.min(3.5, +(z + 0.2).toFixed(2)))}
                  className="rounded-lg border p-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={handleDownloadSvg}
                  className="rounded-lg border px-2.5 py-1.5 inline-flex items-center gap-1 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>SVG</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFullscreen(false)}
                  className="rounded-lg border p-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-6 flex items-start justify-center">
              <div
                style={{
                  transform: `scale(${modalZoom})`,
                  transformOrigin: "top center",
                }}
                dangerouslySetInnerHTML={{ __html: svg }}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
});
