"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Brain,
  Highlighter,
  Layers,
  Loader2,
  Search,
  StickyNote,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { HighlightSemanticRole } from "@/contracts";
import { usePreferences } from "@/features/settings";
import { CommandResults } from "./CommandResults";
import {
  applyPaletteStudioTheme,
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

type UnifiedFilterTab = "all" | "chunk" | "highlight" | "note" | "flashcard" | "concept";

interface UnifiedHitPayload {
  id: string;
  entityType: "chunk" | "highlight" | "note" | "flashcard" | "concept";
  documentId: string | null;
  documentTitle: string;
  title: string;
  snippet: string;
  unitIndex: number | null;
  unitLabel: string;
  meta?: {
    color?: string;
    highlightRole?: HighlightSemanticRole;
    cardType?: string;
    masteryTier?: string;
    noteId?: string;
  };
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  documentId?: string;
  onJumpToUnit?: (unitIndex: number, snippet?: string) => void;
}

const PALETTE_CACHE_TTL_MS = 30_000;
let paletteCache: {
  ts: number;
  docs: RemoteDocItem[];
  courses: RemoteCourseItem[];
  notes: RemoteNoteItem[];
} | null = null;

export function CommandPalette({
  open,
  onClose,
  documentId,
  onJumpToUnit,
}: CommandPaletteProps) {
  const router = useRouter();
  const { t, theme, setTheme, locale, setLocale } = useApp();
  const { uiThemeStudio, appAppearanceSettings } = usePreferences();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [loadingUnified, setLoadingUnified] = useState(false);
  const [entityFilter, setEntityFilter] = useState<UnifiedFilterTab>("all");
  const [roleFilter, setRoleFilter] = useState<HighlightSemanticRole | "">("");
  const [scopeCurrentDocOnly, setScopeCurrentDocOnly] = useState(false);
  const [unifiedHits, setUnifiedHits] = useState<UnifiedHitPayload[]>([]);
  const [docs, setDocs] = useState<RemoteDocItem[]>([]);
  const [courses, setCourses] = useState<RemoteCourseItem[]>([]);
  const [notes, setNotes] = useState<RemoteNoteItem[]>([]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setSelectedIndex(0);
    setEntityFilter("all");
    setRoleFilter("");
    setScopeCurrentDocOnly(false);
    setUnifiedHits([]);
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

  // Unified instant offline FTS5 + multi-entity search (debounced 110ms)
  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (trimmed.length < 2 && !roleFilter) {
      setUnifiedHits([]);
      setLoadingUnified(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setLoadingUnified(true);
      fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          mode: "unified",
          query: trimmed,
          documentId: scopeCurrentDocOnly && documentId ? documentId : undefined,
          entityTypes:
            entityFilter !== "all"
              ? [entityFilter]
              : roleFilter
                ? ["highlight"]
                : undefined,
          highlightRole: roleFilter || undefined,
          limit: 16,
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (controller.signal.aborted) return;
          setUnifiedHits(Array.isArray(data?.hits) ? data.hits : []);
        })
        .catch(() => {
          if (!controller.signal.aborted) setUnifiedHits([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoadingUnified(false);
        });
    }, 110);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query, entityFilter, roleFilter, scopeCurrentDocOnly, documentId]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const navigate = (href: string) => { onClose(); router.push(href); };
    return buildPaletteEntries({
      docs, courses, notes, t, theme, locale, setTheme, setLocale,
      activeStudioThemeId: uiThemeStudio.activeThemeId,
      customThemes: uiThemeStudio.customThemes,
      onSelectStudioTheme: (id) => applyPaletteStudioTheme(id, uiThemeStudio, appAppearanceSettings),
      navigate, onClose,
    });
  }, [docs, courses, notes, t, theme, locale, router, onClose, setTheme, setLocale, uiThemeStudio, appAppearanceSettings]);

  const unifiedEntries = useMemo<PaletteEntry[]>(() => {
    const iconByType = {
      chunk: BookOpen,
      highlight: Highlighter,
      note: StickyNote,
      flashcard: Layers,
      concept: Brain,
    } as const;

    const groupByType = {
      chunk: t("unifiedGroupChunks"),
      highlight: t("unifiedGroupHighlights"),
      note: t("unifiedGroupNotes"),
      flashcard: t("unifiedGroupFlashcards"),
      concept: t("unifiedGroupConcepts"),
    } as const;

    return unifiedHits.map((hit) => {
      const selectHit = () => {
        onClose();
        if (
          hit.documentId &&
          documentId &&
          hit.documentId === documentId &&
          hit.unitIndex &&
          onJumpToUnit &&
          (hit.entityType === "chunk" || hit.entityType === "highlight")
        ) {
          onJumpToUnit(hit.unitIndex, hit.snippet);
          return;
        }
        if (hit.entityType === "note" && hit.meta?.noteId) {
          router.push(`/notes?noteId=${encodeURIComponent(hit.meta.noteId)}`);
          return;
        }
        if (hit.entityType === "concept") {
          router.push(
            hit.documentId
              ? `/reader/${hit.documentId}?tab=coach${hit.unitIndex ? `&unit=${hit.unitIndex}` : ""}`
              : "/mastery"
          );
          return;
        }
        if (hit.entityType === "flashcard" && hit.documentId) {
          router.push(
            `/reader/${hit.documentId}?tab=flashcards${hit.unitIndex ? `&unit=${hit.unitIndex}` : ""}`
          );
          return;
        }
        if (hit.documentId) {
          router.push(
            `/reader/${hit.documentId}${hit.unitIndex ? `?unit=${hit.unitIndex}` : ""}`
          );
        }
      };

      const subtitle = [hit.documentTitle, hit.unitLabel, hit.snippet]
        .filter(Boolean)
        .join(" · ");

      return {
        id: `unified-${hit.id}`,
        group: groupByType[hit.entityType],
        label: hit.title,
        subtitle,
        badge: hit.meta?.highlightRole || hit.meta?.masteryTier || hit.unitLabel || undefined,
        keywords: "",
        icon: iconByType[hit.entityType],
        onSelect: selectHit,
      };
    });
  }, [unifiedHits, t, onClose, documentId, onJumpToUnit, router]);

  const filtered = useMemo(() => {
    if (entityFilter !== "all" || roleFilter) {
      return unifiedEntries;
    }
    const base = filterPaletteEntries(entries, query, t);
    if (unifiedEntries.length === 0) return base;
    return [...unifiedEntries, ...base];
  }, [entries, unifiedEntries, query, t, entityFilter, roleFilter]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query, entityFilter, roleFilter]);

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

  const filterChips: Array<{ id: UnifiedFilterTab; label: string }> = [
    { id: "all", label: t("unifiedFilterAll") },
    { id: "chunk", label: t("unifiedGroupChunks") },
    { id: "highlight", label: t("unifiedGroupHighlights") },
    { id: "note", label: t("unifiedGroupNotes") },
    { id: "flashcard", label: t("unifiedGroupFlashcards") },
    { id: "concept", label: t("unifiedGroupConcepts") },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[10vh] sm:pt-[13vh]"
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
          {(loadingRemote || loadingUnified) && (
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

        {/* Offline Multi-Entity Filter Chips */}
        <div
          className="flex flex-wrap items-center gap-1.5 border-b px-3.5 py-2 text-[11px]"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-secondary)",
          }}
        >
          {filterChips.map((chip) => {
            const active = entityFilter === chip.id && !roleFilter;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  setEntityFilter(chip.id);
                  if (chip.id !== "highlight") setRoleFilter("");
                }}
                className="rounded-full px-2 py-0.5 font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "var(--bg-elevated)",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                {chip.label}
              </button>
            );
          })}

          <select
            value={roleFilter}
            onChange={(e) => {
              const next = e.target.value as HighlightSemanticRole | "";
              setRoleFilter(next);
              if (next) setEntityFilter("highlight");
            }}
            className="ml-auto rounded-md border px-1.5 py-0.5 text-[10.5px] outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            aria-label={t("unifiedHighlightRoleFilter")}
          >
            <option value="">{t("unifiedHighlightRoleFilter")}</option>
            <option value="confusion">{t("hlRoleConfusion")}</option>
            <option value="exam_focus">{t("hlRoleExamFocus")}</option>
            <option value="definition">{t("hlRoleDefinition")}</option>
            <option value="key_point">{t("hlRoleKeyPoint")}</option>
            <option value="example">{t("hlRoleExample")}</option>
          </select>

          {documentId && (
            <button
              type="button"
              onClick={() => setScopeCurrentDocOnly((v) => !v)}
              className="rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium cursor-pointer"
              style={{
                backgroundColor: scopeCurrentDocOnly
                  ? "var(--accent-soft)"
                  : "var(--bg-elevated)",
                borderColor: scopeCurrentDocOnly
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: scopeCurrentDocOnly ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              {scopeCurrentDocOnly ? t("unifiedScopeThisDoc") : t("unifiedScopeAllDocs")}
            </button>
          )}
        </div>

        <CommandResults {...{ listRef, grouped, t, selectedIndex, setSelectedIndex }} />

        <CommandPaletteFooter t={t} />
      </div>
    </div>
  );
}
