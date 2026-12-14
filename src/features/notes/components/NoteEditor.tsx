"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import {
  ArrowLeft,
  Maximize2,
  Minimize2,
  Pin,
  MapPin,
  Globe,
  Check,
  Copy,
  Download,
  Layers,
  Trash2,
  X,
  FileText,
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
import type { NoteCategory, NoteItem } from "@/contracts";
import { createNoteApi, runNoteAiApi, updateNoteApi } from "../api";
import type { NoteAiAction, NoteAiResultState } from "../schemas";
import { NoteAiMenu } from "./NoteAiMenu";
import { NoteFormattingToolbar } from "./NoteFormattingToolbar";
import { NoteAiResultPanel } from "./NoteAiResultPanel";

export interface NoteEditorProps {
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

  const [showTemplates, setShowTemplates] = useState(false);
  const [showAiMenu, setShowAiMenu] = useState(false);
  const [aiLoading, setAiLoading] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<NoteAiResultState | null>(null);
  const [aiFlashcardMsg, setAiFlashcardMsg] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const isDirtyRef = useRef(false);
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
    if (!s.noteId && !s.title.trim() && !s.content.trim()) return null;

    setSaveState("saving");
    try {
      if (!s.noteId) {
        const { note: created } = await createNoteApi({
          documentId,
          title: s.title,
          content: s.content,
          category: s.category,
          tags: s.tags,
          isPinned: s.isPinned,
          unitIndex: s.unitIndex,
          unitLabel: s.unitIndex !== null ? s.unitLabel : "",
          sourceType: "manual",
        });
        setNoteId(created.id);
        latestStateRef.current.noteId = created.id;
        isDirtyRef.current = false;
        setSaveState("saved");
        onSaved(created, true);
        return created;
      } else {
        const { note: updated } = await updateNoteApi(s.noteId, {
          title: s.title,
          content: s.content,
          category: s.category,
          tags: s.tags,
          isPinned: s.isPinned,
          unitIndex: s.unitIndex,
          unitLabel: s.unitIndex !== null ? s.unitLabel : "",
        });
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

  // Debounced auto-save
  useEffect(() => {
    if (!isDirtyRef.current) return;
    const timer = setTimeout(() => {
      void persistNote();
    }, 1000);
    return () => clearTimeout(timer);
  }, [title, content, category, tags, isPinned, unitIndex, unitLabel, persistNote]);

  // Ctrl+S / Cmd+S / Escape shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void persistNote();
      } else if (e.key === "Escape" && expanded) {
        setExpanded(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [persistNote, expanded]);

  const markDirty = () => {
    isDirtyRef.current = true;
    setSaveState("idle");
  };

  const handleBack = async () => {
    if (isDirtyRef.current) await persistNote();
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
      el.setSelectionRange(cursorStart, cursorStart + selected.length);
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
      if (tpl.id !== "blank") setCategory(tpl.defaultCategory);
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
    if (unitIndex !== null) lines.push(`*${unitLabel || `Mục ${unitIndex}`}*`);
    if (tags.length > 0) lines.push(tags.map((tg) => `#${tg}`).join(" "));
    if (lines.length > 0) lines.push("");
    lines.push(content);
    navigator.clipboard.writeText(lines.join("\n").trim());
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleRunAi = async (action: NoteAiAction) => {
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
    if (action !== "generate_flashcards") setAiResult(null);

    try {
      const data = await runNoteAiApi({
        action,
        documentId,
        noteId,
        title,
        content,
        unitIndex: unitIndex ?? currentUnit,
        unitLabel: unitLabel || currentUnitLabel,
        count: 4,
        locale,
      });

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
    const saved = (await persistNote()) || initialNote;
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
                onDelete({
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
                });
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
            onClick={() => void persistNote()}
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

          <div
            className="inline-flex items-center gap-1 rounded-lg border px-1.5 py-0.5"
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

          <NoteAiMenu
            open={showAiMenu}
            loadingAction={aiLoading}
            onToggle={() => {
              setShowAiMenu((v) => !v);
              setShowTemplates(false);
            }}
            onRunAction={(action) => void handleRunAi(action)}
          />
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

        <NoteFormattingToolbar
          mode={mode}
          onModeChange={setMode}
          units={units}
          currentUnit={currentUnit}
          currentUnitLabel={currentUnitLabel}
          onInsertAtCursor={insertAtCursor}
        />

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
              <p
                className="text-xs italic"
                style={{ color: "var(--text-muted)" }}
              >
                {t("notePlaceholder")}
              </p>
            )}
          </div>
        )}

        <NoteAiResultPanel
          aiError={aiError}
          aiFlashcardMsg={aiFlashcardMsg}
          aiResult={aiResult}
          originalContent={content}
          onDismissError={() => setAiError(null)}
          onDismissFlashcardMsg={() => setAiFlashcardMsg(null)}
          onDismissResult={() => setAiResult(null)}
          onAppendResult={(res) => {
            markDirty();
            const prefix =
              res.action === "feynman_check"
                ? `\n\n---\n### Feynman Check${typeof res.score === "number" ? ` (${res.score}/100)` : ""}\n`
                : "\n\n---\n";
            setContent((prev) => `${prev.trimEnd()}${prefix}${res.markdown}`);
            setAiResult(null);
          }}
          onReplaceResult={(md) => {
            markDirty();
            setContent(md);
            setAiResult(null);
          }}
          onNavigate={onNavigate}
        />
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
