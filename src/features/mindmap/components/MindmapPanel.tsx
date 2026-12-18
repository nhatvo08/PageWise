"use client";

import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import {
  Sparkles,
  Loader2,
  Network,
  AlertCircle,
  RefreshCw,
  StickyNote,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import type { NoteItem, SummaryFormat } from "@/contracts";
import {
  buildAppendedNoteContent,
  buildSummaryNoteMarkdown,
  buildSummaryNoteProperties,
  buildSummaryNoteTags,
  buildUniqueSummaryNoteTitle,
  findSavedNoteForSummary,
  parseSummaryUnitIndex,
  type MindmapSaveMode,
} from "../note-export";
import { MindmapDiagramView } from "./MindmapDiagramView";
import { MindmapSaveMenu } from "./MindmapSaveMenu";

interface SummaryRecord {
  id: string;
  scopeKey: string;
  scopeLabel: string;
  format?: SummaryFormat;
  summaryMarkdown: string;
  mermaidCode: string;
  updatedAt: number;
}

export interface MindmapPanelProps {
  documentId: string;
  currentUnit: number;
  currentUnitLabel?: string;
  documentNotes?: NoteItem[];
  onNavigate?: (unitIndex: number) => void;
  onAskTutor?: (
    prompt: string,
    unitIndex: number,
    overrideScope?: "unit" | "book"
  ) => void;
  onCreateFlashcardFromText?: (
    front: string,
    back: string,
    unitIndex: number
  ) => void;
  onSaveToNote?: (payload: {
    title: string;
    content: string;
    unitIndex: number | null;
    sourceType: "summary";
    tags?: string[];
    properties?: Record<string, string>;
  }) => Promise<NoteItem | null>;
  onAppendToNote?: (payload: {
    noteId: string;
    content: string;
    tags?: string[];
    properties?: Record<string, string>;
  }) => Promise<NoteItem | null>;
  onOpenNote?: (noteId: string) => void;
}

export function MindmapPanel({
  documentId,
  currentUnit,
  currentUnitLabel,
  documentNotes = [],
  onNavigate,
  onAskTutor,
  onCreateFlashcardFromText,
  onSaveToNote,
  onAppendToNote,
  onOpenNote,
}: MindmapPanelProps) {
  const { t, locale } = useApp();

  const [summaries, setSummaries] = useState<SummaryRecord[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [activeId, setActiveId] = useState<string>("");
  const [scope, setScope] = useState<"book" | "unit">("book");
  const [format, setFormat] = useState<SummaryFormat>("overview");
  const [generating, setGenerating] = useState(false);
  const [repairing, setRepairing] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedToast, setSavedToast] = useState<{
    summaryId: string;
    updatedAt: number;
    noteId: string;
    label: string;
  } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const loadVersionRef = useRef(0);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    loadVersionRef.current += 1;
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setActiveId("");
    setSummaries([]);
    setConfirmRegenerate(false);
    setSavedToast(null);
    setErrorMsg(null);
  }, [documentId]);

  const loadSummaries = useCallback(async () => {
    const version = ++loadVersionRef.current;
    setLoadingList(true);
    try {
      const res = await fetch(`/api/summaries?documentId=${documentId}`);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        if (loadVersionRef.current === version) {
          setErrorMsg(errData.error || `HTTP ${res.status}`);
        }
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (loadVersionRef.current !== version) return;
      const list: SummaryRecord[] = data.summaries || [];
      setSummaries(list);
      if (list.length > 0) {
        setActiveId((prev) =>
          list.some((s) => s.id === prev) ? prev : list[0].id
        );
      } else {
        setActiveId("");
      }
    } catch (err) {
      if (loadVersionRef.current === version) {
        setErrorMsg(
          err instanceof Error ? err.message : "Failed to load summaries"
        );
      }
    } finally {
      if (loadVersionRef.current === version) {
        setLoadingList(false);
      }
    }
  }, [documentId]);

  useEffect(() => {
    void loadSummaries();
  }, [loadSummaries]);

  const active = summaries.find((s) => s.id === activeId) || null;

  const matchedSavedNote = useMemo(
    () => (active ? findSavedNoteForSummary(documentNotes, active) : null),
    [active, documentNotes]
  );

  const activeSavedToast =
    active &&
    savedToast &&
    savedToast.summaryId === active.id &&
    savedToast.updatedAt === active.updatedAt
      ? savedToast
      : null;

  const activeSavedNoteId =
    matchedSavedNote?.id ?? activeSavedToast?.noteId ?? null;

  const flashSavedToast = (
    summary: SummaryRecord,
    noteId: string,
    label: string
  ) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setSavedToast({
      summaryId: summary.id,
      updatedAt: summary.updatedAt,
      noteId,
      label,
    });
    toastTimerRef.current = setTimeout(() => {
      setSavedToast(null);
      toastTimerRef.current = null;
    }, 2600);
  };

  const handleSelectSummary = (id: string) => {
    setActiveId(id);
    setConfirmRegenerate(false);
    const chosen = summaries.find((s) => s.id === id);
    if (chosen) {
      setScope(chosen.scopeKey.startsWith("book") ? "book" : "unit");
      if (chosen.format) setFormat(chosen.format);
    }
  };

  const handleGenerate = async (forceRegenerate = false) => {
    setConfirmRegenerate(false);
    setGenerating(true);
    setErrorMsg(null);
    try {
      const targetScope =
        forceRegenerate && active
          ? active.scopeKey.startsWith("book")
            ? "book"
            : "unit"
          : scope;
      const targetFormat =
        forceRegenerate && active?.format ? active.format : format;
      const unitMatch =
        forceRegenerate && active
          ? active.scopeKey.match(/^unit-(\d+)/)
          : null;
      const targetUnit = unitMatch ? Number(unitMatch[1]) : currentUnit;

      const res = await fetch("/api/summaries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          scope: targetScope,
          format: targetFormat,
          unitIndex: targetUnit,
          forceRegenerate,
          locale,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Summary generation failed");
      await loadSummaries();
      if (data.summary?.id) setActiveId(data.summary.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to generate");
    } finally {
      setGenerating(false);
    }
  };

  const handleRepairMermaid = async (errorMessage: string) => {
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
          errorMessage,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Repair failed");
      await loadSummaries();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Repair failed");
    } finally {
      setRepairing(false);
    }
  };

  const handleSaveNewNote = async (
    mode: MindmapSaveMode
  ): Promise<NoteItem | null> => {
    if (!active || !onSaveToNote || savingNote) return null;
    const content = buildSummaryNoteMarkdown(active, mode, locale);
    if (!content.trim()) return null;

    setSavingNote(true);
    setErrorMsg(null);
    try {
      const title = buildUniqueSummaryNoteTitle(
        active,
        mode,
        documentNotes.map((n) => n.title)
      );
      const tags = buildSummaryNoteTags(active, mode);
      const properties = buildSummaryNoteProperties(active, mode);
      const created = await onSaveToNote({
        title,
        content,
        unitIndex: parseSummaryUnitIndex(active.scopeKey),
        sourceType: "summary",
        tags,
        properties,
      });
      if (created) {
        setConfirmRegenerate(false);
        flashSavedToast(active, created.id, t("savedToNote"));
      }
      return created;
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save summary to note"
      );
      return null;
    } finally {
      setSavingNote(false);
    }
  };

  const handleAppendExistingNote = async (
    targetNote: NoteItem,
    mode: MindmapSaveMode
  ) => {
    if (!active || !onAppendToNote || savingNote) return;
    const nextContent = buildAppendedNoteContent(
      targetNote.content,
      active,
      mode,
      locale
    );
    if (nextContent === targetNote.content) return;

    setSavingNote(true);
    setErrorMsg(null);
    try {
      const updated = await onAppendToNote({
        noteId: targetNote.id,
        content: nextContent,
        tags: buildSummaryNoteTags(active, mode),
        properties: buildSummaryNoteProperties(active, mode),
      });
      if (updated) {
        setConfirmRegenerate(false);
        flashSavedToast(active, updated.id, t("appendedToNote"));
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to append summary to note"
      );
    } finally {
      setSavingNote(false);
    }
  };

  const handleRequestRegenerate = () => {
    if (!active || generating || savingNote) return;
    if (!activeSavedNoteId && onSaveToNote) {
      setConfirmRegenerate(true);
      return;
    }
    void handleGenerate(true);
  };

  const handleSaveAndRegenerate = async () => {
    if (!active) return;
    const defaultMode: MindmapSaveMode =
      active.mermaidCode.trim() && active.summaryMarkdown.trim()
        ? "both"
        : active.mermaidCode.trim()
          ? "mindmap"
          : "summary";
    const saved = await handleSaveNewNote(defaultMode);
    if (saved) {
      await handleGenerate(true);
    }
  };

  const hasMermaid = Boolean(active?.mermaidCode.trim());
  const hasSummary = Boolean(active?.summaryMarkdown.trim());

  return (
    <div className="flex h-full flex-col">
      {/* Toolbar */}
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

          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as SummaryFormat)}
            className="rounded-lg border px-2 py-1 outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="overview">
              {locale === "vi" ? "Tổng quan" : "Overview"}
            </option>
            <option value="study_guide">Study Guide</option>
            <option value="glossary">
              {locale === "vi" ? "Bảng thuật ngữ" : "Glossary"}
            </option>
            <option value="cheatsheet">Cheat Sheet</option>
          </select>

          <button
            type="button"
            disabled={generating}
            onClick={() => void handleGenerate(false)}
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
        </div>

        {summaries.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={activeId}
              onChange={(e) => handleSelectSummary(e.target.value)}
              className="flex-1 min-w-[140px] rounded-lg border px-2 py-1 text-xs outline-none"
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

            {active && onSaveToNote && (
              <MindmapSaveMenu
                hasMermaid={hasMermaid}
                hasSummary={hasSummary}
                saving={savingNote}
                justSavedLabel={activeSavedToast?.label ?? null}
                savedNoteId={activeSavedNoteId}
                documentNotes={documentNotes}
                onSaveNew={async (mode) => {
                  await handleSaveNewNote(mode);
                }}
                onAppendExisting={
                  onAppendToNote ? handleAppendExistingNote : undefined
                }
                onOpenNote={onOpenNote}
              />
            )}

            <button
              type="button"
              disabled={generating || savingNote || !active}
              onClick={handleRequestRegenerate}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50 shrink-0"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
              title={locale === "vi" ? "Tạo lại" : "Regenerate"}
            >
              <RefreshCw
                className={`h-3 w-3 ${generating ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        )}

        {/* Inline Unsaved Regenerate Guard */}
        {confirmRegenerate && active && (
          <div
            className="rounded-xl border px-3 py-2.5 text-xs space-y-2"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--accent)",
            }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2">
                <StickyNote
                  className="h-3.5 w-3.5 shrink-0 mt-0.5"
                  style={{ color: "var(--accent)" }}
                />
                <span style={{ color: "var(--text-primary)" }}>
                  {t("regenerateUnsavedWarning")}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setConfirmRegenerate(false)}
                className="p-0.5 cursor-pointer opacity-60 hover:opacity-100"
                aria-label={t("cancel")}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={savingNote || generating}
                onClick={() => void handleSaveAndRegenerate()}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {savingNote ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <StickyNote className="h-3 w-3" />
                )}
                <span>{t("saveAndRegenerate")}</span>
              </button>
              <button
                type="button"
                disabled={savingNote || generating}
                onClick={() => void handleGenerate(true)}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50 hover:opacity-85"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <span>{t("regenerateOverwrite")}</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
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

        {loadingList && summaries.length === 0 ? (
          <div className="py-12 flex justify-center">
            <Loader2
              className="h-5 w-5 animate-spin"
              style={{ color: "var(--text-muted)" }}
            />
          </div>
        ) : !active ? (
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
                ? "Tạo bản tóm tắt có trích dẫn và Mindmap tương tác (hỗ trợ chế độ Ẩn nhãn tự nhớ) cho toàn bộ tài liệu hoặc mục đang đọc."
                : "Generate a cited study summary and interactive Mindmap (with Occlusion Self-Test mode) for the whole book or current unit."}
            </p>
          </div>
        ) : (
          <>
            <MindmapDiagramView
              documentId={documentId}
              mermaidCode={active.mermaidCode}
              scopeKey={active.scopeKey}
              scopeLabel={active.scopeLabel}
              currentUnit={currentUnit}
              repairing={repairing}
              onRepair={(err) => void handleRepairMermaid(err)}
              onNavigate={onNavigate}
              onAskTutor={onAskTutor}
              onCreateFlashcardFromText={onCreateFlashcardFromText}
            />

            <div
              className="rounded-xl border p-3.5 space-y-2.5"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold">{active.scopeLabel}</span>
              </div>
              <NoteMarkdown
                content={active.summaryMarkdown}
                onNavigate={onNavigate}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
