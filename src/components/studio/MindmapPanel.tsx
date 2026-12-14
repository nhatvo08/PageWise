"use client";

import { useEffect, useState, useCallback, useId } from "react";
import {
  Sparkles,
  Loader2,
  Download,
  Copy,
  Check,
  ZoomIn,
  ZoomOut,
  Network,
  AlertCircle,
  RefreshCw,
  StickyNote,
  Wrench,
  MessageSquare,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import type { NoteItem, SummaryFormat } from "@/components/viewer/types";

interface SummaryRecord {
  id: string;
  scopeKey: string;
  scopeLabel: string;
  format?: SummaryFormat;
  summaryMarkdown: string;
  mermaidCode: string;
  updatedAt: number;
}

interface MindmapPanelProps {
  documentId: string;
  currentUnit: number;
  currentUnitLabel?: string;
  onNavigate?: (unitIndex: number) => void;
  onAskTutor?: (prompt: string, unitIndex: number) => void;
  onSaveToNote?: (payload: {
    title: string;
    content: string;
    unitIndex: number | null;
    sourceType: "summary";
  }) => Promise<NoteItem | null>;
}

export function MindmapPanel({
  documentId,
  currentUnit,
  currentUnitLabel,
  onNavigate,
  onAskTutor,
  onSaveToNote,
}: MindmapPanelProps) {
  const { t, locale, theme } = useApp();
  const uniqueId = useId().replace(/:/g, "");

  const [summaries, setSummaries] = useState<SummaryRecord[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [scope, setScope] = useState<"book" | "unit">("book");
  const [format, setFormat] = useState<SummaryFormat>("overview");
  const [generating, setGenerating] = useState(false);
  const [repairing, setRepairing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [svgMarkup, setSvgMarkup] = useState<string>("");
  const [mermaidErr, setMermaidErr] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [copied, setCopied] = useState(false);
  const [savedSummaryId, setSavedSummaryId] = useState<string | null>(null);
  const [selectedNodeLabel, setSelectedNodeLabel] = useState<string | null>(
    null
  );

  const loadSummaries = useCallback(async () => {
    const res = await fetch(`/api/summaries?documentId=${documentId}`);
    if (!res.ok) return;
    const data = await res.json();
    const list: SummaryRecord[] = data.summaries || [];
    setSummaries(list);
    if (list.length > 0) {
      setActiveId((prev) =>
        list.some((s) => s.id === prev) ? prev : list[0].id
      );
    }
  }, [documentId]);

  useEffect(() => {
    loadSummaries();
  }, [loadSummaries]);

  const active = summaries.find((s) => s.id === activeId) || null;

  // Render Mermaid diagram whenever active.mermaidCode or theme changes
  useEffect(() => {
    let cancelled = false;
    setSelectedNodeLabel(null);
    async function renderDiagram() {
      if (!active?.mermaidCode) {
        setSvgMarkup("");
        return;
      }
      setMermaidErr(null);
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({
          startOnLoad: false,
          theme: theme === "dark" ? "dark" : "neutral",
          securityLevel: "strict",
          flowchart: { curve: "basis", padding: 14 },
        });
        const renderId = `pw_mm_${uniqueId}_${Date.now()}`;
        const { svg } = await mermaid.render(renderId, active.mermaidCode);
        if (!cancelled) setSvgMarkup(svg);
      } catch (err) {
        if (!cancelled) {
          setMermaidErr(
            err instanceof Error ? err.message : "Mermaid syntax error"
          );
          setSvgMarkup("");
        }
      }
    }
    renderDiagram();
    return () => {
      cancelled = true;
    };
  }, [active?.mermaidCode, theme, uniqueId]);

  const handleGenerate = async (forceRegenerate = false) => {
    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/summaries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          scope,
          format,
          unitIndex: currentUnit,
          forceRegenerate,
          locale,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Summary generation failed");
      await loadSummaries();
      if (data.summary?.id) setActiveId(data.summary.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to generate");
    } finally {
      setGenerating(false);
    }
  };

  const handleRepairMermaid = async () => {
    if (!active || repairing) return;
    setRepairing(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/summaries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "repair_mermaid",
          summaryId: active.id,
          errorMessage: mermaidErr || "Mermaid syntax error",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Repair failed");
      await loadSummaries();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Repair failed");
    } finally {
      setRepairing(false);
    }
  };

  const handleSvgClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    const nodeEl = target?.closest(".node") as HTMLElement | null;
    if (!nodeEl) return;
    const label = (nodeEl.textContent || "").replace(/\s+/g, " ").trim();
    if (label.length >= 2) {
      setSelectedNodeLabel(label);
    }
  };

  const handleDownloadSvg = () => {
    if (!svgMarkup) return;
    const blob = new Blob([svgMarkup], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pagewise_mindmap_${active?.scopeKey || "book"}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyMermaid = () => {
    if (!active?.mermaidCode) return;
    navigator.clipboard.writeText(active.mermaidCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const formats: Array<{ key: SummaryFormat; label: string }> = [
    { key: "overview", label: locale === "vi" ? "Tổng quan" : "Overview" },
    { key: "study_guide", label: "Study Guide" },
    { key: "glossary", label: locale === "vi" ? "Thuật ngữ" : "Glossary" },
    { key: "cheatsheet", label: "Cheat Sheet" },
  ];

  return (
    <div className="flex h-full flex-col">
      {/* Controls */}
      <div
        className="border-b p-3 space-y-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as "book" | "unit")}
            className="rounded-lg border px-2 py-1 outline-none max-w-[165px]"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="book">{t("scopeWholeBook")}</option>
            <option value="unit">
              {currentUnitLabel || `${t("scopeCurrentUnit")} (${currentUnit})`}
            </option>
          </select>

          <button
            type="button"
            disabled={generating}
            onClick={() => handleGenerate(false)}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            {generating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            <span>{t("generateSummary")}</span>
          </button>

          {active && (
            <button
              type="button"
              disabled={generating}
              onClick={() => handleGenerate(true)}
              className="rounded-lg border p-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
              title="Regenerate"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* 4 Summary Formats */}
        <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
          {formats.map((f) => {
            const isSel = format === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setFormat(f.key)}
                className="rounded-lg border px-2 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer transition-colors"
                style={{
                  backgroundColor: isSel
                    ? "var(--accent-soft)"
                    : "var(--bg-elevated)",
                  borderColor: isSel ? "var(--accent)" : "var(--border-subtle)",
                  color: isSel ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>

        {summaries.length > 1 && (
          <select
            value={activeId}
            onChange={(e) => setActiveId(e.target.value)}
            className="w-full rounded-lg border px-2 py-1 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {summaries.map((s) => (
              <option key={s.id} value={s.id}>
                {s.scopeLabel}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
        {errorMsg && (
          <div
            className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {!active ? (
          <div className="py-12 text-center space-y-2">
            <Network
              className="mx-auto h-7 w-7"
              style={{ color: "var(--text-muted)" }}
            />
            <p
              className="text-xs max-w-xs mx-auto"
              style={{ color: "var(--text-secondary)" }}
            >
              {locale === "vi"
                ? "Chọn định dạng học tập (Tổng quan, Study Guide, Thuật ngữ hoặc Cheat Sheet) để AI tạo bản tóm tắt có trích dẫn bấm nhảy trang và Mindmap tương tác."
                : "Choose a study format (Overview, Study Guide, Glossary, or Cheat Sheet) to generate a cited summary and interactive Mindmap."}
            </p>
          </div>
        ) : (
          <>
            {/* Interactive Mindmap Card */}
            <section
              className="rounded-xl border overflow-hidden"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div
                className="flex items-center justify-between border-b px-3 py-2 text-xs"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span className="font-semibold">
                  {t("mindmapSection")}
                  <span
                    className="ml-1.5 text-[10px] font-normal"
                    style={{ color: "var(--text-muted)" }}
                  >
                    ({locale === "vi" ? "bấm vào nhánh để hỏi AI" : "click node to explore"})
                  </span>
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() =>
                      setZoom((z) => Math.max(0.5, +(z - 0.15).toFixed(2)))
                    }
                    className="rounded-md border p-1 cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <ZoomOut className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setZoom((z) => Math.min(2.2, +(z + 0.15).toFixed(2)))
                    }
                    className="rounded-md border p-1 cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <ZoomIn className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyMermaid}
                    className="rounded-md border p-1 cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                    title={t("copyMermaid")}
                  >
                    {copied ? (
                      <Check className="h-3 w-3 text-green-600" />
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                  {svgMarkup && (
                    <button
                      type="button"
                      onClick={handleDownloadSvg}
                      className="rounded-md border p-1 cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-subtle)",
                      }}
                      title={t("downloadSvg")}
                    >
                      <Download className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              <div className="overflow-auto p-4 min-h-[200px]">
                {svgMarkup ? (
                  <div
                    onClick={handleSvgClick}
                    className="[&_.node]:cursor-pointer [&_.node:hover]:opacity-80"
                    style={{
                      transform: `scale(${zoom})`,
                      transformOrigin: "top left",
                    }}
                    dangerouslySetInnerHTML={{ __html: svgMarkup }}
                  />
                ) : mermaidErr ? (
                  <div className="space-y-2.5">
                    <div
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs"
                      style={{
                        backgroundColor: "var(--danger-soft)",
                        color: "var(--danger)",
                      }}
                    >
                      <span className="truncate">
                        {locale === "vi"
                          ? "Sơ đồ gặp lỗi cú pháp Mermaid."
                          : "Mermaid syntax error."}
                      </span>
                      <button
                        type="button"
                        disabled={repairing}
                        onClick={handleRepairMermaid}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-foreground)",
                        }}
                      >
                        {repairing ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <Wrench className="h-3 w-3" />
                        )}
                        <span>
                          {locale === "vi"
                            ? "Tự sửa bằng AI"
                            : "Auto-repair with AI"}
                        </span>
                      </button>
                    </div>
                    <pre
                      className="text-[11px] font-mono whitespace-pre-wrap"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {active.mermaidCode}
                    </pre>
                  </div>
                ) : (
                  <div className="flex h-36 items-center justify-center">
                    <Loader2 className="h-5 w-5 animate-spin" />
                  </div>
                )}
              </div>

              {/* Interactive clicked node action bar */}
              {selectedNodeLabel && onAskTutor && (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 text-xs"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    borderColor: "var(--accent)",
                  }}
                >
                  <span
                    className="font-semibold truncate max-w-[200px]"
                    style={{ color: "var(--accent)" }}
                  >
                    ● {selectedNodeLabel}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const prompt =
                          locale === "vi"
                            ? `Hãy giải thích sâu về nhánh/khái niệm **"${selectedNodeLabel}"** trong tài liệu này, chỉ rõ vị trí trích dẫn trong sách và mối liên hệ với các phần khác.`
                            : `Explain the concept **"${selectedNodeLabel}"** from this document in depth, citing exact sections and explaining how it connects to the broader argument.`;
                        onAskTutor(prompt, currentUnit);
                        setSelectedNodeLabel(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold cursor-pointer"
                      style={{
                        backgroundColor: "var(--accent)",
                        color: "var(--accent-foreground)",
                      }}
                    >
                      <MessageSquare className="h-3 w-3" />
                      <span>
                        {locale === "vi" ? "Hỏi Gia sư AI sâu hơn" : "Ask AI Tutor"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedNodeLabel(null)}
                      className="p-0.5 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </section>

            {/* Structured Summary with LaTeX & Clickable Citations */}
            <section
              className="rounded-xl border p-4"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3
                  className="text-xs font-semibold uppercase tracking-wider"
                  style={{ color: "var(--accent)" }}
                >
                  {active.scopeLabel || t("summarySection")}
                </h3>
                {onSaveToNote && (
                  <button
                    type="button"
                    onClick={async () => {
                      const md = [
                        active.summaryMarkdown,
                        active.mermaidCode
                          ? `\n\n\`\`\`mermaid\n${active.mermaidCode}\n\`\`\``
                          : "",
                      ]
                        .join("")
                        .trim();
                      const matchUnit = active.scopeKey.match(/^unit-(\d+)/);
                      const unitIdx = matchUnit
                        ? parseInt(matchUnit[1], 10)
                        : null;
                      const created = await onSaveToNote({
                        title: `${t("summarySection")}: ${active.scopeLabel}`,
                        content: md,
                        unitIndex: unitIdx,
                        sourceType: "summary",
                      });
                      if (created) {
                        setSavedSummaryId(active.id);
                        setTimeout(() => setSavedSummaryId(null), 2200);
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:opacity-85"
                    style={{
                      backgroundColor:
                        savedSummaryId === active.id
                          ? "var(--accent-soft)"
                          : "var(--bg-secondary)",
                      borderColor:
                        savedSummaryId === active.id
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      color:
                        savedSummaryId === active.id
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  >
                    {savedSummaryId === active.id ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <StickyNote className="h-3 w-3" />
                    )}
                    <span>
                      {savedSummaryId === active.id
                        ? t("savedToNote")
                        : t("saveToNote")}
                    </span>
                  </button>
                )}
              </div>
              <NoteMarkdown
                content={active.summaryMarkdown}
                onNavigate={onNavigate}
              />
            </section>
          </>
        )}
      </div>
    </div>
  );
}
