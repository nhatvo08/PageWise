"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, X, Loader2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { CommandResults } from "./CommandResults";
import {
  buildPaletteEntries,
  CommandPaletteFooter,
  filterPaletteEntries,
  groupPaletteEntries,
  type PaletteEntry,
  type RemoteCourseItem,
  type RemoteDocItem,
  type RemoteNoteItem,
} from "./CommandPaletteParts";

export type { PaletteEntry };

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

const PALETTE_CACHE_TTL_MS = 30_000;
let paletteCache: {
  ts: number;
  docs: RemoteDocItem[];
  courses: RemoteCourseItem[];
  notes: RemoteNoteItem[];
} | null = null;

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const router = useRouter();
  const { t, theme, setTheme, locale, setLocale } = useApp();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [docs, setDocs] = useState<RemoteDocItem[]>([]);
  const [courses, setCourses] = useState<RemoteCourseItem[]>([]);
  const [notes, setNotes] = useState<RemoteNoteItem[]>([]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelectedIndex(0);
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 10);

    const now = Date.now();
    if (paletteCache && now - paletteCache.ts < PALETTE_CACHE_TTL_MS) {
      setDocs(paletteCache.docs);
      setCourses(paletteCache.courses);
      setNotes(paletteCache.notes);
      setLoadingRemote(false);
      return () => window.clearTimeout(focusTimer);
    }

    const controller = new AbortController();
    const { signal } = controller;
    setLoadingRemote(true);
    Promise.all([
      fetch("/api/documents", { signal })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/courses", { signal })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
      fetch("/api/notes", { signal })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
    ])
      .then(([docData, courseData, noteData]) => {
        if (signal.aborted) return;
        const nextDocs = Array.isArray(docData?.documents) ? docData.documents : [];
        const nextCourses = Array.isArray(courseData?.courses) ? courseData.courses : [];
        const nextNotes = Array.isArray(noteData?.notes) ? noteData.notes : [];
        paletteCache = { ts: Date.now(), docs: nextDocs, courses: nextCourses, notes: nextNotes };
        setDocs(nextDocs);
        setCourses(nextCourses);
        setNotes(nextNotes);
      })
      .finally(() => {
        if (!signal.aborted) setLoadingRemote(false);
      });

    return () => {
      controller.abort();
      window.clearTimeout(focusTimer);
    };
  }, [open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const navigate = (href: string) => {
      onClose();
      router.push(href);
    };
    return buildPaletteEntries({
      docs,
      courses,
      notes,
      t,
      theme,
      locale,
      setTheme,
      setLocale,
      navigate,
      onClose,
    });
  }, [docs, courses, notes, t, theme, locale, router, onClose, setTheme, setLocale]);

  const filtered = useMemo(
    () => filterPaletteEntries(entries, query, t),
    [entries, query, t]
  );

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const activeEl = listRef.current?.querySelector<HTMLElement>(
      `[data-cmd-index="${selectedIndex}"]`
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex, open]);

  if (!open) return null;

  const grouped = groupPaletteEntries(filtered);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filtered.length === 0 ? 0 : (prev + 1) % filtered.length
      );
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length
      );
      return;
    }
    if (e.key === "Enter" && filtered[selectedIndex]) {
      e.preventDefault();
      filtered[selectedIndex].onSelect();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh] sm:pt-[15vh]"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.42)" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
      role="dialog"
      aria-modal="true"
      aria-label={t("navSearchTrigger")}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        <div
          className="flex items-center gap-3 border-b px-4 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: "var(--text-muted)" }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("navCommandPlaceholder")}
            className="w-full bg-transparent text-sm outline-none placeholder:opacity-65"
            style={{ color: "var(--text-primary)" }}
          />
          {loadingRemote && (
            <Loader2
              className="h-3.5 w-3.5 shrink-0 animate-spin"
              style={{ color: "var(--text-muted)" }}
            />
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t("navCommandHintClose")}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <CommandResults {...{ listRef, grouped, t, selectedIndex, setSelectedIndex }} />

        <CommandPaletteFooter t={t} />
      </div>
    </div>
  );
}
