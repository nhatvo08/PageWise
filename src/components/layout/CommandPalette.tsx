"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, BookOpen, FolderKanban, StickyNote, Languages, X, Loader2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { ALL_NAV_ITEMS, QUICK_CREATE_ACTIONS, normalizeSearchText } from "./nav-config";
import { THEME_OPTIONS } from "./ThemeMenu";
import { CommandResults } from "./CommandResults";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

interface RemoteDocItem {
  id: string;
  title: string;
  author?: string | null;
  fileType?: string | null;
  folder?: string | null;
}

interface RemoteCourseItem {
  id: string;
  title: string;
  description?: string | null;
}

interface RemoteNoteItem {
  id: string;
  title: string;
  documentId?: string | null;
}

export interface PaletteEntry {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  badge?: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  onSelect: () => void;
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

    const list: PaletteEntry[] = [];

    for (const item of ALL_NAV_ITEMS) {
      const label = t(item.labelKey);
      const subtitle = item.descriptionKey ? t(item.descriptionKey) : undefined;
      list.push({
        id: `nav-${item.id}`,
        group: t("navCommandGroupPages"),
        label,
        subtitle,
        keywords: [label, subtitle ?? "", ...(item.keywords ?? [])].join(" "),
        icon: item.icon,
        onSelect: () => navigate(item.href),
      });
    }

    for (const action of QUICK_CREATE_ACTIONS) {
      const label = t(action.labelKey);
      const subtitle = t(action.descriptionKey);
      list.push({
        id: `action-${action.id}`,
        group: t("navCommandGroupActions"),
        label,
        subtitle,
        keywords: [label, subtitle, ...(action.keywords ?? [])].join(" "),
        icon: action.icon,
        onSelect: () => navigate(action.href),
      });
    }

    for (const doc of docs.slice(0, 30)) {
      const subtitle = [doc.author, doc.folder].filter(Boolean).join(" • ");
      list.push({
        id: `doc-${doc.id}`,
        group: t("navCommandGroupDocuments"),
        label: doc.title,
        subtitle: subtitle || undefined,
        badge: doc.fileType ? doc.fileType.toUpperCase() : undefined,
        keywords: [doc.title, doc.author ?? "", doc.folder ?? "", doc.fileType ?? ""].join(" "),
        icon: BookOpen,
        onSelect: () => navigate(`/reader/${doc.id}`),
      });
    }

    for (const course of courses.slice(0, 20)) {
      list.push({
        id: `course-${course.id}`,
        group: t("navCommandGroupCourses"),
        label: course.title,
        subtitle: course.description || undefined,
        keywords: [course.title, course.description ?? ""].join(" "),
        icon: FolderKanban,
        onSelect: () => navigate(`/courses/${course.id}`),
      });
    }

    for (const note of notes.slice(0, 25)) {
      list.push({
        id: `note-${note.id}`,
        group: t("navCommandGroupNotes"),
        label: note.title || t("navNotes"),
        keywords: [note.title || ""].join(" "),
        icon: StickyNote,
        onSelect: () => navigate(`/notes?noteId=${encodeURIComponent(note.id)}`),
      });
    }

    for (const opt of THEME_OPTIONS) {
      const label = `${t("navThemeTitle")}: ${t(opt.labelKey)}`;
      list.push({
        id: `theme-${opt.id}`,
        group: t("navCommandGroupAppearance"),
        label,
        badge: theme === opt.id ? "Active" : undefined,
        keywords: `${label} theme ${opt.id} dark light sepia sang toi`,
        icon: opt.icon,
        onSelect: () => {
          setTheme(opt.id);
          onClose();
        },
      });
    }

    const langLabel = t("navSwitchLanguage");
    list.push({
      id: "toggle-locale",
      group: t("navCommandGroupAppearance"),
      label: langLabel,
      badge: locale === "vi" ? "EN" : "VI",
      keywords: `${langLabel} language ngon ngu english vietnamese vi en`,
      icon: Languages,
      onSelect: () => {
        setLocale(locale === "vi" ? "en" : "vi");
        onClose();
      },
    });

    return list.map((entry) => ({ ...entry, keywords: normalizeSearchText(entry.keywords) }));
  }, [docs, courses, notes, t, theme, locale, router, onClose, setTheme, setLocale]);

  const filtered = useMemo(() => {
    const q = normalizeSearchText(query);
    if (!q) {
      // Show navigation, actions, and a concise slice of recent items by default
      const countsByGroup = new Map<string, number>();
      return entries.filter((entry) => {
        const current = countsByGroup.get(entry.group) ?? 0;
        const limit =
          entry.group === t("navCommandGroupPages")
            ? 8
            : entry.group === t("navCommandGroupActions")
              ? 4
              : entry.group === t("navCommandGroupAppearance")
                ? 4
                : 4;
        if (current >= limit) return false;
        countsByGroup.set(entry.group, current + 1);
        return true;
      });
    }
    const tokens = q.split(/\s+/).filter(Boolean);
    return entries.filter((entry) => {
      const haystack = entry.keywords;
      return tokens.every((tok) => haystack.includes(tok));
    });
  }, [entries, query, t]);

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

  const grouped: Array<{ group: string; items: Array<{ entry: PaletteEntry; index: number }> }> = [];
  const groupIndexMap = new Map<string, number>();
  filtered.forEach((entry, index) => {
    let gIdx = groupIndexMap.get(entry.group);
    if (gIdx === undefined) {
      gIdx = grouped.length;
      groupIndexMap.set(entry.group, gIdx);
      grouped.push({ group: entry.group, items: [] });
    }
    grouped[gIdx].items.push({ entry, index });
  });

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
        {/* Search input */}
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

        {/* Results */}
        <CommandResults {...{ listRef, grouped, t, selectedIndex, setSelectedIndex }} />

        {/* Footer hints */}
        <div
          className="flex items-center justify-between border-t px-4 py-2 text-[11px]"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-secondary)",
            color: "var(--text-muted)",
          }}
        >
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd
                className="rounded border px-1 py-0.5 font-mono text-[10px]"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                ↑↓
              </kbd>
              {t("navCommandHintNavigate")}
            </span>
            <span className="flex items-center gap-1">
              <kbd
                className="rounded border px-1 py-0.5 font-mono text-[10px]"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                ↵
              </kbd>
              {t("navCommandHintOpen")}
            </span>
          </div>
          <span className="flex items-center gap-1">
            <kbd
              className="rounded border px-1 py-0.5 font-mono text-[10px]"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              Esc
            </kbd>
            {t("navCommandHintClose")}
          </span>
        </div>
      </div>
    </div>
  );
}
