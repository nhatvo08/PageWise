"use client";

import { useEffect, useState, useCallback, useMemo, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  StickyNote,
  Search,
  Pin,
  MapPin,
  Globe,
  BookOpen,
  Loader2,
  Trash2,
  Copy,
  Check,
  Download,
  Plus,
  Highlighter,
  RotateCcw,
  X,
  ExternalLink,
} from "lucide-react";
import { TopNav } from "@/components/layout/TopNav";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import { NoteEditor } from "@/components/studio/NoteEditor";
import { NOTE_CATEGORY_META } from "@/lib/learning/note-templates";
import type {
  HighlightColor,
  HighlightItem,
  NoteCategory,
  NoteItem,
} from "@/components/viewer/types";

const COLOR_SWATCH: Record<HighlightColor, string> = {
  yellow: "#facc15",
  green: "#4ade80",
  blue: "#60a5fa",
  pink: "#f472b6",
  purple: "#a78bfa",
};

interface DocSummary {
  id: string;
  title: string;
}

interface PendingDelete {
  kind: "note" | "highlight";
  item: NoteItem | HighlightItem;
  timerId: ReturnType<typeof setTimeout>;
}

export default function GlobalNotesPage() {
  const { t, locale } = useApp();
  const router = useRouter();

  const [notes, setNotes] = useState<NoteItem[]>([]);
  const [highlights, setHighlights] = useState<HighlightItem[]>([]);
  const [docs, setDocs] = useState<DocSummary[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [docFilter, setDocFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | "notes" | "highlights">(
    "all"
  );
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [tagFilter, setTagFilter] = useState<string>("");
  const [pinnedOnly, setPinnedOnly] = useState(false);

  // Modal editor for creating or editing a note directly from /notes
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [creatingDocId, setCreatingDocId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Undo toast
  const [pendingDelete, setPendingDelete] = useState<PendingDelete | null>(null);
  const pendingDeleteRef = useRef<PendingDelete | null>(null);
  pendingDeleteRef.current = pendingDelete;

  const commitDeleteNow = useCallback((pd: PendingDelete) => {
    clearTimeout(pd.timerId);
    const url =
      pd.kind === "note"
        ? `/api/notes/${pd.item.id}`
        : `/api/highlights/${pd.item.id}`;
    fetch(url, { method: "DELETE" }).catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      if (pendingDeleteRef.current) {
        commitDeleteNow(pendingDeleteRef.current);
      }
    };
  }, [commitDeleteNow]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/notes?includeHighlights=true");
      if (res.ok) {
        const data = await res.json();
        setNotes(data.notes || []);
        setHighlights(data.highlights || []);
        setDocs(data.documents || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const scheduleUndoableDelete = (
    kind: "note" | "highlight",
    item: NoteItem | HighlightItem
  ) => {
    if (pendingDeleteRef.current) {
      commitDeleteNow(pendingDeleteRef.current);
    }

    if (kind === "note") {
      setNotes((prev) => prev.filter((n) => n.id !== item.id));
    } else {
      setHighlights((prev) => prev.filter((h) => h.id !== item.id));
    }

    const timerId = setTimeout(() => {
      const url =
        kind === "note" ? `/api/notes/${item.id}` : `/api/highlights/${item.id}`;
      fetch(url, { method: "DELETE" }).catch(() => {});
      setPendingDelete((curr) =>
        curr && curr.item.id === item.id ? null : curr
      );
    }, 5000);

    setPendingDelete({ kind, item, timerId });
  };

  const handleUndoDelete = () => {
    if (!pendingDelete) return;
    clearTimeout(pendingDelete.timerId);
    if (pendingDelete.kind === "note") {
      const restored = pendingDelete.item as NoteItem;
      setNotes((prev) => [
        restored,
        ...prev.filter((n) => n.id !== restored.id),
      ]);
    } else {
      const restored = pendingDelete.item as HighlightItem;
      setHighlights((prev) => [
        restored,
        ...prev.filter((h) => h.id !== restored.id),
      ]);
    }
    setPendingDelete(null);
  };

  const handleTogglePin = async (note: NoteItem) => {
    const nextPinned = !note.isPinned;
    setNotes((prev) =>
      prev.map((n) => (n.id === note.id ? { ...n, isPinned: nextPinned } : n))
    );
    await fetch(`/api/notes/${note.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPinned: nextPinned }),
    });
  };

  const handleCopyNote = (note: NoteItem) => {
    const lines: string[] = [];
    if (note.title) lines.push(`# ${note.title}`, "");
    if (note.documentTitle) {
      lines.push(
        `*${note.documentTitle}${note.unitLabel ? ` · ${note.unitLabel}` : ""}*`
      );
    }
    if (note.tags.length > 0) lines.push(note.tags.map((x) => `#${x}`).join(" "));
    if (lines.length > 0) lines.push("");
    lines.push(note.content);
    navigator.clipboard.writeText(lines.join("\n").trim());
    setCopiedId(note.id);
    setTimeout(() => setCopiedId(null), 1800);
  };

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const n of notes) {
      for (const tg of n.tags) set.add(tg);
    }
    return Array.from(set).sort();
  }, [notes]);

  const q = searchQuery.trim().toLowerCase();

  const filteredNotes = useMemo(() => {
    if (typeFilter === "highlights") return [];
    return notes
      .filter((n) => {
        if (docFilter !== "all" && n.documentId !== docFilter) return false;
        if (pinnedOnly && !n.isPinned) return false;
        if (categoryFilter !== "all" && n.category !== categoryFilter)
          return false;
        if (tagFilter && !n.tags.includes(tagFilter)) return false;
        if (q) {
          const hay =
            `${n.title} ${n.content} ${n.tags.join(" ")} ${n.documentTitle || ""} ${n.unitLabel}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort(
        (a, b) =>
          Number(b.isPinned) - Number(a.isPinned) || b.updatedAt - a.updatedAt
      );
  }, [notes, typeFilter, docFilter, pinnedOnly, categoryFilter, tagFilter, q]);

  const filteredHighlights = useMemo(() => {
    if (
      typeFilter === "notes" ||
      pinnedOnly ||
      tagFilter ||
      categoryFilter !== "all"
    ) {
      return [];
    }
    return highlights.filter((h) => {
      if (docFilter !== "all" && h.documentId !== docFilter) return false;
      if (q) {
        const hay =
          `${h.selectedText} ${h.note} ${h.documentTitle || ""} ${h.unitLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    highlights,
    typeFilter,
    pinnedOnly,
    tagFilter,
    categoryFilter,
    docFilter,
    q,
  ]);

  const pinnedCount = notes.filter((n) => n.isPinned).length;
  const activeEditorDocId = editingNote?.documentId || creatingDocId;

  return (
    <div className="min-h-screen flex flex-col">
      <TopNav />

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6 space-y-6 pb-20">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <StickyNote
                className="h-6 w-6"
                style={{ color: "var(--accent)" }}
              />
              <span>{t("globalNotesTitle")}</span>
            </h1>
            <p
              className="mt-1 text-sm"
              style={{ color: "var(--text-secondary)" }}
            >
              {t("globalNotesSubtitle")}
            </p>
            <div
              className="mt-2 flex flex-wrap items-center gap-3 text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              <span>
                <strong style={{ color: "var(--text-primary)" }}>
                  {notes.length}
                </strong>{" "}
                {t("filterNotesOnly")}
              </span>
              <span>·</span>
              <span>
                <strong style={{ color: "var(--text-primary)" }}>
                  {pinnedCount}
                </strong>{" "}
                {t("filterPinnedOnly")}
              </span>
              <span>·</span>
              <span>
                <strong style={{ color: "var(--text-primary)" }}>
                  {highlights.length}
                </strong>{" "}
                {t("filterHighlightsOnly")}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {docFilter !== "all" && (
              <a
                href={`/api/export?documentId=${docFilter}&format=markdown&include=all`}
                download
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium hover:opacity-80"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Download className="h-4 w-4" />
                <span>{t("exportNotes")}</span>
              </a>
            )}

            {docs.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setEditingNote(null);
                  setCreatingDocId(
                    docFilter !== "all" ? docFilter : docs[0].id
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer hover:opacity-90"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                <Plus className="h-4 w-4" />
                <span>{t("newNote")}</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter & Search Bar */}
        <section
          className="rounded-2xl border p-4 space-y-3"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <div
              className="flex flex-1 min-w-[220px] items-center gap-2 rounded-xl border px-3 py-2"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Search
                className="h-4 w-4 shrink-0"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("searchNotesPlaceholder")}
                className="w-full bg-transparent text-sm outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="cursor-pointer opacity-60 hover:opacity-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <select
              value={docFilter}
              onChange={(e) => setDocFilter(e.target.value)}
              className="rounded-xl border px-3 py-2 text-xs outline-none max-w-[220px]"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <option value="all">{t("allDocuments")}</option>
              {docs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.title}
                </option>
              ))}
            </select>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-xl border px-3 py-2 text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <option value="all">{t("allCategories")}</option>
              {(Object.keys(NOTE_CATEGORY_META) as NoteCategory[]).map((cat) => (
                <option key={cat} value={cat}>
                  {NOTE_CATEGORY_META[cat].label[locale]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {(
              [
                {
                  key: "all",
                  label: `${t("filterAll")} (${notes.length + highlights.length})`,
                },
                {
                  key: "notes",
                  label: `${t("filterNotesOnly")} (${notes.length})`,
                },
                {
                  key: "highlights",
                  label: `${t("filterHighlightsOnly")} (${highlights.length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setTypeFilter(tab.key)}
                className="rounded-lg px-2.5 py-1 font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    typeFilter === tab.key
                      ? "var(--accent-soft)"
                      : "var(--bg-secondary)",
                  color:
                    typeFilter === tab.key
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
              >
                {tab.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setPinnedOnly((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-medium cursor-pointer"
              style={{
                backgroundColor: pinnedOnly
                  ? "var(--accent-soft)"
                  : "var(--bg-primary)",
                borderColor: pinnedOnly
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: pinnedOnly ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Pin className="h-3 w-3" />
              <span>{t("filterPinnedOnly")}</span>
            </button>

            {allTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 ml-auto">
                {allTags.slice(0, 12).map((tg) => (
                  <button
                    key={tg}
                    type="button"
                    onClick={() => setTagFilter(tagFilter === tg ? "" : tg)}
                    className="rounded-full border px-2 py-0.5 text-[11px] font-medium cursor-pointer"
                    style={{
                      backgroundColor:
                        tagFilter === tg
                          ? "var(--accent-soft)"
                          : "var(--bg-primary)",
                      borderColor:
                        tagFilter === tg
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      color:
                        tagFilter === tg
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                    }}
                  >
                    #{tg}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Results */}
        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin" />
          </div>
        ) : filteredNotes.length + filteredHighlights.length === 0 ? (
          <div
            className="rounded-2xl border py-16 text-center space-y-3"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <StickyNote
              className="mx-auto h-9 w-9"
              style={{ color: "var(--text-muted)" }}
            />
            <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
              {t("notesEmpty")}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredNotes.map((note) => {
              const catMeta =
                NOTE_CATEGORY_META[note.category] || NOTE_CATEGORY_META.general;
              const readerHref = `/reader/${note.documentId}?tab=notes&noteId=${note.id}${
                note.unitIndex !== null ? `&unit=${note.unitIndex}` : ""
              }`;

              return (
                <article
                  key={note.id}
                  onClick={() => setEditingNote(note)}
                  className="rounded-2xl border p-4 space-y-2.5 cursor-pointer transition-colors hover:border-[var(--border-strong)] flex flex-col"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                    borderLeftWidth: "4px",
                    borderLeftColor: catMeta.color,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {note.isPinned && (
                        <Pin
                          className="h-3.5 w-3.5"
                          style={{ color: "var(--accent)" }}
                        />
                      )}
                      <span
                        className="rounded-md px-1.5 py-0.5 font-semibold"
                        style={{
                          backgroundColor: `color-mix(in srgb, ${catMeta.color} 16%, transparent)`,
                          color: catMeta.color,
                        }}
                      >
                        {catMeta.label[locale]}
                      </span>
                      {note.unitIndex !== null ? (
                        <Link
                          href={`/reader/${note.documentId}?unit=${note.unitIndex}`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold hover:opacity-80"
                          style={{
                            backgroundColor: "var(--accent-soft)",
                            color: "var(--accent)",
                          }}
                        >
                          <MapPin className="h-2.5 w-2.5" />
                          <span>
                            {note.unitLabel || `Mục ${note.unitIndex}`}
                          </span>
                        </Link>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            color: "var(--text-muted)",
                          }}
                        >
                          <Globe className="h-2.5 w-2.5" />
                          <span>{t("noteScopeWholeBook")}</span>
                        </span>
                      )}
                    </div>

                    <div
                      className="flex items-center gap-1 shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => void handleTogglePin(note)}
                        className="p-1 cursor-pointer hover:opacity-80"
                        style={{
                          color: note.isPinned
                            ? "var(--accent)"
                            : "var(--text-muted)",
                        }}
                        title={note.isPinned ? t("unpinNote") : t("pinNote")}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCopyNote(note)}
                        className="p-1 cursor-pointer hover:opacity-80"
                        style={{ color: "var(--text-secondary)" }}
                        title={t("copyMarkdown")}
                      >
                        {copiedId === note.id ? (
                          <Check className="h-3.5 w-3.5 text-green-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <Link
                        href={readerHref}
                        className="p-1 hover:opacity-80"
                        style={{ color: "var(--text-secondary)" }}
                        title={t("openInReader")}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </Link>
                      <button
                        type="button"
                        onClick={() => scheduleUndoableDelete("note", note)}
                        className="p-1 cursor-pointer hover:opacity-80"
                        style={{ color: "var(--danger)" }}
                        title={t("delete")}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {note.title && (
                    <h3 className="text-sm font-bold leading-snug">
                      {note.title}
                    </h3>
                  )}

                  {note.content && (
                    <div
                      className="max-h-40 overflow-hidden flex-1"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <NoteMarkdown
                        content={note.content}
                        onNavigate={(u) =>
                          router.push(`/reader/${note.documentId}?unit=${u}`)
                        }
                        compact
                      />
                    </div>
                  )}

                  {note.tags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1">
                      {note.tags.map((tg) => (
                        <button
                          key={tg}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setTagFilter(tagFilter === tg ? "" : tg);
                          }}
                          className="rounded-full px-2 py-0.5 text-[10px] font-medium cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            color: "var(--text-muted)",
                          }}
                        >
                          #{tg}
                        </button>
                      ))}
                    </div>
                  )}

                  <div
                    className="flex items-center justify-between border-t pt-2 text-[11px]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <Link
                      href={`/reader/${note.documentId}`}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex items-center gap-1 truncate max-w-[70%] hover:underline"
                      style={{ color: "var(--accent)" }}
                    >
                      <BookOpen className="h-3 w-3 shrink-0" />
                      <span className="truncate">{note.documentTitle}</span>
                    </Link>
                    <span>
                      {new Date(note.updatedAt).toLocaleDateString(
                        locale === "vi" ? "vi-VN" : "en-US"
                      )}
                    </span>
                  </div>
                </article>
              );
            })}

            {filteredHighlights.map((hl) => (
              <article
                key={hl.id}
                className="rounded-2xl border p-4 space-y-2.5 flex flex-col"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  borderLeftWidth: "4px",
                  borderLeftColor: COLOR_SWATCH[hl.color] || COLOR_SWATCH.yellow,
                }}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-1.5">
                    <Highlighter
                      className="h-3.5 w-3.5"
                      style={{ color: COLOR_SWATCH[hl.color] }}
                    />
                    <Link
                      href={`/reader/${hl.documentId}?unit=${hl.unitIndex}`}
                      className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold hover:opacity-80"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      <MapPin className="h-2.5 w-2.5" />
                      <span>{hl.unitLabel || `Mục ${hl.unitIndex}`}</span>
                    </Link>
                  </div>

                  <button
                    type="button"
                    onClick={() => scheduleUndoableDelete("highlight", hl)}
                    className="p-1 cursor-pointer hover:opacity-80"
                    style={{ color: "var(--danger)" }}
                    title={t("delete")}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <blockquote className="text-xs leading-relaxed line-clamp-5 flex-1">
                  “{hl.selectedText}”
                </blockquote>

                {hl.note && (
                  <div
                    className="rounded-xl px-3 py-2"
                    style={{
                      backgroundColor: "var(--bg-secondary)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <NoteMarkdown
                      content={hl.note}
                      onNavigate={(u) =>
                        router.push(`/reader/${hl.documentId}?unit=${u}`)
                      }
                      compact
                    />
                  </div>
                )}

                <div
                  className="flex items-center justify-between border-t pt-2 text-[11px]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  <Link
                    href={`/reader/${hl.documentId}?unit=${hl.unitIndex}`}
                    className="inline-flex items-center gap-1 truncate max-w-[70%] hover:underline"
                    style={{ color: "var(--accent)" }}
                  >
                    <BookOpen className="h-3 w-3 shrink-0" />
                    <span className="truncate">{hl.documentTitle}</span>
                  </Link>
                  <span>
                    {new Date(hl.createdAt).toLocaleDateString(
                      locale === "vi" ? "vi-VN" : "en-US"
                    )}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      {/* In-place Note Editor Modal on Global Notes Page */}
      {activeEditorDocId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
          style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setEditingNote(null);
              setCreatingDocId(null);
            }
          }}
        >
          <div
            className="h-[88vh] w-full max-w-4xl rounded-2xl border shadow-2xl overflow-hidden flex flex-col"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {creatingDocId && !editingNote && (
              <div
                className="flex items-center gap-2 border-b px-4 py-2 text-xs shrink-0"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <BookOpen
                  className="h-3.5 w-3.5"
                  style={{ color: "var(--accent)" }}
                />
                <span className="font-medium">
                  {locale === "vi" ? "Tài liệu:" : "Document:"}
                </span>
                <select
                  value={creatingDocId}
                  onChange={(e) => setCreatingDocId(e.target.value)}
                  className="rounded-lg border px-2 py-1 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {docs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex-1 min-h-0">
              <NoteEditor
                key={editingNote?.id || `new-global-${creatingDocId}`}
                documentId={activeEditorDocId}
                initialNote={editingNote}
                currentUnit={editingNote?.unitIndex ?? 1}
                currentUnitLabel={
                  editingNote?.unitLabel ||
                  (locale === "vi" ? "Mục 1" : "Section 1")
                }
                onBack={() => {
                  setEditingNote(null);
                  setCreatingDocId(null);
                  void loadAll();
                }}
                onSaved={(saved, isNew) => {
                  setNotes((prev) =>
                    isNew
                      ? [saved, ...prev.filter((n) => n.id !== saved.id)]
                      : prev.map((n) => (n.id === saved.id ? saved : n))
                  );
                  setEditingNote(saved);
                  setCreatingDocId(null);
                }}
                onDelete={(note) => scheduleUndoableDelete("note", note)}
                onNavigate={(u) =>
                  router.push(`/reader/${activeEditorDocId}?unit=${u}`)
                }
              />
            </div>
          </div>
        </div>
      )}

      {/* Undo Delete Toast */}
      {pendingDelete && (
        <div
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-xl border px-4 py-3 text-xs shadow-xl"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-strong)",
          }}
        >
          <span>
            {pendingDelete.kind === "note"
              ? t("deletedNoteToast")
              : t("deletedHighlightToast")}
          </span>
          <button
            type="button"
            onClick={handleUndoDelete}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-semibold cursor-pointer"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            <RotateCcw className="h-3 w-3" />
            <span>{t("undoDelete")}</span>
          </button>
        </div>
      )}
    </div>
  );
}
