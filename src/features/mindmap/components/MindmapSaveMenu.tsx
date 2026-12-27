"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Loader2,
  StickyNote,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteItem } from "@/contracts";
import type { MindmapSaveMode } from "../note-export";
import { AppendNotePicker, SaveModeMenuList } from "./MindmapSaveMenuParts";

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
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const defaultMode: MindmapSaveMode =
    hasMermaid && hasSummary ? "both" : hasMermaid ? "mindmap" : "summary";

  useEffect(() => {
    if (!open) return;
    const close = () => {
      setOpen(false);
      setPickerOpen(false);
    };
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        close();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const closeMenu = () => {
    setOpen(false);
    setPickerOpen(false);
  };

  const handleTriggerSave = async (mode: MindmapSaveMode) => {
    closeMenu();
    await onSaveNew(mode);
  };

  const handleTriggerAppend = async (note: NoteItem, mode: MindmapSaveMode) => {
    if (!onAppendExisting) return;
    closeMenu();
    await onAppendExisting(note, mode);
  };

  const isSavedHighlight = Boolean(justSavedLabel || savedNoteId);
  const saveButtonTitle =
    defaultMode === "both"
      ? t("saveBothToNote")
      : defaultMode === "mindmap"
        ? t("saveMindmapOnly")
        : t("saveSummaryOnly");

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
          title={saveButtonTitle}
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
            <SaveModeMenuList
              hasMermaid={hasMermaid}
              hasSummary={hasSummary}
              canAppend={Boolean(onAppendExisting)}
              notesCount={documentNotes.length}
              onSaveMode={(mode) => void handleTriggerSave(mode)}
              onOpenPicker={() => setPickerOpen(true)}
            />
          ) : (
            <AppendNotePicker
              hasMermaid={hasMermaid}
              hasSummary={hasSummary}
              defaultMode={defaultMode}
              documentNotes={documentNotes}
              onBack={() => setPickerOpen(false)}
              onSelectNote={(note, mode) => void handleTriggerAppend(note, mode)}
            />
          )}
        </div>
      )}
    </div>
  );
}
