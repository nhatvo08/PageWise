"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  Layers,
  Loader2,
  Copy,
  Check,
  X,
  BookOpen,
  AlertCircle,
  StickyNote,
  ArrowRight,
  CheckSquare,
  Square,
  FileText,
  Search,
  Maximize2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import { createNoteApi, runCrossDocAiApi } from "../api";
import type { NoteItem } from "@/contracts";

const MAX_SELECTED_DOCS = 8;
const MAX_SELECTED_NOTES = 20;

interface DocSummary {
  id: string;
  title: string;
}

interface NoteSummary {
  id: string;
  title: string;
  hasContent?: boolean;
}

interface CrossDocSynthesisPanelProps {
  docs: DocSummary[];
  notes?: NoteSummary[];
  selectedNoteIds: string[];
  selectedDocIds: string[];
  onToggleDoc: (docId: string) => void;
  onToggleNote?: (noteId: string) => void;
  onClearSelection: () => void;
  onNoteSaved?: (note: NoteItem) => void;
  onOpenWikiLink?: (targetTitle: string, heading?: string) => void;
  onOpenDocument?: (docId: string) => void;
  onClickTag?: (tag: string) => void;
  variant?: "default" | "sidebar";
}

export function CrossDocSynthesisPanel({
  docs,
  notes = [],
  selectedNoteIds,
  selectedDocIds,
  onToggleDoc,
  onToggleNote,
  onClearSelection,
  onNoteSaved,
  onOpenWikiLink,
  onOpenDocument,
  onClickTag,
  variant = "default",
}: CrossDocSynthesisPanelProps) {
  const { t, locale } = useApp();
  const [focusTopic, setFocusTopic] = useState("");
  const [sourceQuery, setSourceQuery] = useState("");
  const [loadingAction, setLoadingAction] = useState<
    "compare_synthesize" | "interleaved_flashcards" | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [markdownResult, setMarkdownResult] = useState<string | null>(null);
  const [resultModalOpen, setResultModalOpen] = useState(false);

  useEffect(() => {
    if (!resultModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setResultModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [resultModalOpen]);
  const [createdCardsCount, setCreatedCardsCount] = useState<number | null>(
    null
  );
  const [copied, setCopied] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [savedNoteMsg, setSavedNoteMsg] = useState(false);

  const isSidebar = variant === "sidebar";
  const totalSelected = selectedNoteIds.length + selectedDocIds.length;
  const docsAtCap = selectedDocIds.length >= MAX_SELECTED_DOCS;
  const notesAtCap = selectedNoteIds.length >= MAX_SELECTED_NOTES;
  const canRun = totalSelected >= 2 && !loadingAction;

  const filteredDocs = useMemo(() => {
    const q = sourceQuery.trim().toLowerCase();
    if (!q) return docs;
    return docs.filter((d) => d.title.toLowerCase().includes(q));
  }, [docs, sourceQuery]);

  const filteredNotes = useMemo(() => {
    const q = sourceQuery.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((n) => (n.title || "Untitled").toLowerCase().includes(q));
  }, [notes, sourceQuery]);

  const runAction = async (
    action: "compare_synthesize" | "interleaved_flashcards"
  ) => {
    if (!canRun) return;
    setLoadingAction(action);
    setError(null);
    setSavedNoteMsg(false);
    if (action === "compare_synthesize") {
      setMarkdownResult(null);
    } else {
      setCreatedCardsCount(null);
    }

    try {
      const data = await runCrossDocAiApi({
        action,
        noteIds: selectedNoteIds.slice(0, MAX_SELECTED_NOTES),
        documentIds: selectedDocIds.slice(0, MAX_SELECTED_DOCS),
        focusTopic: focusTopic.trim(),
        count: 8,
        locale,
      });

      if (action === "compare_synthesize") {
        setMarkdownResult(data.markdown || "");
      } else {
        setCreatedCardsCount(data.flashcards?.length || 0);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cross-document AI failed");
    } finally {
      setLoadingAction(null);
    }
  };

  const handleSaveSynthesisToNote = async () => {
    if (!markdownResult || savingNote) return;
    const targetDocId = selectedDocIds[0] ?? null;

    setSavingNote(true);
    try {
      const title = focusTopic.trim()
        ? locale === "vi"
          ? `Tổng hợp liên tài liệu: ${focusTopic.trim()}`
          : `Cross-Doc Synthesis: ${focusTopic.trim()}`
        : locale === "vi"
          ? `Tổng hợp liên tài liệu (${totalSelected} nguồn)`
          : `Cross-Doc Synthesis (${totalSelected} sources)`;

      const { note } = await createNoteApi({
        documentId: targetDocId,
        title: title.slice(0, 160),
        content: markdownResult,
        category: "key_idea",
        tags: ["cross-doc", "synthesis"],
        unitIndex: null,
        unitLabel: "",
        sourceType: "summary",
      });
      setSavedNoteMsg(true);
      onNoteSaved?.(note);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save note");
    } finally {
      setSavingNote(false);
    }
  };

  const handleCopyMarkdown = () => {
    if (!markdownResult || !navigator.clipboard?.writeText) return;
    navigator.clipboard
      .writeText(markdownResult)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => {});
  };

  const handleClearAll = () => {
    onClearSelection();
    setMarkdownResult(null);
    setResultModalOpen(false);
    setCreatedCardsCount(null);
    setSavedNoteMsg(false);
    setError(null);
  };

  const statusBanners = (
    <>
      {error && (
        <div
          className="flex items-start justify-between gap-2 rounded-xl px-2.5 py-2 text-xs"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger)",
          }}
        >
          <div className="flex min-w-0 items-start gap-1.5">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="break-words">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            className="shrink-0 cursor-pointer hover:opacity-75"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {createdCardsCount !== null && (
        <div
          className="rounded-xl border p-2.5 text-xs font-medium space-y-2"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--accent)",
            color: "var(--accent)",
          }}
        >
          <div className="flex items-start gap-1.5">
            <Layers className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span className="leading-relaxed">
              {locale === "vi"
                ? `Đã tạo ${createdCardsCount} thẻ Flashcard ôn tập xen kẽ từ các nguồn đã chọn!`
                : `Created ${createdCardsCount} interleaved flashcards from your selected sources!`}
            </span>
          </div>
          <Link
            href="/flashcards"
            className="inline-flex w-full items-center justify-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <span>{locale === "vi" ? "Ôn tập ngay" : "Review now"}</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      )}

      {markdownResult && (
        <div
          className="rounded-xl border p-2.5 space-y-2 min-w-0"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div
            className="flex flex-wrap items-center justify-between gap-1.5 border-b pb-2"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <span
              className="text-[11px] font-bold truncate"
              style={{ color: "var(--accent)" }}
            >
              {locale === "vi" ? "Kết quả tổng hợp AI" : "AI Synthesis Result"}
            </span>
            <div className="flex flex-wrap items-center gap-1">
              {isSidebar && (
                <button
                  type="button"
                  onClick={() => setResultModalOpen(true)}
                  className="rounded-md border p-1 cursor-pointer hover:opacity-80"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                  title={locale === "vi" ? "Mở xem toàn màn hình" : "Expand preview"}
                >
                  <Maximize2 className="h-3 w-3" />
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyMarkdown}
                className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium cursor-pointer hover:opacity-80"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                {copied ? (
                  <Check className="h-3 w-3 text-green-600" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>{copied ? t("copied") : t("copyMarkdown")}</span>
              </button>
              <button
                type="button"
                disabled={savingNote || savedNoteMsg}
                onClick={() => void handleSaveSynthesisToNote()}
                className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer disabled:opacity-60 hover:opacity-85"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  borderColor: "var(--accent)",
                  color: "var(--accent)",
                }}
              >
                {savingNote ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : savedNoteMsg ? (
                  <Check className="h-3 w-3" />
                ) : (
                  <StickyNote className="h-3 w-3" />
                )}
                <span>{savedNoteMsg ? t("savedToNote") : t("saveToNote")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMarkdownResult(null);
                  setResultModalOpen(false);
                }}
                className="rounded p-0.5 cursor-pointer opacity-70 hover:opacity-100"
                aria-label={t("aiDismissResult")}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="reader-prose text-xs leading-relaxed max-h-[420px] overflow-y-auto overflow-x-auto pr-1 break-words">
            <RichMarkdown
              content={markdownResult}
              enableRichBlocks
              enableObsidian
              enableUnitLinks
              onOpenWikiLink={onOpenWikiLink}
              onOpenDocument={onOpenDocument}
              onClickTag={onClickTag}
              bare
            />
          </div>
        </div>
      )}
    </>
  );

  if (isSidebar) {
    return (
      <div className="flex h-full min-h-0 w-full flex-col overflow-hidden">
        {/* Pinned Sidebar Header matching VaultFileTree / VaultSearchPanel */}
        <div
          className="border-b px-2.5 py-2 space-y-2 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center justify-between gap-1.5">
            <div
              className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              <Sparkles
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <span className="truncate">{t("crossDocMode")}</span>
            </div>
            {totalSelected > 0 && (
              <button
                type="button"
                onClick={handleClearAll}
                className="shrink-0 text-[10px] font-medium cursor-pointer hover:underline"
                style={{ color: "var(--text-muted)" }}
              >
                {locale === "vi" ? "Bỏ chọn" : "Clear"}
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1">
            <span
              className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold"
              style={{
                backgroundColor:
                  totalSelected >= 2 ? "var(--accent-soft)" : "var(--bg-elevated)",
                color:
                  totalSelected >= 2 ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              {selectedDocIds.length} {locale === "vi" ? "tài liệu" : "docs"} ·{" "}
              {selectedNoteIds.length} {locale === "vi" ? "ghi chú" : "notes"}
            </span>
            <span
              className="text-[10px]"
              style={{ color: "var(--text-muted)" }}
            >
              {totalSelected >= 2
                ? locale === "vi"
                  ? "Sẵn sàng chạy AI"
                  : "Ready"
                : locale === "vi"
                  ? "Cần ≥ 2 nguồn"
                  : "Pick ≥ 2"}
            </span>
          </div>

          {(docs.length > 4 || notes.length > 5) && (
            <div
              className="flex items-center gap-1.5 rounded-lg border px-2 py-1"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Search
                className="h-3 w-3 shrink-0"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="text"
                value={sourceQuery}
                onChange={(e) => setSourceQuery(e.target.value)}
                placeholder={
                  locale === "vi"
                    ? "Lọc tài liệu / ghi chú..."
                    : "Filter docs / notes..."
                }
                className="w-full min-w-0 bg-transparent text-xs outline-none"
                style={{ color: "var(--text-primary)" }}
              />
              {sourceQuery && (
                <button
                  type="button"
                  onClick={() => setSourceQuery("")}
                  className="shrink-0 cursor-pointer opacity-60 hover:opacity-100"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Source Pickers + Results */}
        <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2.5 space-y-3">
          {statusBanners}

          {!markdownResult && !error && createdCardsCount === null && (
            <p
              className="text-[11px] leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              {t("crossDocSelectHint")}
            </p>
          )}

          {/* Documents checklist */}
          {docs.length > 0 && (
            <div className="space-y-1">
              <div
                className="flex items-center justify-between px-1 text-[10px] font-bold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                <span>
                  {locale === "vi" ? "Tài liệu" : "Documents"} ({selectedDocIds.length}/{MAX_SELECTED_DOCS})
                </span>
              </div>
              <div className="space-y-0.5 max-h-44 overflow-y-auto pr-0.5">
                {filteredDocs.length === 0 ? (
                  <p
                    className="px-2 py-1.5 text-[11px] italic"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {locale === "vi" ? "Không khớp tài liệu nào" : "No matching docs"}
                  </p>
                ) : (
                  filteredDocs.map((d) => {
                    const checked = selectedDocIds.includes(d.id);
                    const disabled = !checked && docsAtCap;
                    return (
                      <button
                        key={d.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => !disabled && onToggleDoc(d.id)}
                        className="flex w-full min-w-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        style={{
                          backgroundColor: checked
                            ? "var(--accent-soft)"
                            : undefined,
                          color: checked
                            ? "var(--accent)"
                            : "var(--text-primary)",
                        }}
                        title={
                          disabled
                            ? locale === "vi"
                              ? `Tối đa ${MAX_SELECTED_DOCS} tài liệu`
                              : `Maximum ${MAX_SELECTED_DOCS} documents`
                            : d.title
                        }
                      >
                        {checked ? (
                          <CheckSquare
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: "var(--accent)" }}
                          />
                        ) : (
                          <Square className="h-3.5 w-3.5 shrink-0 opacity-45" />
                        )}
                        <BookOpen className="h-3 w-3 shrink-0 opacity-70" />
                        <span className="min-w-0 flex-1 truncate">{d.title}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* Notes checklist */}
          {onToggleNote && (
            <div className="space-y-1">
              <div
                className="flex items-center justify-between px-1 text-[10px] font-bold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                <span>
                  {t("filterNotesOnly")} ({selectedNoteIds.length}/{MAX_SELECTED_NOTES})
                </span>
              </div>
              <div className="space-y-0.5 max-h-56 overflow-y-auto pr-0.5">
                {filteredNotes.length === 0 ? (
                  <p
                    className="px-2 py-1.5 text-[11px] italic"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {locale === "vi" ? "Chưa có ghi chú phù hợp" : "No matching notes"}
                  </p>
                ) : (
                  filteredNotes.map((n) => {
                    const checked = selectedNoteIds.includes(n.id);
                    const isEmpty = n.hasContent === false;
                    const disabled = isEmpty || (!checked && notesAtCap);
                    const label = n.title.trim() || "Untitled";
                    return (
                      <button
                        key={n.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => !disabled && onToggleNote(n.id)}
                        className="flex w-full min-w-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-[var(--bg-hover)] cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        style={{
                          backgroundColor: checked
                            ? "var(--accent-soft)"
                            : undefined,
                          color: checked
                            ? "var(--accent)"
                            : "var(--text-primary)",
                        }}
                        title={
                          isEmpty
                            ? locale === "vi"
                              ? "Ghi chú đang trống, chưa thể tổng hợp"
                              : "Empty note cannot be synthesized"
                            : disabled
                              ? locale === "vi"
                                ? `Tối đa ${MAX_SELECTED_NOTES} ghi chú`
                                : `Maximum ${MAX_SELECTED_NOTES} notes`
                              : label
                        }
                      >
                        {checked ? (
                          <CheckSquare
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: "var(--accent)" }}
                          />
                        ) : (
                          <Square className="h-3.5 w-3.5 shrink-0 opacity-45" />
                        )}
                        <FileText className="h-3 w-3 shrink-0 opacity-65" />
                        <span className="min-w-0 flex-1 truncate">{label}</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Pinned Bottom Action Controls (never overflows narrow sidebar) */}
        <div
          className="border-t p-2.5 space-y-2 shrink-0"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <input
            type="text"
            value={focusTopic}
            onChange={(e) => setFocusTopic(e.target.value)}
            placeholder={t("crossDocFocusPlaceholder")}
            className="w-full min-w-0 rounded-lg border px-2.5 py-1.5 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />

          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              disabled={!canRun}
              onClick={() => void runAction("compare_synthesize")}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-45"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {loadingAction === "compare_synthesize" ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">{t("crossDocCompareBtn")}</span>
            </button>

            <button
              type="button"
              disabled={!canRun}
              onClick={() => void runAction("interleaved_flashcards")}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer hover:opacity-85 disabled:opacity-45"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
            >
              {loadingAction === "interleaved_flashcards" ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              ) : (
                <Layers className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">{t("crossDocInterleavedBtn")}</span>
            </button>
          </div>
        </div>

        {/* Full-width Result Reader Modal */}
        {resultModalOpen && markdownResult && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
            style={{ backgroundColor: "rgba(0,0,0,0.45)" }}
            onClick={() => setResultModalOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl border shadow-2xl overflow-hidden"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
              }}
            >
              <div
                className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3 shrink-0"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div className="flex items-center gap-2 text-sm font-bold">
                  <Sparkles className="h-4 w-4" style={{ color: "var(--accent)" }} />
                  <span>
                    {locale === "vi"
                      ? "Kết quả So sánh & Tổng hợp liên tài liệu"
                      : "Cross-Document Comparison & Synthesis"}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyMarkdown}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-primary)",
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
                    disabled={savingNote || savedNoteMsg}
                    onClick={() => void handleSaveSynthesisToNote()}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer disabled:opacity-60"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-foreground)",
                    }}
                  >
                    {savingNote ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : savedNoteMsg ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <StickyNote className="h-3.5 w-3.5" />
                    )}
                    <span>{savedNoteMsg ? t("savedToNote") : t("saveToNote")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setResultModalOpen(false)}
                    className="rounded-lg p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto px-6 py-4 reader-prose text-sm leading-relaxed">
                <RichMarkdown
                  content={markdownResult}
                  enableRichBlocks
                  enableObsidian
                  enableUnitLinks
                  onOpenWikiLink={onOpenWikiLink}
                  onOpenDocument={onOpenDocument}
                  onClickTag={onClickTag}
                  bare
                />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Default standalone card variant (responsive, zero overflow)
  return (
    <section
      className="min-w-0 w-full rounded-2xl border p-4 space-y-3 overflow-hidden"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--accent)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Sparkles className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
          <h2 className="text-sm font-bold">{t("crossDocMode")}</h2>
          <span
            className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            {selectedNoteIds.length} {locale === "vi" ? "ghi chú" : "notes"} ·{" "}
            {selectedDocIds.length} {locale === "vi" ? "tài liệu" : "docs"}
          </span>
        </div>

        {totalSelected > 0 && (
          <button
            type="button"
            onClick={handleClearAll}
            className="text-xs font-medium cursor-pointer hover:underline"
            style={{ color: "var(--text-muted)" }}
          >
            {locale === "vi" ? "Bỏ chọn tất cả" : "Clear selection"}
          </button>
        )}
      </div>

      <p className="text-xs" style={{ color: "var(--text-secondary)" }}>
        {t("crossDocSelectHint")}
      </p>

      {docs.length > 0 && (
        <div className="space-y-1.5">
          <div
            className="text-[11px] font-medium"
            style={{ color: "var(--text-muted)" }}
          >
            {t("crossDocDocsPicker")} ({selectedDocIds.length}/{MAX_SELECTED_DOCS})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {docs.map((d) => {
              const active = selectedDocIds.includes(d.id);
              const disabled = !active && docsAtCap;
              return (
                <button
                  key={d.id}
                  type="button"
                  disabled={disabled}
                  title={
                    disabled
                      ? locale === "vi"
                        ? `Tối đa ${MAX_SELECTED_DOCS} tài liệu`
                        : `Maximum ${MAX_SELECTED_DOCS} documents`
                      : d.title
                  }
                  onClick={() => !disabled && onToggleDoc(d.id)}
                  className="inline-flex max-w-full sm:max-w-[260px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-primary)",
                    borderColor: active
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <BookOpen className="h-3 w-3 shrink-0" />
                  <span className="truncate">{d.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {notes.length > 0 && onToggleNote && (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="text-[11px] font-medium"
              style={{ color: "var(--text-muted)" }}
            >
              {locale === "vi" ? "Chọn ghi chú để đối chiếu:" : "Select notes to compare:"} ({selectedNoteIds.length}/{MAX_SELECTED_NOTES})
            </div>
            {notes.length > 6 && (
              <div
                className="flex items-center gap-1 rounded-lg border px-2 py-0.5 w-48"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Search className="h-3 w-3 shrink-0 opacity-60" />
                <input
                  type="text"
                  value={sourceQuery}
                  onChange={(e) => setSourceQuery(e.target.value)}
                  placeholder={locale === "vi" ? "Lọc ghi chú..." : "Filter notes..."}
                  className="w-full bg-transparent text-[11px] outline-none"
                />
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-44 overflow-y-auto">
            {filteredNotes.map((n) => {
              const active = selectedNoteIds.includes(n.id);
              const isEmpty = n.hasContent === false;
              const disabled = isEmpty || (!active && notesAtCap);
              return (
                <button
                  key={n.id}
                  type="button"
                  disabled={disabled}
                  title={
                    isEmpty
                      ? locale === "vi"
                        ? "Ghi chú đang trống, chưa thể tổng hợp"
                        : "Empty note cannot be synthesized"
                      : disabled
                        ? locale === "vi"
                          ? `Tối đa ${MAX_SELECTED_NOTES} ghi chú`
                          : `Maximum ${MAX_SELECTED_NOTES} notes`
                        : n.title || "Untitled"
                  }
                  onClick={() => !disabled && onToggleNote(n.id)}
                  className="inline-flex max-w-full sm:max-w-[240px] items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-primary)",
                    borderColor: active
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {active ? (
                    <CheckSquare className="h-3 w-3 shrink-0" />
                  ) : (
                    <Square className="h-3 w-3 shrink-0 opacity-50" />
                  )}
                  <FileText className="h-3 w-3 shrink-0 opacity-70" />
                  <span className="truncate">{n.title || "Untitled"}</span>
                  {isEmpty && (
                    <span className="text-[10px] opacity-70 shrink-0">
                      ({locale === "vi" ? "trống" : "empty"})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <input
          type="text"
          value={focusTopic}
          onChange={(e) => setFocusTopic(e.target.value)}
          placeholder={t("crossDocFocusPlaceholder")}
          className="flex-1 min-w-0 sm:min-w-[200px] w-full sm:w-auto rounded-xl border px-3 py-1.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
        />
        <button
          type="button"
          disabled={!canRun}
          onClick={() => void runAction("compare_synthesize")}
          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-45"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {loadingAction === "compare_synthesize" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Sparkles className="h-3.5 w-3.5" />
          )}
          <span>{t("crossDocCompareBtn")}</span>
        </button>

        <button
          type="button"
          disabled={!canRun}
          onClick={() => void runAction("interleaved_flashcards")}
          className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer hover:opacity-85 disabled:opacity-45"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--accent)",
            color: "var(--accent)",
          }}
        >
          {loadingAction === "interleaved_flashcards" ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Layers className="h-3.5 w-3.5" />
          )}
          <span>{t("crossDocInterleavedBtn")}</span>
        </button>
      </div>

      {statusBanners}
    </section>
  );
}
