"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  FilePlus2,
  FileText,
  Layers,
  Loader2,
  Network,
  Search,
  StickyNote,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteItem } from "@/contracts";
import type { MindmapSaveMode } from "../note-export";

export interface MindmapSaveMenuProps {
  hasMermaid: boolean;
  hasSummary: boolean;
  saving: boolean;
  justSavedLabel: string | null;
  savedNoteId: string | null;
  documentNotes: NoteItem[];
  onSaveNew: (mode: MindmapSaveMode) => Promise<void>;
  onAppendExisting?: (note: NoteItem, mode: MindmapSaveMode) => Promise<void>;
  onOpenNote?: (noteId: string) => void;
}

export function MindmapSaveMenu({
  hasMermaid,
  hasSummary,
  saving,
  justSavedLabel,
  savedNoteId,
  documentNotes,
  onSaveNew,
  onAppendExisting,
  onOpenNote,
}: MindmapSaveMenuProps) {
  const { t, locale } = useApp();
  const [open, setOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [appendMode, setAppendMode] = useState<MindmapSaveMode>("both");
  const containerRef = useRef<HTMLDivElement | null>(null);

  const defaultMode: MindmapSaveMode =
    hasMermaid && hasSummary ? "both" : hasMermaid ? "mindmap" : "summary";

  useEffect(() => {
    setAppendMode(defaultMode);
  }, [defaultMode]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
        setPickerOpen(false);
        setSearch("");
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setPickerOpen(false);
        setSearch("");
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    const sorted = [...documentNotes].sort((a, b) => b.updatedAt - a.updatedAt);
    if (!q) return sorted;
    return sorted.filter((n) =>
      `${n.title} ${n.unitLabel} ${n.tags.join(" ")}`.toLowerCase().includes(q)
    );
  }, [documentNotes, search]);

  const closeMenu = () => {
    setOpen(false);
    setPickerOpen(false);
    setSearch("");
  };

  const handleTriggerSave = async (mode: MindmapSaveMode) => {
    closeMenu();
    await onSaveNew(mode);
  };

  const handleTriggerAppend = async (note: NoteItem) => {
    if (!onAppendExisting) return;
    closeMenu();
    await onAppendExisting(note, appendMode);
  };

  const isSavedHighlight = Boolean(justSavedLabel || savedNoteId);

  return (
    <div ref={containerRef} className="relative flex items-center gap-1 shrink-0">
      <div
        className="inline-flex items-stretch rounded-lg border overflow-hidden"
        style={{
          backgroundColor: isSavedHighlight
            ? "var(--accent-soft)"
            : "var(--bg-elevated)",
          borderColor: isSavedHighlight
            ? "var(--accent)"
            : "var(--border-subtle)",
          color: isSavedHighlight ? "var(--accent)" : "var(--text-primary)",
        }}
      >
        <button
          type="button"
          disabled={saving || (!hasMermaid && !hasSummary)}
          onClick={() => void handleTriggerSave(defaultMode)}
          className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50 hover:opacity-85"
          title={
            defaultMode === "both"
              ? t("saveBothToNote")
              : defaultMode === "mindmap"
                ? t("saveMindmapOnly")
                : t("saveSummaryOnly")
          }
        >
          {saving ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : justSavedLabel ? (
            <Check className="h-3 w-3" />
          ) : (
            <StickyNote className="h-3 w-3" />
          )}
          <span className="whitespace-nowrap">
            {justSavedLabel || t("saveToNote")}
          </span>
        </button>

        <button
          type="button"
          disabled={saving || (!hasMermaid && !hasSummary)}
          onClick={() => {
            setOpen((prev) => !prev);
            setPickerOpen(false);
          }}
          className="inline-flex items-center justify-center border-l px-1.5 cursor-pointer disabled:opacity-50 hover:opacity-85"
          style={{
            borderColor: isSavedHighlight
              ? "var(--accent)"
              : "var(--border-subtle)",
          }}
          aria-label={t("saveToNote")}
          aria-expanded={open}
        >
          <ChevronDown className="h-3 w-3" />
        </button>
      </div>

      {savedNoteId && onOpenNote && (
        <button
          type="button"
          onClick={() => onOpenNote(savedNoteId)}
          className="inline-flex items-center gap-0.5 rounded-lg border px-1.5 py-1 text-[11px] font-medium cursor-pointer hover:opacity-85"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--accent)",
          }}
          title={t("openSavedNote")}
        >
          <ArrowUpRight className="h-3 w-3" />
          <span className="hidden sm:inline">{t("openSavedNote")}</span>
        </button>
      )}

      {open && (
        <div
          className="absolute right-0 top-full z-40 mt-1.5 w-64 rounded-xl border p-1.5 shadow-xl text-xs"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
          }}
        >
          {!pickerOpen ? (
            <div className="space-y-0.5">
              {hasMermaid && hasSummary && (
                <button
                  type="button"
                  onClick={() => void handleTriggerSave("both")}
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
                onClick={() => void handleTriggerSave("mindmap")}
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
                onClick={() => void handleTriggerSave("summary")}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)] disabled:opacity-40"
              >
                <FileText
                  className="h-3.5 w-3.5 shrink-0"
                  style={{ color: "var(--text-secondary)" }}
                />
                <span>{t("saveSummaryOnly")}</span>
              </button>

              {onAppendExisting && (
                <>
                  <div
                    className="my-1 border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                  <button
                    type="button"
                    onClick={() => setPickerOpen(true)}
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
                      {documentNotes.length}
                    </span>
                  </button>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-2 p-0.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setPickerOpen(false);
                    setSearch("");
                  }}
                  className="rounded-md p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                </button>
                <span className="font-semibold text-[11px] truncate">
                  {t("selectNoteToAppend")}
                </span>
              </div>

              {/* Mode selector for append */}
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
                          appendMode === opt.id
                            ? "var(--accent)"
                            : "transparent",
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
                      onClick={() => void handleTriggerAppend(note)}
                      className="flex w-full flex-col gap-0.5 rounded-lg px-2 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)]"
                    >
                      <span className="font-medium text-[11.5px] truncate">
                        {note.title ||
                          (locale === "vi"
                            ? "Ghi chú không tiêu đề"
                            : "Untitled note")}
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
          )}
        </div>
      )}
    </div>
  );
}
