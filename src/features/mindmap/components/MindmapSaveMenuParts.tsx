"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  FilePlus2,
  FileText,
  Layers,
  Network,
  Search,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteItem } from "@/contracts";
import type { MindmapSaveMode } from "../note-export";

export function SaveModeMenuList({
  hasMermaid,
  hasSummary,
  canAppend,
  notesCount,
  onSaveMode,
  onOpenPicker,
}: {
  hasMermaid: boolean;
  hasSummary: boolean;
  canAppend: boolean;
  notesCount: number;
  onSaveMode: (mode: MindmapSaveMode) => void;
  onOpenPicker: () => void;
}) {
  const { t } = useApp();
  return (
    <div className="space-y-0.5">
      {hasMermaid && hasSummary && (
        <button
          type="button"
          onClick={() => onSaveMode("both")}
          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left font-medium cursor-pointer hover:bg-[var(--bg-secondary)]"
        >
          <Layers
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: "var(--accent)" }}
          />
          <span>{t("saveBothToNote")}</span>
        </button>
      )}

      <button
        type="button"
        disabled={!hasMermaid}
        onClick={() => onSaveMode("mindmap")}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)] disabled:opacity-40"
      >
        <Network
          className="h-3.5 w-3.5 shrink-0"
          style={{ color: "var(--text-secondary)" }}
        />
        <span>{t("saveMindmapOnly")}</span>
      </button>

      <button
        type="button"
        disabled={!hasSummary}
        onClick={() => onSaveMode("summary")}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)] disabled:opacity-40"
      >
        <FileText
          className="h-3.5 w-3.5 shrink-0"
          style={{ color: "var(--text-secondary)" }}
        />
        <span>{t("saveSummaryOnly")}</span>
      </button>

      {canAppend && (
        <>
          <div
            className="my-1 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          />
          <button
            type="button"
            onClick={onOpenPicker}
            className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)]"
          >
            <span className="inline-flex items-center gap-2">
              <FilePlus2
                className="h-3.5 w-3.5 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <span>{t("appendToExistingNote")}</span>
            </span>
            <span
              className="rounded-full px-1.5 py-0.5 text-[10px]"
              style={{
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-muted)",
              }}
            >
              {notesCount}
            </span>
          </button>
        </>
      )}
    </div>
  );
}

export function AppendNotePicker({
  hasMermaid,
  hasSummary,
  defaultMode,
  documentNotes,
  onBack,
  onSelectNote,
}: {
  hasMermaid: boolean;
  hasSummary: boolean;
  defaultMode: MindmapSaveMode;
  documentNotes: NoteItem[];
  onBack: () => void;
  onSelectNote: (note: NoteItem, mode: MindmapSaveMode) => void;
}) {
  const { t, locale } = useApp();
  const [search, setSearch] = useState("");
  const [appendMode, setAppendMode] = useState<MindmapSaveMode>(defaultMode);

  useEffect(() => {
    setAppendMode(defaultMode);
  }, [defaultMode]);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...documentNotes].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!q) return sorted;
    return sorted.filter((n) =>
      `${n.title} ${n.unitLabel} ${n.tags.join(" ")}`.toLowerCase().includes(q)
    );
  }, [documentNotes, search]);

  return (
    <div className="space-y-2 p-0.5">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onBack}
          className="rounded-md p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
          style={{ color: "var(--text-secondary)" }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
        <span className="font-semibold text-[11px] truncate">
          {t("selectNoteToAppend")}
        </span>
      </div>

      {hasMermaid && hasSummary && (
        <div
          className="grid grid-cols-3 gap-0.5 rounded-lg border p-0.5 text-[10px]"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {(
            [
              { id: "both", label: t("appendModeBoth") },
              { id: "mindmap", label: t("appendModeMindmap") },
              { id: "summary", label: t("appendModeSummary") },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setAppendMode(opt.id)}
              className="rounded-md py-1 font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  appendMode === opt.id ? "var(--accent)" : "transparent",
                color:
                  appendMode === opt.id
                    ? "var(--accent-foreground)"
                    : "var(--text-secondary)",
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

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
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("searchDocumentNotes")}
          className="w-full bg-transparent text-[11px] outline-none"
          autoFocus
        />
      </div>

      <div className="max-h-48 overflow-y-auto space-y-0.5">
        {filteredNotes.length === 0 ? (
          <p
            className="py-4 text-center text-[11px]"
            style={{ color: "var(--text-muted)" }}
          >
            {t("noDocumentNotesYet")}
          </p>
        ) : (
          filteredNotes.map((note) => (
            <button
              key={note.id}
              type="button"
              onClick={() => onSelectNote(note, appendMode)}
              className="flex w-full flex-col gap-0.5 rounded-lg px-2 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)]"
            >
              <span className="font-medium text-[11.5px] truncate">
                {note.title ||
                  (locale === "vi" ? "Ghi chú không tiêu đề" : "Untitled note")}
              </span>
              {note.unitLabel && (
                <span
                  className="text-[10px] truncate"
                  style={{ color: "var(--text-muted)" }}
                >
                  {note.unitLabel}
                </span>
              )}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
