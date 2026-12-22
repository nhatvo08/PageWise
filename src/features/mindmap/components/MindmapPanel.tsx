"use client";

import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { Loader2, Network, AlertCircle } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import type { NoteItem, SummaryFormat } from "@/contracts";
import { findSavedNoteForSummary, type MindmapSaveMode } from "../note-export";
import { MindmapDiagramView } from "./MindmapDiagramView";
import { useMindmapSave } from "./useMindmapSave";
import { MindmapToolbar } from "./MindmapToolbar";

export interface SummaryRecord {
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

  const { handleSaveNewNote, handleAppendExistingNote } = useMindmapSave({
    active, onSaveToNote, savingNote, locale, setSavingNote, setErrorMsg, documentNotes,
    setConfirmRegenerate, flashSavedToast, t, onAppendToNote,
  });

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
      <MindmapToolbar {...{
        scope, setScope, t, currentUnitLabel, currentUnit, format, setFormat, locale,
        generating, handleGenerate, summaries, activeId, handleSelectSummary, active,
        onSaveToNote, hasMermaid, hasSummary, savingNote, activeSavedToast, activeSavedNoteId,
        documentNotes, handleSaveNewNote, onAppendToNote, handleAppendExistingNote,
        onOpenNote, handleRequestRegenerate, confirmRegenerate, setConfirmRegenerate,
        handleSaveAndRegenerate,
      }} />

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
