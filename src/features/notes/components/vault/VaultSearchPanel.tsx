"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X, FileText, Loader2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteItem } from "@/contracts";
import { fetchNotesApi } from "../../api";

interface VaultSearchPanelProps {
  notes: NoteItem[];
  excludeNoteId?: string | null;
  onOpenNote: (note: NoteItem) => void;
}

function foldVietnamese(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase();
}

function getExcerpt(content: string, query: string): string {
  if (!content) return "";
  const rawLower = content.toLowerCase();
  const qTrim = query.trim();
  let matchIdx = rawLower.indexOf(qTrim.toLowerCase());
  let matchLen = qTrim.length;

  if (matchIdx < 0) {
    // Build a char-index mapping from Vietnamese-folded string back to original indices
    const origMap: number[] = [];
    let folded = "";
    for (let i = 0; i < content.length; i++) {
      const piece = foldVietnamese(content[i]);
      for (let j = 0; j < piece.length; j++) {
        folded += piece[j];
        origMap.push(i);
      }
    }
    const foldedQuery = foldVietnamese(qTrim);
    let fIdx = folded.indexOf(foldedQuery);
    let tokenLen = foldedQuery.length;
    if (fIdx < 0) {
      const tokens = foldedQuery.split(/\s+/).filter(Boolean);
      for (const tok of tokens) {
        const idx = folded.indexOf(tok);
        if (idx >= 0) {
          fIdx = idx;
          tokenLen = tok.length;
          break;
        }
      }
    }
    if (fIdx >= 0) {
      matchIdx = origMap[fIdx] ?? 0;
      const endOrig = origMap[Math.min(origMap.length - 1, fIdx + tokenLen - 1)] ?? matchIdx;
      matchLen = Math.max(1, endOrig - matchIdx + 1);
    }
  }

  if (matchIdx < 0) return content.slice(0, 120);
  const start = Math.max(0, matchIdx - 40);
  const end = Math.min(content.length, matchIdx + matchLen + 80);
  return `${start > 0 ? "..." : ""}${content.slice(start, end)}${end < content.length ? "..." : ""}`;
}

export function VaultSearchPanel({
  notes,
  excludeNoteId,
  onOpenNote,
}: VaultSearchPanelProps) {
  const { t, locale } = useApp();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<NoteItem[]>([]);
  const [loading, setLoading] = useState(false);
  const notesRef = useRef(notes);
  notesRef.current = notes;

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetchNotesApi({ q: trimmed });
        if (!cancelled) {
          setResults(
            (res.notes || []).filter(
              (n) => !excludeNoteId || n.id !== excludeNoteId
            )
          );
        }
      } catch {
        if (!cancelled) {
          const qTokens = foldVietnamese(trimmed).split(/\s+/).filter(Boolean);
          setResults(
            notesRef.current.filter((n) => {
              if (excludeNoteId && n.id === excludeNoteId) return false;
              const hay = foldVietnamese(
                `${n.title} ${n.content} ${n.tags.join(" ")} ${n.aliases.join(" ")}`
              );
              return qTokens.every((tok) => hay.includes(tok));
            })
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, excludeNoteId]);

  return (
    <div className="flex h-full flex-col">
      <div
        className="border-b p-2.5 space-y-2 shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <div
          className="text-[11px] font-bold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {t("vaultSearch")}
        </div>
        <div
          className="flex items-center gap-1.5 rounded-lg border px-2 py-1.5"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <Search
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchNotesPlaceholder")}
            className="w-full bg-transparent text-xs outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="cursor-pointer opacity-60 hover:opacity-100"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {loading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-4 w-4 animate-spin" />
          </div>
        ) : !query.trim() ? (
          <p
            className="px-2 py-6 text-center text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            {locale === "vi"
              ? "Tìm toàn văn ghi chú (FTS5)"
              : "FTS5 full-text search"}
          </p>
        ) : results.length === 0 ? (
          <p
            className="px-2 py-6 text-center text-xs"
            style={{ color: "var(--text-muted)" }}
          >
            {locale === "vi" ? "Không có kết quả" : "0 results"}
          </p>
        ) : (
          results.map((note) => (
            <button
              key={note.id}
              type="button"
              onClick={() => onOpenNote(note)}
              className="w-full rounded-xl border p-2.5 text-left transition-colors hover:border-[var(--accent)] cursor-pointer space-y-1"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <FileText
                  className="h-3 w-3 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
                <span className="truncate">{note.title || "Untitled"}</span>
              </div>
              {note.content && (
                <p
                  className="text-[11px] line-clamp-2 leading-relaxed"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {getExcerpt(note.content, query.trim())}
                </p>
              )}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
