"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Pin,
  Copy,
  Check,
  Trash2,
  FileText,
  Columns2,
  AlertCircle,
  ChevronDown,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NOTE_TEMPLATES, type NoteTemplate } from "@/lib/learning/note-templates";
import type {
  NoteCanvasItem,
  NoteCategory,
  NoteFolderItem,
  NoteItem,
} from "@/contracts";
import { buildDocumentUnits, type UnitOption } from "@/lib/learning/units";
import type { DocumentDetail } from "@/components/viewer/types";
import { runNoteAiApi, updateNoteApi } from "../../api";
import {
  extractInlineTags,
  removeInlineTagFromMarkdown,
} from "../../wikilink-parser";
import type {
  NoteAiAction,
  NoteAiResultState,
  SelectionNoteAiAction,
} from "../../schemas";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import { NoteAiMenu } from "../NoteAiMenu";
import { NoteAiResultPanel } from "../NoteAiResultPanel";
import { AnchoredMenu } from "../AnchoredMenu";
import {
  ObsidianEditor,
  type ObsidianEditorHandle,
} from "../editor/ObsidianEditor";
import type { ObsidianAutocompleteSources } from "../editor/cm-autocomplete";
import { VaultNoteProperties } from "./VaultNoteProperties";

interface VaultNotePaneProps {
  note: NoteItem;
  allNotes: NoteItem[];
  folders: NoteFolderItem[];
  documents: VaultDocSummary[];
  allTags: string[];
  editorRef?: React.RefObject<ObsidianEditorHandle | null>;
  readOnly?: boolean;
  isDeleted?: boolean;
  canSplit?: boolean;
  onSplitRight?: () => void;
  onNoteUpdated: (note: NoteItem, updatedLinkedNotes?: NoteItem[]) => void;
  onLiveContentChange?: (noteId: string, content: string) => void;
  onDeleteNote: (note: NoteItem) => void;
  resolveNote: (title: string) => NoteItem | null;
  onOpenWikiLink: (targetTitle: string, heading?: string) => void;
  onOpenDocument: (docId: string) => void;
  onClickTag: (tag: string) => void;
  onNavigateUnit?: (docId: string, unitIndex: number) => void;
  onOpenCanvas?: (canvas: NoteCanvasItem) => void;
}

export function VaultNotePane({
  note,
  allNotes,
  folders,
  documents,
  allTags,
  editorRef,
  readOnly = false,
  isDeleted = false,
  canSplit = false,
  onSplitRight,
  onNoteUpdated,
  onLiveContentChange,
  onDeleteNote,
  resolveNote,
  onOpenWikiLink,
  onOpenDocument,
  onClickTag,
  onNavigateUnit,
  onOpenCanvas,
}: VaultNotePaneProps) {
  const { t, locale } = useApp();
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [documentId, setDocumentId] = useState<string | null>(note.documentId);
  const [unitIndex, setUnitIndex] = useState<number | null>(note.unitIndex);
  const [unitLabel, setUnitLabel] = useState<string>(note.unitLabel);
  const [docUnits, setDocUnits] = useState<UnitOption[]>([]);
  const [folderId, setFolderId] = useState<string | null>(note.folderId);
  const [category, setCategory] = useState<NoteCategory>(note.category);
  const [tags, setTags] = useState<string[]>(note.tags);
  const [aliases, setAliases] = useState<string[]>(note.aliases);
  const [properties, setProperties] = useState<Record<string, string>>(
    note.properties
  );
  const [isPinned, setIsPinned] = useState(note.isPinned);

  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [copied, setCopied] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showAiMenu, setShowAiMenu] = useState(false);
  const templatesTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [aiLoading, setAiLoading] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<NoteAiResultState | null>(null);
  const [aiFlashcardMsg, setAiFlashcardMsg] = useState<string | null>(null);
  const [undoReplaceBackup, setUndoReplaceBackup] = useState<string | null>(
    null
  );
  const [creatingGapCards, setCreatingGapCards] = useState(false);

  const editVersionRef = useRef(0);
  const savedVersionRef = useRef(0);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const localDeletedRef = useRef(false);
  const deletedRef = useRef(isDeleted);
  deletedRef.current = isDeleted || localDeletedRef.current;
  const committedTitleRef = useRef(note.title.trim());
  const onNoteUpdatedRef = useRef(onNoteUpdated);
  onNoteUpdatedRef.current = onNoteUpdated;
  const notePropRef = useRef(note);
  notePropRef.current = note;

  const latestRef = useRef({
    id: note.id,
    title,
    content,
    documentId,
    unitIndex,
    unitLabel,
    folderId,
    category,
    tags,
    aliases,
    properties,
    isPinned,
  });
  latestRef.current = {
    id: note.id,
    title,
    content,
    documentId,
    unitIndex,
    unitLabel,
    folderId,
    category,
    tags,
    aliases,
    properties,
    isPinned,
  };

  // Load linked document's units for UnitPicker & [[unit:...]] autocomplete parity
  useEffect(() => {
    if (!documentId) {
      setDocUnits([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/documents/${encodeURIComponent(documentId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { document?: DocumentDetail } | null) => {
        if (cancelled || !data?.document) return;
        setDocUnits(buildDocumentUnits(data.document, locale));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [documentId, locale]);

  // Sync external updates ONLY when there are no unsaved local edits
  useEffect(() => {
    if (editVersionRef.current === savedVersionRef.current) {
      setTitle(note.title);
      committedTitleRef.current = note.title.trim();
      setContent(note.content);
      setDocumentId(note.documentId);
      setUnitIndex(note.unitIndex);
      setUnitLabel(note.unitLabel);
      setFolderId(note.folderId);
      setCategory(note.category);
      setTags(note.tags);
      setAliases(note.aliases);
      setProperties(note.properties);
      setIsPinned(note.isPinned);
    } else if (
      folderId !== null &&
      note.folderId !== folderId &&
      !folders.some((f) => f.id === folderId)
    ) {
      // Clear stale folderId if folder was deleted externally
      setFolderId(note.folderId);
    }
  }, [
    note.id,
    note.title,
    note.content,
    note.documentId,
    note.unitIndex,
    note.unitLabel,
    note.folderId,
    note.category,
    note.tags,
    note.aliases,
    note.properties,
    note.isPinned,
    folderId,
    folders,
  ]);

  const persist = useCallback(
    async (opts?: { refactorLinks?: boolean }) => {
      if (readOnly || deletedRef.current) return;
      const wantsRenameRefactor =
        Boolean(opts?.refactorLinks) &&
        Boolean(latestRef.current.title.trim()) &&
        Boolean(committedTitleRef.current) &&
        latestRef.current.title.trim() !== committedTitleRef.current;

      if (
        editVersionRef.current <= savedVersionRef.current &&
        !wantsRenameRefactor
      ) {
        return;
      }
      if (inFlightRef.current) {
        if (wantsRenameRefactor) {
          await inFlightRef.current;
          return persist({ refactorLinks: true });
        }
        return;
      }

      const capturedVersion = editVersionRef.current;
      const s = { ...latestRef.current };
      let saveFailed = false;

      const run = (async () => {
        setSaveState("saving");
        try {
          const { note: saved, updatedLinkedNotes } = await updateNoteApi(
            s.id,
            {
              title: s.title,
              content: s.content,
              documentId: s.documentId,
              unitIndex: s.documentId ? s.unitIndex : null,
              unitLabel: s.documentId && s.unitIndex !== null ? s.unitLabel : "",
              folderId: s.folderId,
              category: s.category,
              tags: s.tags,
              aliases: s.aliases,
              properties: s.properties,
              isPinned: s.isPinned,
              updateIncomingLinks: wantsRenameRefactor,
            }
          );
          if (wantsRenameRefactor || (!committedTitleRef.current && saved.title.trim())) {
            committedTitleRef.current = saved.title.trim();
          }
          savedVersionRef.current = capturedVersion;
          if (editVersionRef.current === capturedVersion) {
            setSaveState("saved");
            setTags(saved.tags);
          }
          onNoteUpdated(saved, updatedLinkedNotes);
        } catch {
          saveFailed = true;
          setSaveState("error");
        } finally {
          inFlightRef.current = null;
          if (
            !saveFailed &&
            !deletedRef.current &&
            editVersionRef.current > savedVersionRef.current
          ) {
            void persist();
          }
        }
      })();

      inFlightRef.current = run;
      await run;
    },
    [onNoteUpdated, readOnly]
  );

  useEffect(() => {
    if (readOnly || editVersionRef.current <= savedVersionRef.current) return;
    const timer = setTimeout(() => {
      void persist();
    }, 800);
    return () => clearTimeout(timer);
  }, [
    title,
    content,
    documentId,
    unitIndex,
    unitLabel,
    folderId,
    category,
    tags,
    aliases,
    properties,
    isPinned,
    persist,
    readOnly,
  ]);

  // Flush pending dirty edits on unmount / tab switch (unless deleted)
  useEffect(() => {
    return () => {
      if (
        !readOnly &&
        !deletedRef.current &&
        editVersionRef.current > savedVersionRef.current
      ) {
        const s = latestRef.current;
        const shouldRefactor =
          Boolean(s.title.trim()) &&
          Boolean(committedTitleRef.current) &&
          s.title.trim() !== committedTitleRef.current;
        // Optimistically update parent Vault state so switching tabs back never shows stale content
        onNoteUpdatedRef.current({
          ...notePropRef.current,
          title: s.title.trim(),
          content: s.content,
          documentId: s.documentId,
          unitIndex: s.documentId ? s.unitIndex : null,
          unitLabel: s.documentId && s.unitIndex !== null ? s.unitLabel : "",
          folderId: s.folderId,
          category: s.category,
          tags: s.tags,
          aliases: s.aliases,
          properties: s.properties,
          isPinned: s.isPinned,
          updatedAt: Date.now(),
        });
        void fetch(`/api/notes/${s.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({
            title: s.title,
            content: s.content,
            documentId: s.documentId,
            unitIndex: s.documentId ? s.unitIndex : null,
            unitLabel: s.documentId && s.unitIndex !== null ? s.unitLabel : "",
            folderId: s.folderId,
            category: s.category,
            tags: s.tags,
            aliases: s.aliases,
            properties: s.properties,
            isPinned: s.isPinned,
            updateIncomingLinks: shouldRefactor,
          }),
        }).catch(() => {});
      }
    };
  }, [readOnly]);

  // Ctrl+S save shortcut (only for primary editable pane)
  useEffect(() => {
    if (readOnly) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void persist();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [persist, readOnly]);

  const markDirty = () => {
    if (readOnly) return;
    editVersionRef.current += 1;
    setSaveState("idle");
  };

  const folderNameMap = useMemo(
    () => new Map(folders.map((f) => [f.id, f.name])),
    [folders]
  );

  const autocompleteSources = useMemo<ObsidianAutocompleteSources>(
    () => ({
      notes: allNotes.map((n) => ({
        id: n.id,
        title: n.title,
        aliases: n.aliases,
        content: n.content,
        folderName: n.folderId ? folderNameMap.get(n.folderId) : undefined,
      })),
      documents,
      tags: allTags,
      units: docUnits,
    }),
    [allNotes, folderNameMap, documents, allTags, docUnits]
  );

  const inlineTagSet = useMemo(
    () => new Set(extractInlineTags(content).map((tg) => tg.toLowerCase())),
    [content]
  );

  const handleRemoveTag = useCallback(
    (targetTag: string, isInline: boolean) => {
      markDirty();
      setTags((prev) =>
        prev.filter((tg) => tg.toLowerCase() !== targetTag.toLowerCase())
      );
      if (isInline) {
        const { content: cleaned, changed } = removeInlineTagFromMarkdown(
          latestRef.current.content,
          targetTag
        );
        if (changed) {
          if (editorRef?.current) {
            editorRef.current.replaceContent(cleaned);
          } else {
            setContent(cleaned);
            onLiveContentChange?.(note.id, cleaned);
          }
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [editorRef, note.id, onLiveContentChange]
  );

  const visitedIds = useMemo(() => [note.id], [note.id]);

  const applyTemplate = (tpl: NoteTemplate) => {
    setShowTemplates(false);
    markDirty();
    const tplContent = tpl.content[locale];
    const tplTitle = tpl.defaultTitle[locale];
    if (!content.trim()) {
      setContent(tplContent);
      onLiveContentChange?.(note.id, tplContent);
      if (
        (!title.trim() || title === "Ghi chú mới" || title === "Untitled Note") &&
        tplTitle
      ) {
        setTitle(
          unitIndex !== null
            ? `${tplTitle}${unitLabel || `${locale === "vi" ? "Mục" : "Section"} ${unitIndex}`}`
            : tplTitle.replace(/\s*—\s*$/, "")
        );
      }
      if (tpl.id !== "blank") setCategory(tpl.defaultCategory);
    } else if (tplContent.trim()) {
      const next = `${content.trimEnd()}\n\n${tplContent}`;
      setContent(next);
      onLiveContentChange?.(note.id, next);
    }
  };

  const handleSelectionAiAction = async (
    action: SelectionNoteAiAction,
    selectedText: string
  ) => {
    if (!selectedText.trim() || aiLoading) return;
    setAiLoading(action);
    setAiError(null);
    setAiFlashcardMsg(null);
    setAiResult(null);
    try {
      const data = await runNoteAiApi({
        action,
        documentId,
        noteId: note.id,
        title,
        content,
        selectedText,
        locale,
      });
      setAiResult({
        action,
        selectedText,
        markdown: data.markdown || "",
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "AI action failed");
    } finally {
      setAiLoading(null);
    }
  };

  const handleRunAi = async (action: NoteAiAction) => {
    setShowAiMenu(false);
    if (action !== "draft_from_unit" && !content.trim()) {
      setAiError(
        locale === "vi"
          ? "Hãy viết nội dung ghi chú trước khi chạy Trợ lý AI."
          : "Write some note content before running AI Assist."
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
        noteId: note.id,
        title,
        content,
        unitIndex,
        unitLabel,
        count: 4,
        locale,
      });
      if (action === "generate_flashcards") {
        const count = data.flashcards?.length || 0;
        setAiFlashcardMsg(
          locale === "vi"
            ? `Đã tạo ${count} Flashcards từ ghi chú này!`
            : `Created ${count} flashcards from this note!`
        );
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

  const handleCreateGapFlashcards = async (feedbackMarkdown: string) => {
    if (creatingGapCards) return;
    setCreatingGapCards(true);
    setAiError(null);
    try {
      const data = await runNoteAiApi({
        action: "generate_flashcards",
        documentId,
        noteId: note.id,
        title:
          locale === "vi"
            ? `Lỗ hổng Feynman — ${title || "Vault"}`
            : `Feynman Gaps — ${title || "Vault"}`,
        content: feedbackMarkdown,
        unitIndex: note.unitIndex,
        unitLabel: note.unitLabel,
        count: 4,
        locale,
      });
      const count = data.flashcards?.length || 0;
      setAiFlashcardMsg(
        locale === "vi"
          ? `Đã tạo ${count} Flashcards từ lỗ hổng Feynman!`
          : `Created ${count} flashcards from Feynman gaps!`
      );
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Failed to create cards");
    } finally {
      setCreatingGapCards(false);
    }
  };

  const handleCopy = () => {
    if (!navigator.clipboard?.writeText) return;
    navigator.clipboard
      .writeText(`# ${title}\n\n${content}`)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      })
      .catch(() => {});
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Note Header Bar */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex flex-1 min-w-[180px] items-center gap-2">
          <input
            type="text"
            readOnly={readOnly}
            value={title}
            onChange={(e) => {
              markDirty();
              setTitle(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void persist({ refactorLinks: true });
                e.currentTarget.blur();
              }
            }}
            onBlur={() => void persist({ refactorLinks: true })}
            placeholder={t("noteTitlePlaceholder")}
            className="w-full bg-transparent text-lg font-bold tracking-tight outline-none placeholder:opacity-45"
            style={{ color: "var(--text-primary)" }}
          />
          {saveState === "error" ? (
            <button
              type="button"
              onClick={() => void persist()}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold shrink-0 cursor-pointer"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger)",
              }}
              title={locale === "vi" ? "Lưu thất bại — bấm thử lại" : "Save failed — click to retry"}
            >
              <AlertCircle className="h-3 w-3" />
              <span>{locale === "vi" ? "Thử lại" : "Retry"}</span>
            </button>
          ) : (
            <span
              className="text-[10px] shrink-0"
              style={{ color: "var(--text-muted)" }}
            >
              {saveState === "saving"
                ? t("autoSaving")
                : saveState === "saved"
                  ? t("autoSaved")
                  : ""}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1 min-w-0">
          {!readOnly && (
            <>
              <div className="relative">
                <button
                  ref={templatesTriggerRef}
                  type="button"
                  onClick={() => {
                    setShowTemplates((v) => !v);
                    setShowAiMenu(false);
                  }}
                  aria-expanded={showTemplates}
                  aria-haspopup="menu"
                  className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:opacity-85 transition-colors"
                  style={{
                    backgroundColor: showTemplates
                      ? "var(--accent-soft)"
                      : "var(--bg-elevated)",
                    borderColor: showTemplates
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: showTemplates
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                  }}
                >
                  <FileText className="h-3 w-3 shrink-0" />
                  <span className="hidden md:inline">{t("chooseTemplate")}</span>
                  <ChevronDown
                    className={`h-3 w-3 shrink-0 transition-transform ${
                      showTemplates ? "rotate-180" : ""
                    }`}
                  />
                </button>
                <AnchoredMenu
                  open={showTemplates}
                  anchorRef={templatesTriggerRef}
                  onClose={() => setShowTemplates(false)}
                  align="right"
                  width={260}
                >
                  {(content.trim()
                    ? NOTE_TEMPLATES.filter((tpl) => tpl.id !== "blank")
                    : NOTE_TEMPLATES
                  ).map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      role="menuitem"
                      onClick={() => applyTemplate(tpl)}
                      className="w-full rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-secondary)] cursor-pointer transition-colors"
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
                </AnchoredMenu>
              </div>

              <NoteAiMenu
                open={showAiMenu}
                loadingAction={aiLoading}
                hasDocument={Boolean(documentId)}
                hasContent={Boolean(content.trim())}
                className="relative"
                onToggle={() => {
                  setShowAiMenu((v) => !v);
                  setShowTemplates(false);
                }}
                onClose={() => setShowAiMenu(false)}
                onRunAction={(action) => void handleRunAi(action)}
              />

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
                aria-label={isPinned ? t("unpinNote") : t("pinNote")}
              >
                <Pin className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          {canSplit && onSplitRight && (
            <button
              type="button"
              onClick={onSplitRight}
              className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title={t("vaultSplitRight")}
              aria-label={t("vaultSplitRight")}
            >
              <Columns2 className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={handleCopy}
            className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={copied ? t("copied") : t("copyMarkdown")}
            aria-label={t("copyMarkdown")}
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-green-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>

          {!readOnly && (
            <button
              type="button"
              onClick={() => {
                localDeletedRef.current = true;
                deletedRef.current = true;
                onDeleteNote(note);
              }}
              className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--danger)",
              }}
              title={t("delete")}
              aria-label={t("delete")}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Obsidian Properties Bar */}
      {!readOnly && (
        <VaultNoteProperties
          documentId={documentId}
          folderId={folderId}
          category={category}
          tags={tags}
          inlineTags={inlineTagSet}
          aliases={aliases}
          properties={properties}
          unitIndex={unitIndex}
          unitLabel={unitLabel}
          units={docUnits}
          folders={folders}
          documents={documents}
          onChangeDocumentId={(v) => {
            markDirty();
            setDocumentId(v);
            setUnitIndex(null);
            setUnitLabel("");
          }}
          onChangeUnit={(nextUnit, nextLabel) => {
            markDirty();
            setUnitIndex(nextUnit);
            setUnitLabel(nextLabel);
          }}
          onChangeFolderId={(v) => {
            markDirty();
            setFolderId(v);
          }}
          onChangeCategory={(v) => {
            markDirty();
            setCategory(v);
          }}
          onChangeTags={(v) => {
            markDirty();
            setTags(v);
          }}
          onRemoveTag={handleRemoveTag}
          onChangeAliases={(v) => {
            markDirty();
            setAliases(v);
          }}
          onChangeProperties={(v) => {
            markDirty();
            setProperties(v);
          }}
        />
      )}

      {/* AI Result Banner if active */}
      {(aiError || aiFlashcardMsg || aiResult || undoReplaceBackup !== null) && (
        <div
          className="border-b px-4 py-2 shrink-0 max-h-64 overflow-y-auto"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <NoteAiResultPanel
            aiError={aiError}
            aiFlashcardMsg={aiFlashcardMsg}
            aiResult={aiResult}
            originalContent={content}
            creatingGapCards={creatingGapCards}
            undoReplaceAvailable={undoReplaceBackup !== null}
            onUndoReplace={() => {
              if (undoReplaceBackup === null) return;
              markDirty();
              if (editorRef?.current) {
                editorRef.current.replaceContent(undoReplaceBackup);
              } else {
                setContent(undoReplaceBackup);
                onLiveContentChange?.(note.id, undoReplaceBackup);
              }
              setUndoReplaceBackup(null);
            }}
            onDismissError={() => setAiError(null)}
            onDismissFlashcardMsg={() => setAiFlashcardMsg(null)}
            onDismissResult={() => setAiResult(null)}
            onAppendResult={(res) => {
              markDirty();
              const next = `${content.trimEnd()}\n\n---\n${res.markdown}`;
              if (editorRef?.current) {
                editorRef.current.replaceContent(next);
              } else {
                setContent(next);
                onLiveContentChange?.(note.id, next);
              }
              setAiResult(null);
            }}
            onReplaceResult={(md) => {
              setUndoReplaceBackup(content);
              markDirty();
              if (editorRef?.current) {
                editorRef.current.replaceContent(md);
              } else {
                setContent(md);
                onLiveContentChange?.(note.id, md);
              }
              setAiResult(null);
            }}
            onReplaceSelection={(selected, md) => {
              const cur = latestRef.current.content;
              const idx = cur.indexOf(selected);
              if (idx < 0) {
                setAiError(
                  locale === "vi"
                    ? "Không tìm thấy đoạn văn đã chọn để thay thế."
                    : "Selected text was modified and could not be replaced."
                );
                return;
              }
              setUndoReplaceBackup(cur);
              markDirty();
              const next =
                cur.slice(0, idx) + md + cur.slice(idx + selected.length);
              if (editorRef?.current) {
                editorRef.current.replaceContent(next);
              } else {
                setContent(next);
                onLiveContentChange?.(note.id, next);
              }
              setAiResult(null);
            }}
            onCreateGapFlashcards={
              documentId ? (md) => void handleCreateGapFlashcards(md) : undefined
            }
            onNavigate={(u) => documentId && onNavigateUnit?.(documentId, u)}
            resolveNote={resolveNote}
            onOpenWikiLink={onOpenWikiLink}
            onOpenDocument={onOpenDocument}
            onClickTag={onClickTag}
          />
        </div>
      )}

      {/* CodeMirror 6 Obsidian Editor */}
      <div className="flex-1 min-h-0 overflow-hidden">
        <ObsidianEditor
          ref={editorRef}
          value={content}
          readOnly={readOnly}
          onChange={(next) => {
            markDirty();
            setContent(next);
            onLiveContentChange?.(note.id, next);
          }}
          placeholder={t("notePlaceholder")}
          units={docUnits}
          documentId={documentId}
          noteTitle={title}
          autocompleteSources={autocompleteSources}
          resolveNote={resolveNote}
          visitedNoteIds={visitedIds}
          onOpenWikiLink={onOpenWikiLink}
          onOpenDocument={onOpenDocument}
          onNavigateUnit={(u) => documentId && onNavigateUnit?.(documentId, u)}
          onClickTag={onClickTag}
          onOpenCanvas={onOpenCanvas}
          onSelectionAiAction={
            readOnly
              ? undefined
              : (action, selected) =>
                  void handleSelectionAiAction(action, selected)
          }
        />
      </div>
    </div>
  );
}
