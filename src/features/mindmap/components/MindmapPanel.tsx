"use client";

import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteItem, StudyArtifactSource, SummaryFormat } from "@/contracts";
import { findSavedNoteForSummary, type MindmapSaveMode } from "../note-export";
import { useMindmapSave } from "./useMindmapSave";
import { MindmapToolbar } from "./MindmapToolbar";
import { MindmapPanelBody } from "./MindmapPanelParts";
import { MindmapManualEditor } from "./MindmapManualEditor";

export interface SummaryRecord {
  id: string;
  scopeKey: string;
  scopeLabel: string;
  format?: SummaryFormat;
  sourceType?: StudyArtifactSource;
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

function buildGenerateSummaryPayload(opts: {
  documentId: string;
  scope: "book" | "unit";
  format: SummaryFormat;
  currentUnit: number;
  locale: string;
  forceRegenerate: boolean;
  active: SummaryRecord | null;
}) {
  const { forceRegenerate, active } = opts;
  const targetScope =
    forceRegenerate && active
      ? active.scopeKey.startsWith("book")
        ? "book"
        : "unit"
      : opts.scope;
  const targetFormat =
    forceRegenerate && active?.format ? active.format : opts.format;
  const unitMatch =
    forceRegenerate && active ? active.scopeKey.match(/^unit-(\d+)/) : null;
  const targetUnit = unitMatch ? Number(unitMatch[1]) : opts.currentUnit;

  return {
    documentId: opts.documentId,
    scope: targetScope,
    format: targetFormat,
    unitIndex: targetUnit,
    forceRegenerate,
    locale: opts.locale,
  };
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
  const [upgrading, setUpgrading] = useState(false);
  const [editingManual, setEditingManual] = useState(false);
  const [savingManual, setSavingManual] = useState(false);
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
      setActiveId((prev) =>
        list.length > 0
          ? list.some((s) => s.id === prev)
            ? prev
            : list[0].id
          : ""
      );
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
      const payload = buildGenerateSummaryPayload({
        documentId,
        scope,
        format,
        currentUnit,
        locale,
        forceRegenerate,
        active,
      });
      const res = await fetch("/api/summaries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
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

  const handleGenerateDeterministic = async () => {
    setConfirmRegenerate(false);
    setEditingManual(false);
    setGenerating(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/summaries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "deterministic",
          documentId,
          scope,
          format,
          unitIndex: currentUnit,
          locale,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Local summary failed");
      await loadSummaries();
      if (data.summary?.id) setActiveId(data.summary.id);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to generate");
    } finally {
      setGenerating(false);
    }
  };

  const handleUpgradeWithAi = async () => {
    if (!active || upgrading) return;
    setUpgrading(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/summaries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "upgrade",
          summaryId: active.id,
          locale,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "AI deepen failed");
      await loadSummaries();
      setEditingManual(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "AI deepen failed");
    } finally {
      setUpgrading(false);
    }
  };

  const handleSaveManual = async (patch: {
    summaryMarkdown: string;
    mermaidCode: string;
  }) => {
    if (!active || savingManual) return;
    setSavingManual(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/summaries", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_manual",
          summaryId: active.id,
          ...patch,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Manual save failed");
      await loadSummaries();
      setEditingManual(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSavingManual(false);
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
      <MindmapToolbar {...{
        scope, setScope, t, currentUnitLabel, currentUnit, format, setFormat, locale,
        generating, upgrading, editingManual, handleGenerate, handleGenerateDeterministic,
        handleUpgradeWithAi, onToggleManualEdit: () => setEditingManual((v) => !v),
        summaries, activeId, handleSelectSummary, active,
        onSaveToNote, hasMermaid, hasSummary, savingNote, activeSavedToast, activeSavedNoteId,
        documentNotes, handleSaveNewNote, onAppendToNote, handleAppendExistingNote,
        onOpenNote, handleRequestRegenerate, confirmRegenerate, setConfirmRegenerate,
        handleSaveAndRegenerate,
      }} />

      {editingManual && active ? (
        <div className="flex-1 overflow-y-auto">
          <MindmapManualEditor
            summary={active}
            saving={savingManual}
            onSave={handleSaveManual}
            onCancel={() => setEditingManual(false)}
          />
        </div>
      ) : (
        <MindmapPanelBody
          documentId={documentId}
          currentUnit={currentUnit}
          locale={locale}
          errorMsg={errorMsg}
          loadingList={loadingList}
          summariesCount={summaries.length}
          active={active}
          repairing={repairing}
          onRepair={(err) => void handleRepairMermaid(err)}
          onNavigate={onNavigate}
          onAskTutor={onAskTutor}
          onCreateFlashcardFromText={onCreateFlashcardFromText}
        />
      )}
    </div>
  );
}
