"use client";

import { useEffect, useRef, useState } from "react";
import {
  Sparkles,
  Table,
  Layers,
  Image as ImageIcon,
  MessageSquare,
  StickyNote,
  Copy,
  Check,
  X,
  Loader2,
  AlertCircle,
  Send,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import type { NoteItem, NoteSourceType } from "@/contracts";
import { analyzeVisionImageApi } from "../api";
import type { VisionAction, VisionCaptureRequest } from "../schemas";

interface VisionQuickCardProps {
  documentId: string;
  capture: VisionCaptureRequest | null;
  onClose: () => void;
  onContinueInChat: (payload: {
    imageDataUrl: string;
    prompt: string;
    unitIndex: number;
  }) => void;
  onSaveToNote: (payload: {
    title: string;
    content: string;
    unitIndex: number | null;
    sourceType: NoteSourceType;
  }) => Promise<NoteItem | null>;
  onCreateFlashcardFromText: (
    front: string,
    back: string,
    unitIndex: number
  ) => void;
  onOpenImageOcclusion?: (capture: VisionCaptureRequest) => void;
  onFlashcardSaved?: () => void;
}

export function VisionQuickCard({
  documentId,
  capture,
  onClose,
  onContinueInChat,
  onSaveToNote,
  onCreateFlashcardFromText,
  onOpenImageOcclusion,
  onFlashcardSaved,
}: VisionQuickCardProps) {
  const { t, locale } = useApp();
  const [action, setAction] = useState<VisionAction>("explain_diagram");
  const [customPrompt, setCustomPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultMd, setResultMd] = useState("");
  const [flashcard, setFlashcard] = useState<{
    front: string;
    back: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [savedNote, setSavedNote] = useState(false);
  const [savedCard, setSavedCard] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [savingCard, setSavingCard] = useState(false);
  const reqIdRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      reqIdRef.current += 1;
    };
  }, []);

  const runAnalysis = async (
    targetCapture: VisionCaptureRequest,
    nextAction: VisionAction,
    promptOverride?: string
  ) => {
    const reqId = ++reqIdRef.current;
    setAction(nextAction);
    setLoading(true);
    setError(null);
    setResultMd("");
    setFlashcard(null);
    setSavedNote(false);
    setSavedCard(false);

    try {
      const res = await analyzeVisionImageApi({
        documentId,
        unitIndex: targetCapture.unitIndex,
        unitLabel: targetCapture.unitLabel,
        action: nextAction,
        imageDataUrl: targetCapture.imageDataUrl,
        customPrompt: promptOverride ?? customPrompt,
        locale,
      });
      if (!mountedRef.current || reqId !== reqIdRef.current) return;
      setResultMd(res.markdown || "");
      setFlashcard(res.flashcard || null);
    } catch (err) {
      if (!mountedRef.current || reqId !== reqIdRef.current) return;
      setError(err instanceof Error ? err.message : "Vision analysis failed");
    } finally {
      if (mountedRef.current && reqId === reqIdRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (!capture) {
      reqIdRef.current += 1;
      return;
    }
    const initAction = capture.initialAction || "explain_diagram";
    setCustomPrompt("");
    void runAnalysis(capture, initAction, "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capture]);

  if (!capture) return null;

  const handleSaveCardDirect = async () => {
    if (savingCard || savedCard) return;
    if (!flashcard) {
      onCreateFlashcardFromText(
        locale === "vi"
          ? `Giải thích hình ảnh tại ${capture.unitLabel}`
          : `Explain visual at ${capture.unitLabel}`,
        resultMd.slice(0, 1400),
        capture.unitIndex
      );
      onClose();
      return;
    }

    setSavingCard(true);
    setError(null);
    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          front: flashcard.front,
          back: flashcard.back,
          unitIndex: capture.unitIndex,
          unitLabel: capture.unitLabel,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          data.error ||
            (locale === "vi"
              ? "Không thể lưu thẻ nhớ."
              : "Failed to save flashcard.")
        );
      }
      if (mountedRef.current) {
        setSavedCard(true);
      }
      onFlashcardSaved?.();
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err instanceof Error
            ? err.message
            : locale === "vi"
              ? "Không thể lưu thẻ nhớ."
              : "Failed to save flashcard."
        );
      }
    } finally {
      if (mountedRef.current) {
        setSavingCard(false);
      }
    }
  };

  const handleSaveNote = async () => {
    if (savingNote || savedNote || !resultMd.trim()) return;
    setSavingNote(true);
    setError(null);
    try {
      const title =
        locale === "vi"
          ? `Phân tích hình ảnh — ${capture.unitLabel}`
          : `Visual Analysis — ${capture.unitLabel}`;
      const created = await onSaveToNote({
        title,
        content: resultMd,
        unitIndex: capture.unitIndex,
        sourceType: "ai_chat",
      });
      if (mountedRef.current) {
        if (created) {
          setSavedNote(true);
        } else {
          setError(
            locale === "vi"
              ? "Không thể lưu ghi chú."
              : "Failed to save note."
          );
        }
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(
          err instanceof Error
            ? err.message
            : locale === "vi"
              ? "Không thể lưu ghi chú."
              : "Failed to save note."
        );
      }
    } finally {
      if (mountedRef.current) {
        setSavingNote(false);
      }
    }
  };

  const actions: Array<{
    key: VisionAction;
    label: string;
    icon: typeof Sparkles;
  }> = [
    {
      key: "explain_diagram",
      label: locale === "vi" ? "Giải thích biểu đồ" : "Explain Diagram",
      icon: Sparkles,
    },
    {
      key: "extract_table_latex",
      label: locale === "vi" ? "Trích bảng / LaTeX" : "Extract Table / LaTeX",
      icon: Table,
    },
    {
      key: "create_flashcard",
      label: locale === "vi" ? "Tạo Flashcard" : "Create Flashcard",
      icon: Layers,
    },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.48)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] rounded-2xl border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between gap-2 border-b px-4 py-3 shrink-0"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles
              className="h-4 w-4 shrink-0"
              style={{ color: "var(--accent)" }}
            />
            <span className="text-sm font-bold truncate">
              {locale === "vi" ? "AI Vision Studio" : "AI Vision Studio"}
            </span>
            <span
              className="rounded-md px-1.5 py-0.5 text-[11px] font-medium shrink-0"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
            >
              {capture.unitLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 cursor-pointer hover:opacity-70"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {/* Captured Thumbnail + Action Tabs */}
          <div className="flex flex-col sm:flex-row gap-3 items-start">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={capture.imageDataUrl}
              alt={capture.unitLabel}
              className="max-h-36 max-w-[220px] rounded-xl border object-contain shrink-0"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            />
            <div className="flex-1 space-y-2 w-full">
              <div className="flex flex-wrap gap-1.5">
                {actions.map((a) => {
                  const Icon = a.icon;
                  const active = action === a.key;
                  return (
                    <button
                      key={a.key}
                      type="button"
                      disabled={loading}
                      onClick={() => void runAnalysis(capture, a.key)}
                      className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer transition-colors disabled:opacity-50"
                      style={{
                        backgroundColor: active
                          ? "var(--accent-soft)"
                          : "var(--bg-primary)",
                        borderColor: active
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: active
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{a.label}</span>
                    </button>
                  );
                })}
                {onOpenImageOcclusion && (
                  <button
                    type="button"
                    onClick={() => onOpenImageOcclusion(capture)}
                    className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors hover:opacity-90"
                    style={{
                      backgroundColor: "rgba(234, 88, 12, 0.12)",
                      borderColor: "rgba(234, 88, 12, 0.45)",
                      color: "#c2410c",
                    }}
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    <span>
                      {locale === "vi"
                        ? "Che nhãn (Occlusion)"
                        : "Image Occlusion"}
                    </span>
                  </button>
                )}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!customPrompt.trim() || loading) return;
                  void runAnalysis(capture, "custom", customPrompt.trim());
                }}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder={
                    locale === "vi"
                      ? "Hỏi thêm câu hỏi riêng về hình này..."
                      : "Ask a custom question about this image..."
                  }
                  className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                <button
                  type="submit"
                  disabled={!customPrompt.trim() || loading}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-foreground)",
                  }}
                >
                  <Send className="h-3 w-3" />
                </button>
              </form>
            </div>
          </div>

          {/* Result Area */}
          {loading && (
            <div
              className="flex items-center justify-center gap-2 rounded-xl border py-10 text-xs"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Loader2
                className="h-4 w-4 animate-spin"
                style={{ color: "var(--accent)" }}
              />
              <span>
                {locale === "vi"
                  ? "AI đang đọc và phân tích hình ảnh..."
                  : "Analyzing visual content with AI..."}
              </span>
            </div>
          )}

          {error && (
            <div
              className="flex items-start gap-2 rounded-xl px-3.5 py-3 text-xs"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger)",
              }}
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {!loading && resultMd && (
            <div
              className="rounded-xl border p-4 reader-prose text-sm leading-relaxed"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <RichMarkdown content={resultMd} enableRichBlocks bare />
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t px-4 py-2.5 shrink-0"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => {
              onContinueInChat({
                imageDataUrl: capture.imageDataUrl,
                prompt:
                  customPrompt.trim() ||
                  (locale === "vi"
                    ? `Hãy giải thích chi tiết thêm về hình ảnh này tại ${capture.unitLabel}.`
                    : `Explain this image from ${capture.unitLabel} in more detail.`),
                unitIndex: capture.unitIndex,
              });
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            <span>
              {locale === "vi" ? "Đưa ảnh vào AI Chat" : "Send to AI Chat"}
            </span>
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            {resultMd && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(resultMd)?.catch(() => {});
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-green-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>{copied ? t("copied") : t("copyMarkdown")}</span>
                </button>

                <button
                  type="button"
                  disabled={savedNote || savingNote}
                  onClick={() => void handleSaveNote()}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer disabled:opacity-60"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {savingNote ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : savedNote ? (
                    <Check className="h-3.5 w-3.5 text-green-600" />
                  ) : (
                    <StickyNote className="h-3.5 w-3.5" />
                  )}
                  <span>{savedNote ? t("savedToNote") : t("saveToNote")}</span>
                </button>

                <button
                  type="button"
                  disabled={savedCard || savingCard}
                  onClick={() => void handleSaveCardDirect()}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-foreground)",
                  }}
                >
                  {savingCard ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : savedCard ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Layers className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {savedCard
                      ? locale === "vi"
                        ? "Đã lưu thẻ"
                        : "Saved"
                      : t("actionFlashcard")}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
