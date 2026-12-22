"use client";

import { useMemo, useState } from "react";
import { BookOpen, Highlighter, Link2, Search, StickyNote, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { HighlightItem, NoteItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";

export type KnowledgePickerMode = "note" | "doc" | "highlight" | "link" | null;

interface CanvasKnowledgePickerModalProps {
  mode: KnowledgePickerMode;
  notes: NoteItem[];
  documents: VaultDocSummary[];
  highlights: HighlightItem[];
  onPickNote: (note: NoteItem) => void;
  onPickDoc: (doc: VaultDocSummary) => void;
  onPickHighlight: (hl: HighlightItem) => void;
  onAddLink: (url: string) => void;
  onClose: () => void;
}

export function CanvasKnowledgePickerModal({
  mode,
  notes,
  documents,
  highlights,
  onPickNote,
  onPickDoc,
  onPickHighlight,
  onAddLink,
  onClose,
}: CanvasKnowledgePickerModalProps) {
  const { t, locale } = useApp();
  const [query, setQuery] = useState("");
  const [linkUrl, setLinkUrl] = useState("");

  const q = query.trim().toLowerCase();

  const filteredNotes = useMemo(() => {
    if (!q) return notes.slice(0, 40);
    return notes
      .filter(
        (n) =>
          n.title.toLowerCase().includes(q) ||
          n.content.slice(0, 400).toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [notes, q]);

  const filteredDocs = useMemo(() => {
    if (!q) return documents.slice(0, 40);
    return documents
      .filter((d) => d.title.toLowerCase().includes(q))
      .slice(0, 40);
  }, [documents, q]);

  const filteredHighlights = useMemo(() => {
    if (!q) return highlights.slice(0, 40);
    return highlights
      .filter(
        (h) =>
          h.selectedText.toLowerCase().includes(q) ||
          (h.note || "").toLowerCase().includes(q) ||
          (h.documentTitle || "").toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [highlights, q]);

  if (!mode) return null;

  const titleMap: Record<Exclude<KnowledgePickerMode, null>, string> = {
    note: t("canvasAddNote"),
    doc: t("canvasAddDoc"),
    highlight: t("canvasAddHighlight"),
    link: t("canvasAddLink"),
  };

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal,80)] flex items-center justify-center bg-black/35 p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-2.5"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <span className="text-xs font-bold">{titleMap[mode]}</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {mode === "link" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!linkUrl.trim()) return;
              onAddLink(linkUrl.trim());
              setLinkUrl("");
              onClose();
            }}
            className="p-4 space-y-3"
          >
            <div className="flex items-center gap-2 rounded-xl border px-3 py-2" style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-primary)" }}>
              <Link2 className="h-4 w-4 shrink-0" style={{ color: "var(--text-muted)" }} />
              <input
                autoFocus
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://example.com"
                className="w-full bg-transparent text-xs outline-none"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="rounded-xl px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
                style={{ backgroundColor: "var(--accent)" }}
              >
                {locale === "vi" ? "Chèn liên kết" : "Add Link"}
              </button>
            </div>
          </form>
        ) : (
          <div className="p-3 space-y-2.5">
            <div
              className="flex items-center gap-2 rounded-xl border px-2.5 py-1.5"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-primary)",
              }}
            >
              <Search className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={locale === "vi" ? "Tìm kiếm..." : "Search..."}
                className="w-full bg-transparent text-xs outline-none"
              />
            </div>

            <div className="max-h-72 overflow-y-auto space-y-1">
              {mode === "note" &&
                filteredNotes.map((note) => (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => {
                      onPickNote(note);
                      onClose();
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <StickyNote className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                    <span className="truncate font-medium">
                      {note.title || "Untitled"}
                    </span>
                  </button>
                ))}

              {mode === "doc" &&
                filteredDocs.map((doc) => (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => {
                      onPickDoc(doc);
                      onClose();
                    }}
                    className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                    <span className="truncate font-medium">{doc.title}</span>
                  </button>
                ))}

              {mode === "highlight" &&
                filteredHighlights.map((hl) => (
                  <button
                    key={hl.id}
                    type="button"
                    onClick={() => {
                      onPickHighlight(hl);
                      onClose();
                    }}
                    className="flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-hover)] cursor-pointer"
                  >
                    <Highlighter className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-500" />
                    <div className="min-w-0 flex-1">
                      <div className="line-clamp-2">{hl.selectedText}</div>
                      {hl.documentTitle && (
                        <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                          {hl.documentTitle}
                        </div>
                      )}
                    </div>
                  </button>
                ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
