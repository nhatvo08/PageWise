"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  ArrowLeft,
  Maximize2,
  Minimize2,
  Pin,
  MapPin,
  Globe,
  Bold,
  Italic,
  Heading2,
  List,
  CheckSquare,
  Quote,
  Code,
  Sigma,
  Sparkles,
  Loader2,
  Check,
  Copy,
  Download,
  Layers,
  Trash2,
  X,
  FileText,
  Eye,
  Edit3,
  AlertCircle,
  Brain,
  Wand2,
  ListCollapse,
  ChevronDown,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NoteMarkdown } from "@/components/studio/NoteMarkdown";
import { UnitPicker } from "@/components/viewer/UnitPicker";
import type { UnitOption } from "@/lib/learning/units";
import {
  NOTE_CATEGORY_META,
  NOTE_TEMPLATES,
  type NoteTemplate,
} from "@/lib/learning/note-templates";
import type { NoteCategory, NoteItem } from "@/components/viewer/types";

interface AiResultState {
  action: "refine" | "summarize" | "feynman_check" | "draft_from_unit";
  markdown: string;
  score?: number | null;
  verdict?: string;
}

interface NoteEditorProps {
  documentId: string;
  initialNote: NoteItem | null;
  units?: UnitOption[];
  defaultUnitIndex?: number | null;
  currentUnit: number;
  currentUnitLabel: string;
  onBack: () => void;
  onSaved: (note: NoteItem, isNew: boolean) => void;
  onDelete?: (note: NoteItem) => void;
  onNavigate: (unitIndex: number) => void;
  onCreateFlashcardFromNote?: (note: NoteItem) => void;
  onFlashcardsGenerated?: (count: number) => void;
}

export function NoteEditor({
  documentId,
  initialNote,
  units = [],
  defaultUnitIndex,
  currentUnit,
  currentUnitLabel,
  onBack,
  onSaved,
  onDelete,
  onNavigate,
  onCreateFlashcardFromNote,
  onFlashcardsGenerated,
}: NoteEditorProps) {
  const { t, locale } = useApp();

  const resolvedInitialUnit = initialNote
    ? initialNote.unitIndex
    : defaultUnitIndex !== undefined
      ? defaultUnitIndex
      : currentUnit;

  const resolvedInitialLabel = initialNote
    ? initialNote.unitLabel
    : resolvedInitialUnit !== null
      ? units.find((u) => u.unitIndex === resolvedInitialUnit)?.displayLabel ||
        currentUnitLabel
      : "";

  const [noteId, setNoteId] = useState<string | null>(initialNote?.id ?? null);
  const [title, setTitle] = useState(initialNote?.title ?? "");
  const [content, setContent] = useState(initialNote?.content ?? "");
  const [category, setCategory] = useState<NoteCategory>(
    initialNote?.category ?? "general"
  );
  const [tags, setTags] = useState<string[]>(initialNote?.tags ?? []);
  const [tagInput, setTagInput] = useState("");
  const [isPinned, setIsPinned] = useState<boolean>(
    initialNote?.isPinned ?? false
  );
  const [unitIndex, setUnitIndex] = useState<number | null>(resolvedInitialUnit);
  const [unitLabel, setUnitLabel] = useState<string>(resolvedInitialLabel);

  const [mode, setMode] = useState<"write" | "preview">("write");
  const [expanded, setExpanded] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [copied, setCopied] = useState(false);

  // Dropdown states
  const [showTemplates, setShowTemplates] = useState(false);
  const [showAiMenu, setShowAiMenu] = useState(false);
  const [showCitePicker, setShowCitePicker] = useState(false);
  const [citeSearch, setCiteSearch] = useState("");

  // AI Assistant state
  const [aiLoading, setAiLoading] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiResultState | null>(null);
  const [compareOriginal, setCompareOriginal] = useState(false);
  const [aiFlashcardMsg, setAiFlashcardMsg] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isDirtyRef = useRef(false);
  const savingPromiseRef = useRef<Promise<NoteItem | null> | null>(null);
  const latestStateRef = useRef({
    noteId,
    title,
    content,
    category,
    tags,
    isPinned,
    unitIndex,
    unitLabel,
  });

  latestStateRef.current = {
    noteId,
    title,
    content,
    category,
    tags,
    isPinned,
    unitIndex,
    unitLabel,
  };

  const persistNote = useCallback(async (): Promise<NoteItem | null> => {
    const s = latestStateRef.current;
    if (!s.noteId && !s.title.trim() && !s.content.trim()) {
      return null;
    }

    setSaveState("saving");
    try {
      if (!s.noteId) {
        const res = await fetch("/api/notes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            documentId,
            title: s.title,
            content: s.content,
            category: s.category,
            tags: s.tags,
            isPinned: s.isPinned,
            unitIndex: s.unitIndex,
            unitLabel: s.unitIndex !== null ? s.unitLabel : "",
            sourceType: "manual",
          }),
        });
        if (!res.ok) throw new Error("Failed to create note");
        const data = await res.json();
        const created: NoteItem = data.note;
        setNoteId(created.id);
        latestStateRef.current.noteId = created.id;
        isDirtyRef.current = false;
        setSaveState("saved");
        onSaved(created, true);
        return created;
      } else {
        const res = await fetch(`/api/notes/${s.noteId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: s.title,
            content: s.content,
            category: s.category,
            tags: s.tags,
            isPinned: s.isPinned,
            unitIndex: s.unitIndex,
            unitLabel: s.unitIndex !== null ? s.unitLabel : "",
          }),
        });
        if (!res.ok) throw new Error("Failed to update note");
        const data = await res.json();
        const updated: NoteItem = data.note;
        isDirtyRef.current = false;
        setSaveState("saved");
        onSaved(updated, false);
        return updated;
      }
    } catch {
      setSaveState("idle");
      return null;
    }
  }, [documentId, onSaved]);

  const triggerSave = useCallback(() => {
    const p = persistNote();
    savingPromiseRef.current = p;
    return p;
  }, [persistNote]);

  // Debounced auto-save
  useEffect(() => {
    if (!isDirtyRef.current) return;
    const timer = setTimeout(() => {
      void triggerSave();
    }, 1000);
    return () => clearTimeout(timer);
  }, [title, content, category, tags, isPinned, unitIndex, unitLabel, triggerSave]);

  // Ctrl+S / Cmd+S shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void triggerSave();
      } else if (e.key === "Escape" && expanded) {
        setExpanded(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [triggerSave, expanded]);

  const markDirty = () => {
    isDirtyRef.current = true;
    setSaveState("idle");
  };

  const handleBack = async () => {
    if (isDirtyRef.current) {
      await triggerSave();
    }
    onBack();
  };

  const insertAtCursor = (before: string, after = "", placeholder = "") => {
    setMode("write");
    const el = textareaRef.current;
    if (!el) {
      markDirty();
      setContent((prev) => prev + before + placeholder + after);
      return;
    }
    const start = el.selectionStart ?? content.length;
    const end = el.selectionEnd ?? content.length;
    const selected = content.slice(start, end) || placeholder;
    const next =
      content.slice(0, start) + before + selected + after + content.slice(end);
    markDirty();
    setContent(next);
    requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + before.length;
      const cursorEnd = cursorStart + selected.length;
      el.setSelectionRange(cursorStart, cursorEnd);
    });
  };

  const applyTemplate = (tpl: NoteTemplate) => {
    setShowTemplates(false);
    markDirty();
    const tplContent = tpl.content[locale];
    const tplTitle = tpl.defaultTitle[locale];

    if (!content.trim()) {
      setContent(tplContent);
      if (!title.trim() && tplTitle) {
        setTitle(
          unitIndex !== null
            ? `${tplTitle}${unitLabel || `${locale === "vi" ? "Mục" : "Section"} ${unitIndex}`}`
            : tplTitle.replace(/\s*—\s*$/, "")
        );
      }
      if (tpl.id !== "blank") {
        setCategory(tpl.defaultCategory);
      }
    } else if (tplContent.trim()) {
      setContent((prev) => `${prev.trimEnd()}\n\n${tplContent}`);
    }
    setMode("write");
  };

  const addTag = (raw: string) => {
    const cleaned = raw.trim().replace(/^#/, "");
    if (!cleaned) return;
    if (!tags.some((tg) => tg.toLowerCase() === cleaned.toLowerCase())) {
      markDirty();
      setTags((prev) => [...prev, cleaned]);
    }
    setTagInput("");
  };

  const removeTag = (target: string) => {
    markDirty();
    setTags((prev) => prev.filter((tg) => tg !== target));
  };

  const handleCopyMarkdown = () => {
    const lines: string[] = [];
    if (title.trim()) lines.push(`# ${title.trim()}`, "");
    if (unitIndex !== null) {
      lines.push(`*${unitLabel || `Mục ${unitIndex}`}*`);
    }
    if (tags.length > 0) {
      lines.push(tags.map((tg) => `#${tg}`).join(" "));
    }
    if (lines.length > 0) lines.push("");
    lines.push(content);
    navigator.clipboard.writeText(lines.join("\n").trim());
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleRunAi = async (
    action:
      | "refine"
      | "summarize"
      | "feynman_check"
      | "generate_flashcards"
      | "draft_from_unit"
  ) => {
    setShowAiMenu(false);
    if (action !== "draft_from_unit" && !content.trim()) {
      setAiError(
        locale === "vi"
          ? "Hãy viết nội dung ghi chú trước khi dùng Trợ lý AI (hoặc chọn 'Soạn nháp từ mục đang đọc')."
          : "Write some note content before running AI Assist (or choose 'Draft note from current section')."
      );
      return;
    }

    setAiLoading(action);
    setAiError(null);
    setAiFlashcardMsg(null);
    setCompareOriginal(false);
    if (action !== "generate_flashcards") {
      setAiResult(null);
    }

    try {
      const res = await fetch("/api/notes/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          documentId,
          noteId,
          title,
          content,
          unitIndex: unitIndex ?? currentUnit,
          unitLabel: unitLabel || currentUnitLabel,
          count: 4,
          locale,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "AI action failed");

      if (action === "generate_flashcards") {
        const count = data.flashcards?.length || 0;
        setAiFlashcardMsg(
          locale === "vi"
            ? `Đã tạo ${count} thẻ nhớ (Flashcards) từ ghi chú này!`
            : `Created ${count} flashcards from this note!`
        );
        onFlashcardsGenerated?.(count);
      } else {
        setAiResult({
          action,
          markdown: data.markdown || "",
          score: data.score ?? null,
          verdict: data.verdict || "",
        });
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "AI action failed");
    } finally {
      setAiLoading(null);
    }
  };

  const handleManualFlashcard = async () => {
    const saved = (await triggerSave()) || initialNote;
    if (!saved) return;
    onCreateFlashcardFromNote?.(saved);
  };

  const editorBody = (
    <div
      className={`flex flex-col ${
        expanded
          ? "h-[90vh] w-full max-w-4xl rounded-2xl border shadow-2xl overflow-hidden"
          : "h-full"
      }`}
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Top Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{t("backToList")}</span>
          </button>

          <span
            className="text-[11px] font-medium px-1"
            style={{ color: "var(--text-muted)" }}
          >
            {saveState === "saving"
              ? t("autoSaving")
              : saveState === "saved"
                ? t("autoSaved")
                : ""}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              markDirty();
              setIsPinned((p) => !p);
            }}
            className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: isPinned
                ? "var(--accent-soft)"
                : "var(--bg-elevated)",
              borderColor: isPinned ? "var(--accent)" : "var(--border-subtle)",
              color: isPinned ? "var(--accent)" : "var(--text-secondary)",
            }}
            title={isPinned ? t("unpinNote") : t("pinNote")}
          >
            <Pin className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={copied ? t("copied") : t("copyMarkdown")}
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-green-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>

          {noteId && (
            <a
              href={`/api/export?documentId=${documentId}&format=markdown&noteId=${noteId}`}
              download
              className="rounded-lg border p-1.5 hover:opacity-80"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title={t("exportNotes")}
            >
              <Download className="h-3.5 w-3.5" />
            </a>
          )}

          {onCreateFlashcardFromNote && (
            <button
              type="button"
              onClick={handleManualFlashcard}
              className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title={t("actionFlashcard")}
            >
              <Layers className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={expanded ? t("collapseEditor") : t("expandEditor")}
          >
            {expanded ? (
              <Minimize2 className="h-3.5 w-3.5" />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" />
            )}
          </button>

          {noteId && onDelete && (
            <button
              type="button"
              onClick={() => {
                const current: NoteItem = {
                  id: noteId,
                  documentId,
                  title,
                  content,
                  category,
                  tags,
                  unitIndex,
                  unitLabel,
                  isPinned,
                  sourceType: initialNote?.sourceType ?? "manual",
                  createdAt: initialNote?.createdAt ?? Date.now(),
                  updatedAt: Date.now(),
                };
                onDelete(current);
                onBack();
              }}
              className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--danger)",
              }}
              title={t("delete")}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void triggerSave()}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <Check className="h-3.5 w-3.5" />
            <span>{t("save")}</span>
          </button>
        </div>
      </div>

      {/* Scrollable Editor Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
        {/* Title + Meta Row */}
        <input
          type="text"
          value={title}
          onChange={(e) => {
            markDirty();
            setTitle(e.target.value);
          }}
          placeholder={t("noteTitlePlaceholder")}
          className="w-full bg-transparent text-base font-bold outline-none placeholder:opacity-50"
          style={{ color: "var(--text-primary)" }}
        />

        {/* Scope, Category, Templates, AI Assist */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          {/* Unit Scope Picker (Searchable any page/section or Whole Lesson) */}
          {units.length > 0 ? (
            <UnitPicker
              units={units}
              value={unitIndex}
              currentUnit={currentUnit}
              allowWholeDocument
              wholeDocumentLabel={t("noteScopeWholeBook")}
              compact
              onChange={(nextUnit) => {
                markDirty();
                setUnitIndex(nextUnit);
                if (nextUnit === null) {
                  setUnitLabel("");
                } else {
                  const found = units.find((u) => u.unitIndex === nextUnit);
                  setUnitLabel(found?.displayLabel || `Mục ${nextUnit}`);
                }
              }}
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                markDirty();
                if (unitIndex !== null) {
                  setUnitIndex(null);
                  setUnitLabel("");
                } else {
                  setUnitIndex(currentUnit);
                  setUnitLabel(currentUnitLabel);
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium cursor-pointer hover:opacity-85"
              style={{
                backgroundColor:
                  unitIndex !== null
                    ? "var(--accent-soft)"
                    : "var(--bg-elevated)",
                borderColor:
                  unitIndex !== null ? "var(--accent)" : "var(--border-subtle)",
                color:
                  unitIndex !== null
                    ? "var(--accent)"
                    : "var(--text-secondary)",
              }}
            >
              {unitIndex !== null ? (
                <>
                  <MapPin className="h-3 w-3" />
                  <span>{unitLabel || `Mục ${unitIndex}`}</span>
                </>
              ) : (
                <>
                  <Globe className="h-3 w-3" />
                  <span>{t("noteScopeWholeBook")}</span>
                </>
              )}
            </button>
          )}

          {unitIndex !== null && (
            <button
              type="button"
              onClick={() => onNavigate(unitIndex)}
              className="rounded-lg border px-2 py-1 cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title={t("jumpToSource")}
            >
              ↗
            </button>
          )}

          {/* Category Selector */}
          <div className="inline-flex items-center gap-1 rounded-lg border px-1.5 py-0.5"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {(Object.keys(NOTE_CATEGORY_META) as NoteCategory[]).map((cat) => {
              const meta = NOTE_CATEGORY_META[cat];
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    markDirty();
                    setCategory(cat);
                  }}
                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active
                      ? `color-mix(in srgb, ${meta.color} 16%, transparent)`
                      : "transparent",
                    color: active ? meta.color : "var(--text-secondary)",
                  }}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: meta.color }}
                  />
                  <span>{meta.label[locale]}</span>
                </button>
              );
            })}
          </div>

          {/* Template Picker */}
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setShowTemplates((v) => !v);
                setShowAiMenu(false);
              }}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <FileText className="h-3 w-3" />
              <span>{t("chooseTemplate")}</span>
            </button>

            {showTemplates && (
              <div
                className="absolute left-0 top-full z-30 mt-1 w-64 rounded-xl border p-1.5 shadow-lg space-y-0.5"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {NOTE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="w-full rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-[var(--bg-secondary)] cursor-pointer"
                  >
                    <div className="text-xs font-semibold">
                      {tpl.label[locale]}
                    </div>
                    <div
                      className="text-[10px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {tpl.description[locale]}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* AI Assist Menu */}
          <div className="relative ml-auto">
            <button
              type="button"
              disabled={Boolean(aiLoading)}
              onClick={() => {
                setShowAiMenu((v) => !v);
                setShowTemplates(false);
              }}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-semibold cursor-pointer hover:opacity-85 disabled:opacity-50"
              style={{
                backgroundColor: "var(--accent-soft)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
            >
              {aiLoading ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="h-3 w-3" />
              )}
              <span>{t("aiAssist")}</span>
            </button>

            {showAiMenu && (
              <div
                className="absolute right-0 top-full z-30 mt-1 w-60 rounded-xl border p-1.5 shadow-lg space-y-0.5"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <button
                  type="button"
                  onClick={() => void handleRunAi("draft_from_unit")}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-secondary)] cursor-pointer"
                >
                  <Sparkles
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span>{t("aiDraftNoteFromUnit")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleRunAi("feynman_check")}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-secondary)] cursor-pointer"
                >
                  <Brain
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: "var(--accent)" }}
                  />
                  <span>{t("aiFeynmanCheck")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleRunAi("refine")}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-secondary)] cursor-pointer"
                >
                  <Wand2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{t("aiRefineNote")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleRunAi("summarize")}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-secondary)] cursor-pointer"
                >
                  <ListCollapse className="h-3.5 w-3.5 shrink-0" />
                  <span>{t("aiSummarizeNote")}</span>
                </button>
                <div
                  className="my-1 border-t"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
                <button
                  type="button"
                  onClick={() => void handleRunAi("generate_flashcards")}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium hover:bg-[var(--bg-secondary)] cursor-pointer"
                >
                  <Layers className="h-3.5 w-3.5 shrink-0" />
                  <span>{t("aiGenerateFlashcardsFromNote")}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Tags Input Row */}
        <div className="flex flex-wrap items-center gap-1.5">
          {tags.map((tg) => (
            <span
              key={tg}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
              style={{
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-secondary)",
              }}
            >
              <span>#{tg}</span>
              <button
                type="button"
                onClick={() => removeTag(tg)}
                className="cursor-pointer hover:opacity-70"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}
          <input
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                addTag(tagInput);
              } else if (
                e.key === "Backspace" &&
                !tagInput &&
                tags.length > 0
              ) {
                removeTag(tags[tags.length - 1]);
              }
            }}
            onBlur={() => {
              if (tagInput.trim()) addTag(tagInput);
            }}
            placeholder={t("addTagPlaceholder")}
            className="min-w-[110px] flex-1 bg-transparent text-[11px] outline-none"
            style={{ color: "var(--text-secondary)" }}
          />
        </div>

        {/* Markdown Formatting Toolbar + Write/Preview Tabs */}
        <div
          className="flex flex-wrap items-center justify-between gap-1.5 rounded-xl border px-2 py-1.5"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex flex-wrap items-center gap-0.5">
            {[
              {
                icon: Bold,
                title: "Bold",
                run: () => insertAtCursor("**", "**", "text"),
              },
              {
                icon: Italic,
                title: "Italic",
                run: () => insertAtCursor("*", "*", "text"),
              },
              {
                icon: Heading2,
                title: "Heading",
                run: () => insertAtCursor("\n## ", "", "Heading"),
              },
              {
                icon: List,
                title: "Bullet list",
                run: () => insertAtCursor("\n- ", "", "item"),
              },
              {
                icon: CheckSquare,
                title: "Checklist",
                run: () => insertAtCursor("\n- [ ] ", "", "task"),
              },
              {
                icon: Quote,
                title: "Quote",
                run: () => insertAtCursor("\n> ", "", "quote"),
              },
              {
                icon: Code,
                title: "Code",
                run: () => insertAtCursor("`", "`", "code"),
              },
              {
                icon: Sigma,
                title: "LaTeX Math",
                run: () => insertAtCursor("$", "$", "x^2"),
              },
            ].map((tool) => {
              const Icon = tool.icon;
              return (
                <button
                  key={tool.title}
                  type="button"
                  onClick={tool.run}
                  className="rounded-md p-1.5 cursor-pointer hover:bg-[var(--bg-elevated)]"
                  style={{ color: "var(--text-secondary)" }}
                  title={tool.title}
                >
                  <Icon className="h-3.5 w-3.5" />
                </button>
              );
            })}

            <div className="relative ml-1 inline-flex items-center">
              <button
                type="button"
                onClick={() =>
                  insertAtCursor(
                    ` [[unit:${currentUnit}|${currentUnitLabel}]] `,
                    "",
                    ""
                  )
                }
                className={`inline-flex items-center gap-1 border px-2 py-1 text-[11px] font-medium cursor-pointer hover:opacity-85 ${
                  units.length > 1 ? "rounded-l-md border-r-0" : "rounded-md"
                }`}
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--accent)",
                }}
                title={`${t("insertUnitCitation")}: ${currentUnitLabel}`}
              >
                <MapPin className="h-3 w-3" />
                <span className="hidden sm:inline">{t("insertUnitCitation")}</span>
              </button>

              {units.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setShowCitePicker((v) => !v);
                    setCiteSearch("");
                  }}
                  className="inline-flex items-center rounded-r-md border px-1 py-1 text-[11px] cursor-pointer hover:opacity-85"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--accent)",
                  }}
                  title={
                    locale === "vi"
                      ? "Chọn trang/mục bất kỳ để chèn liên kết"
                      : "Pick any page/section to cite"
                  }
                >
                  <ChevronDown className="h-3 w-3" />
                </button>
              )}

              {showCitePicker && units.length > 1 && (
                <div
                  className="absolute left-0 top-full z-40 mt-1 w-64 rounded-xl border p-2 shadow-xl space-y-1.5"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                  }}
                >
                  <input
                    type="text"
                    autoFocus
                    value={citeSearch}
                    onChange={(e) => setCiteSearch(e.target.value)}
                    placeholder={
                      locale === "vi"
                        ? "Tìm trang/mục để chèn..."
                        : "Search section to cite..."
                    }
                    className="w-full rounded-lg border px-2 py-1 text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <div className="max-h-48 overflow-y-auto space-y-0.5">
                    {units
                      .filter((u) => {
                        const q = citeSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          u.displayLabel.toLowerCase().includes(q) ||
                          String(u.unitIndex) === q
                        );
                      })
                      .map((u) => (
                        <button
                          key={u.unitIndex}
                          type="button"
                          onClick={() => {
                            insertAtCursor(
                              ` [[unit:${u.unitIndex}|${u.displayLabel}]] `,
                              "",
                              ""
                            );
                            setShowCitePicker(false);
                          }}
                          className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-xs hover:bg-[var(--bg-secondary)] cursor-pointer"
                        >
                          <span
                            className="rounded px-1 text-[10px] font-mono shrink-0"
                            style={{
                              backgroundColor: "var(--bg-secondary)",
                              color: "var(--text-muted)",
                            }}
                          >
                            {u.unitIndex}
                          </span>
                          <span className="truncate">
                            {u.heading || u.shortLabel}
                          </span>
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div
            className="flex rounded-lg border p-0.5 text-[11px]"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => setMode("write")}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium cursor-pointer"
              style={{
                backgroundColor:
                  mode === "write" ? "var(--accent-soft)" : "transparent",
                color:
                  mode === "write" ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Edit3 className="h-3 w-3" />
              <span>{t("editorWrite")}</span>
            </button>
            <button
              type="button"
              onClick={() => setMode("preview")}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium cursor-pointer"
              style={{
                backgroundColor:
                  mode === "preview" ? "var(--accent-soft)" : "transparent",
                color:
                  mode === "preview"
                    ? "var(--accent)"
                    : "var(--text-secondary)",
              }}
            >
              <Eye className="h-3 w-3" />
              <span>{t("editorPreview")}</span>
            </button>
          </div>
        </div>

        {/* Write / Preview Area */}
        {mode === "write" ? (
          <textarea
            ref={textareaRef}
            rows={expanded ? 18 : 11}
            value={content}
            onChange={(e) => {
              markDirty();
              setContent(e.target.value);
            }}
            placeholder={t("notePlaceholder")}
            className="w-full rounded-xl border p-3 text-sm leading-relaxed font-mono outline-none resize-y min-h-[220px]"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          />
        ) : (
          <div
            className="min-h-[220px] rounded-xl border p-3.5"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {content.trim() ? (
              <NoteMarkdown content={content} onNavigate={onNavigate} />
            ) : (
              <p className="text-xs italic" style={{ color: "var(--text-muted)" }}>
                {t("notePlaceholder")}
              </p>
            )}
          </div>
        )}

        {/* AI Error or Flashcard Confirmation */}
        {aiError && (
          <div
            className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{aiError}</span>
            </div>
            <button
              type="button"
              onClick={() => setAiError(null)}
              className="cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {aiFlashcardMsg && (
          <div
            className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium"
            style={{
              backgroundColor: "var(--accent-soft)",
              borderColor: "var(--accent)",
              color: "var(--accent)",
            }}
          >
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 shrink-0" />
              <span>{aiFlashcardMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setAiFlashcardMsg(null)}
              className="cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* AI Result Preview Panel (Non-destructive) */}
        {aiResult && (
          <div
            className="rounded-xl border p-3.5 space-y-3"
            style={{
              backgroundColor: "var(--bg-secondary)",
              borderColor: "var(--accent)",
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles
                  className="h-4 w-4 shrink-0"
                  style={{ color: "var(--accent)" }}
                />
                <span className="text-xs font-bold">
                  {aiResult.action === "feynman_check"
                    ? t("aiFeynmanCheck")
                    : aiResult.action === "draft_from_unit"
                      ? t("aiDraftNoteFromUnit")
                      : aiResult.action === "refine"
                        ? t("aiRefineNote")
                        : t("aiSummarizeNote")}
                </span>
                {typeof aiResult.score === "number" && (
                  <span
                    className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                    style={{
                      backgroundColor:
                        aiResult.score >= 80
                          ? "rgba(22, 163, 74, 0.16)"
                          : aiResult.score >= 55
                            ? "rgba(217, 119, 6, 0.18)"
                            : "var(--danger-soft)",
                      color:
                        aiResult.score >= 80
                          ? "#16a34a"
                          : aiResult.score >= 55
                            ? "#d97706"
                            : "var(--danger)",
                    }}
                  >
                    {t("feynmanScoreLabel")}: {aiResult.score}/100
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1">
                {(aiResult.action === "refine" ||
                  aiResult.action === "summarize") &&
                  content.trim() && (
                    <button
                      type="button"
                      onClick={() => setCompareOriginal((v) => !v)}
                      className="rounded-md border px-2 py-0.5 text-[10px] font-medium cursor-pointer"
                      style={{
                        backgroundColor: compareOriginal
                          ? "var(--accent-soft)"
                          : "var(--bg-elevated)",
                        borderColor: compareOriginal
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: compareOriginal
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      {locale === "vi" ? "So sánh bản gốc" : "Compare original"}
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() => setAiResult(null)}
                  className="p-1 cursor-pointer hover:opacity-70"
                  style={{ color: "var(--text-muted)" }}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {aiResult.verdict && (
              <p
                className="text-xs font-medium italic"
                style={{ color: "var(--text-secondary)" }}
              >
                {aiResult.verdict}
              </p>
            )}

            <div
              className={`grid gap-2.5 ${
                compareOriginal ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-1"
              }`}
            >
              {compareOriginal && (
                <div
                  className="rounded-lg border p-3 space-y-1.5"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div
                    className="text-[10px] font-bold uppercase"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {locale === "vi" ? "Bản gốc hiện tại" : "Current Original"}
                  </div>
                  <NoteMarkdown
                    content={content}
                    onNavigate={onNavigate}
                    compact
                  />
                </div>
              )}
              <div
                className="rounded-lg border p-3 space-y-1.5"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {compareOriginal && (
                  <div
                    className="text-[10px] font-bold uppercase"
                    style={{ color: "var(--accent)" }}
                  >
                    {locale === "vi" ? "Đề xuất từ AI" : "AI Suggestion"}
                  </div>
                )}
                <NoteMarkdown
                  content={aiResult.markdown}
                  onNavigate={onNavigate}
                  compact
                />
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setAiResult(null)}
                className="rounded-lg border px-2.5 py-1 text-xs cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {t("aiDismissResult")}
              </button>
              <button
                type="button"
                onClick={() => {
                  markDirty();
                  const prefix =
                    aiResult.action === "feynman_check"
                      ? `\n\n---\n### Feynman Check${typeof aiResult.score === "number" ? ` (${aiResult.score}/100)` : ""}\n`
                      : "\n\n---\n";
                  setContent((prev) => `${prev.trimEnd()}${prefix}${aiResult.markdown}`);
                  setAiResult(null);
                }}
                className="rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--accent)",
                  color: "var(--accent)",
                }}
              >
                {t("aiAppendResult")}
              </button>
              {aiResult.action !== "feynman_check" && (
                <button
                  type="button"
                  onClick={() => {
                    markDirty();
                    setContent(aiResult.markdown);
                    setAiResult(null);
                  }}
                  className="rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-foreground)",
                  }}
                >
                  {t("aiReplaceResult")}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  if (expanded) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
        style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}
        onClick={(e) => {
          if (e.target === e.currentTarget) setExpanded(false);
        }}
      >
        {editorBody}
      </div>
    );
  }

  return editorBody;
}
