"use client";

import { useEffect, useState } from "react";
import { Search, X, FileText, Loader2, Network } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteItem, NoteFolderItem, NoteCanvasItem } from "@/contracts";
import { findNoteTasks, searchVault, usesVaultFilters } from "../../vault-query";
import { buildVaultMap } from "../../vault-map";
import { CANVAS_MAX_EDGES, CANVAS_MAX_NODES } from "../../schemas";
import { createCanvasApi, fetchNotesApi } from "../../api";

interface VaultSearchPanelProps {
  notes: NoteItem[];
  excludeNoteId?: string | null;
  folders: NoteFolderItem[];
  onCanvasCreated: (canvas: NoteCanvasItem) => void;
  onOpenNote: (note: NoteItem, line?: number) => void;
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

  if (matchIdx < 0 && !usesVaultFilters(qTrim)) {
    // Build a char-index mapping from Vietnamese-folded string back to original indices
    const origMap: number[] = [];
    let folded = "";
    for (let i = 0; i < Math.min(content.length, 100000); i++) {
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
  notes, folders, excludeNoteId, onOpenNote, onCanvasCreated,
}: VaultSearchPanelProps) {
  const { t } = useApp();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<NoteItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [limit, setLimit] = useState(30);
  const trimmed = query.trim();
  const taskFilter = /(?:^|\s)task:(open|done|any)(?=\s|$)/i.exec(trimmed)?.[1].toLowerCase();
  useEffect(() => {
    setError("");
    setLimit(30);
    setLoading(Boolean(trimmed));
    setResults([]);
    if (!trimmed) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      let matches: NoteItem[];
      if (usesVaultFilters(trimmed)) {
        matches = searchVault(notes, folders, trimmed);
      } else {
        try {
          matches = (await fetchNotesApi({ q: trimmed })).notes;
        } catch {
          matches = searchVault(notes, folders, trimmed);
        }
      }
      if (cancelled) return;
      setResults(matches.filter((n) => n.id !== excludeNoteId));
      setLoading(false);
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmed, notes, folders, excludeNoteId]);

  async function createMap() {
    if (creating || !results.length) return;
    setCreating(true);
    setError("");
    try {
      if (results.length > CANVAS_MAX_NODES) return setError(t("vaultMapLimit"));
      const data = buildVaultMap(results, folders, notes);
      if (data.edges.length > CANVAS_MAX_EDGES) return setError(t("vaultMapLimit"));
      const { canvas } = await createCanvasApi({ title: trimmed.slice(0, 200), data });
      onCanvasCreated(canvas);
    } catch {
      setError(t("vaultMapError"));
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="flex h-full flex-col text-xs">
      <div className="border-b border-[var(--border-subtle)] p-2.5 space-y-2">
        <h2 className="font-bold text-[var(--text-muted)]">{t("vaultSearch")}</h2>
        <div className="flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-2 py-1.5 focus-within:border-[var(--accent)]">
          <Search className="size-3.5 shrink-0" />
          <input
            type="search" autoFocus value={query} aria-label={t("vaultSearch")}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("searchNotesPlaceholder")}
            className="min-w-0 flex-1 bg-transparent outline-none"
          />
          {query && <button type="button" aria-label={t("clearFilters")} onClick={() => setQuery("")}>
            <X className="size-3.5" />
          </button>}
        </div>
        <div className="flex flex-wrap gap-1">
          {[
            ["task:open", t("vaultTasksOpen")],
            ["task:done", t("vaultTasksDone")],
            ["is:pinned", t("filterPinnedOnly")],
          ].map(([key, label]) => (
            <button type="button" key={key} aria-pressed={trimmed === key}
              className="cursor-pointer rounded-md px-2 py-1 text-[11px] bg-[var(--bg-elevated)] hover:text-[var(--accent)] aria-pressed:text-[var(--accent)]"
              onClick={() => setQuery(trimmed === key ? "" : key)}>{label}</button>
          ))}
        </div>
        <details className="text-[11px] text-[var(--text-secondary)]">
          <summary className="cursor-pointer">{t("vaultQueryHelp")}</summary>
          <p className="pt-1">{t("vaultQuerySyntax")}</p>
          <code className="block py-1 break-words">path:&quot;Project A&quot; tag:#ai -task:done</code>
          <code className="break-words">file:… content:… alias:… property:key=value link:&quot;…&quot; is:daily is:linked task:any</code>
        </details>
        {!!results.length && (
          <button type="button" disabled={creating || loading} onClick={createMap}
            title={t("vaultMapHint")}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] py-2 font-semibold">
            {creating ? <Loader2 className="size-4 animate-spin" /> : <Network className="size-4" />}
            {t("vaultCreateMap")} ({results.length})
          </button>
        )}
        {error && <p role="alert" className="text-red-500">{error}</p>}
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {loading ? <Loader2 className="mx-auto my-6 size-4 animate-spin" /> :
          !results.length ? <p className="px-2 py-6 text-center text-[var(--text-muted)]">
            {trimmed ? t("vaultNoMatches") : t("vaultMapHint")}
          </p> : results.slice(0, limit).map((note) => (
            <div key={note.id} className="rounded-xl border border-[var(--border-subtle)] p-2.5 bg-[var(--bg-elevated)] hover:border-[var(--accent)]">
              <button type="button" onClick={() => onOpenNote(note)} className="w-full cursor-pointer text-left">
                <span className="flex items-center gap-1.5 font-semibold">
                  <FileText className="size-3 shrink-0 text-[var(--accent)]" />
                  <span className="truncate">{note.title || t("untitledNote")}</span>
                </span>
                {!taskFilter && <span className="mt-1 text-[11px] line-clamp-2 text-[var(--text-secondary)]">
                  {getExcerpt(note.content, trimmed)}
                </span>}
              </button>
              {taskFilter && findNoteTasks(note.content)
                .filter((task) => taskFilter === "any" || task.done === (taskFilter === "done"))
                .map((task) => (
                  <button type="button" key={task.line} onClick={() => onOpenNote(note, task.line)}
                    className="mt-1.5 block w-full cursor-pointer truncate text-left text-[11px] hover:text-[var(--accent)]">
                    {task.done ? "☑" : "☐"} {task.text || "…"} · L{task.line}
                  </button>
                ))}
            </div>
          ))}
        {limit < results.length && <button type="button" className="w-full p-2 text-[var(--accent)]" onClick={() => setLimit(limit + 30)}>
          {t("vaultShowMore")} ({results.length - limit})
        </button>}
      </div>
    </div>
  );
}
