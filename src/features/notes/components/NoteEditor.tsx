"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Maximize2,
  Minimize2,
  Pin,
  Check,
  Copy,
  Download,
  Layers,
  Trash2,
  FileText,
  ExternalLink,
  Link2,
  AlertCircle,
  MoreHorizontal,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { UnitOption } from "@/lib/learning/units";
import {
  NOTE_TEMPLATES,
  type NoteTemplate,
} from "@/lib/learning/note-templates";
import type {
  BacklinkMention,
  NoteCategory,
  NoteFolderItem,
  NoteItem,
} from "@/contracts";
import {
  createNoteApi,
  fetchNoteBacklinksApi,
  fetchNotesApi,
  runNoteAiApi,
  updateNoteApi,
} from "../api";
import type {
  NoteAiAction,
  NoteAiResultState,
  SelectionNoteAiAction,
} from "../schemas";
import {
  extractInlineTags,
  normalizeNoteKey,
  removeInlineTagFromMarkdown,
} from "../wikilink-parser";
import { AnchoredMenu } from "./AnchoredMenu";
import { NoteAiMenu } from "./NoteAiMenu";
import { NoteAiResultPanel } from "./NoteAiResultPanel";
import { NoteEditorMetaBar } from "./NoteEditorMetaBar";
import {
  ObsidianEditor,
  type ObsidianEditorHandle,
} from "./editor/ObsidianEditor";
import type { ObsidianAutocompleteSources } from "./editor/cm-autocomplete";

export interface NoteEditorProps {
  documentId: string;
  initialNote: NoteItem | null;
  units?: UnitOption[];
  defaultUnitIndex?: number | null;
  currentUnit: number;
  currentUnitLabel: string;
  isActiveTab?: boolean;
  backLabel?: string;
  onBack: (skipRefresh?: boolean) => void;
  onSaved: (note: NoteItem, isNew: boolean) => void;
  onDelete?: (note: NoteItem) => void;
  onNavigate: (unitIndex: number) => void;
  onOpenInPlaceNote?: (note: NoteItem) => void;
  onCreateFlashcardFromNote?: (note: NoteItem) => void;
  onCreateFlashcardFromText?: (
    front: string,
    back: string,
    unitIndex: number
  ) => void;
  onFlashcardsGenerated?: (count: number) => void;
  onFeynmanCompleted?: () => void;
  onAskTutor?: (
    prompt: string,
    unitIndex: number,
    overrideScope?: "unit" | "book"
  ) => void;
}

export function NoteEditor({
  documentId,
  initialNote,
  units = [],
  defaultUnitIndex,
  currentUnit,
  currentUnitLabel,
  isActiveTab = true,
  backLabel,
  onBack,
  onSaved,
  onDelete,
  onNavigate,
  onOpenInPlaceNote,
  onCreateFlashcardFromNote,
  onCreateFlashcardFromText,
  onFlashcardsGenerated,
  onFeynmanCompleted,
  onAskTutor,
}: NoteEditorProps) {
  const { t, locale } = useApp();
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const templatesBtnRef = useRef<HTMLButtonElement | null>(null);
  const moreBtnRef = useRef<HTMLButtonElement | null>(null);

  const effectiveDocId = initialNote ? initialNote.documentId : documentId;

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
  const [folderId, setFolderId] = useState<string | null>(
    initialNote?.folderId ?? null
  );
  const [category, setCategory] = useState<NoteCategory>(
    initialNote?.category ?? "general"
  );
  const [tags, setTags] = useState<string[]>(initialNote?.tags ?? []);
  const [aliases, setAliases] = useState<string[]>(initialNote?.aliases ?? []);
  const [isPinned, setIsPinned] = useState<boolean>(
    initialNote?.isPinned ?? false
  );
  const [unitIndex, setUnitIndex] = useState<number | null>(resolvedInitialUnit);
  const [unitLabel, setUnitLabel] = useState<string>(resolvedInitialLabel);

  const [expanded, setExpanded] = useState(false);
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "error"
  >("idle");
  const [copied, setCopied] = useState(false);

  const [showTemplates, setShowTemplates] = useState(false);
  const [showAiMenu, setShowAiMenu] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [backlinksOpen, setBacklinksOpen] = useState(false);

  const [aiLoading, setAiLoading] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<NoteAiResultState | null>(null);
  const [aiFlashcardMsg, setAiFlashcardMsg] = useState<string | null>(null);
  const [undoReplaceBackup, setUndoReplaceBackup] = useState<string | null>(
    null
  );
  const [creatingGapCards, setCreatingGapCards] = useState(false);

  const [vaultNotes, setVaultNotes] = useState<NoteItem[]>([]);
  const [vaultDocs, setVaultDocs] = useState<Array<{ id: string; title: string }>>(
    []
  );
  const [vaultFolders, setVaultFolders] = useState<NoteFolderItem[]>([]);
  const [backlinks, setBacklinks] = useState<BacklinkMention[]>([]);
  const [savedCount, setSavedCount] = useState(0);

  const obsidianEditorRef = useRef<ObsidianEditorHandle | null>(null);
  const editVersionRef = useRef(0);
  const savedVersionRef = useRef(0);
  const deletedRef = useRef(false);
  const createInFlightRef = useRef(false);
  const committedTitleRef = useRef((initialNote?.title ?? "").trim());
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;
  const initialNoteRef = useRef(initialNote);
  initialNoteRef.current = initialNote;

  // Sync external updates (e.g. Mindmap append) when there are no unsaved local edits
  useEffect(() => {
    if (!initialNote) return;
    if (editVersionRef.current === savedVersionRef.current) {
      setNoteId(initialNote.id);
      setTitle(initialNote.title);
      committedTitleRef.current = initialNote.title.trim();
      setContent(initialNote.content);
      setFolderId(initialNote.folderId ?? null);
      setCategory(initialNote.category);
      setTags(initialNote.tags);
      setAliases(initialNote.aliases ?? []);
      setIsPinned(initialNote.isPinned);
      setUnitIndex(initialNote.unitIndex);
      setUnitLabel(initialNote.unitLabel);
    }
  }, [
    initialNote?.id,
    initialNote?.title,
    initialNote?.content,
    initialNote?.folderId,
    initialNote?.category,
    initialNote?.tags,
    initialNote?.aliases,
    initialNote?.isPinned,
    initialNote?.unitIndex,
    initialNote?.unitLabel,
    initialNote,
  ]);

  useEffect(() => {
    let cancelled = false;
    fetchNotesApi({ includeVaultMeta: true })
      .then((res) => {
        if (cancelled) return;
        setVaultNotes(res.notes || []);
        setVaultDocs(res.documents || []);
        setVaultFolders(res.folders || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!noteId) {
      setBacklinks([]);
      return;
    }
    let cancelled = false;
    fetchNoteBacklinksApi(noteId)
      .then((res) => {
        if (!cancelled) setBacklinks(res.linkedMentions || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [noteId, savedCount]);

  const autocompleteSources = useMemo<ObsidianAutocompleteSources>(() => {
    const tagSet = new Set<string>(tags);
    for (const n of vaultNotes) for (const tg of n.tags) tagSet.add(tg);
    return {
      notes: vaultNotes.map((n) => ({
        id: n.id,
        title: n.title,
        aliases: n.aliases,
        content: n.content,
      })),
      documents: vaultDocs,
      tags: Array.from(tagSet),
      units: effectiveDocId === documentId ? units : [],
    };
  }, [vaultNotes, vaultDocs, tags, units, effectiveDocId, documentId]);

  const resolveVaultNote = useCallback(
    (targetTitle: string) => {
      const norm = normalizeNoteKey(targetTitle);
      return (
        vaultNotes.find(
          (n) =>
            normalizeNoteKey(n.title) === norm ||
            n.aliases.some((a) => normalizeNoteKey(a) === norm)
        ) ?? null
      );
    },
    [vaultNotes]
  );

  const latestStateRef = useRef({
    noteId,
    title,
    content,
    folderId,
    category,
    tags,
    aliases,
    isPinned,
    unitIndex,
    unitLabel,
  });
  latestStateRef.current = {
    noteId,
    title,
    content,
    folderId,
    category,
    tags,
    aliases,
    isPinned,
    unitIndex,
    unitLabel,
  };

  const inFlightSaveRef = useRef<Promise<NoteItem | null> | null>(null);

  const persistNote = useCallback(
    async (opts?: { refactorLinks?: boolean }): Promise<NoteItem | null> => {
      if (deletedRef.current) return null;
      const wantsRenameRefactor =
        Boolean(opts?.refactorLinks) &&
        Boolean(latestStateRef.current.noteId) &&
        Boolean(latestStateRef.current.title.trim()) &&
        Boolean(committedTitleRef.current) &&
        latestStateRef.current.title.trim() !== committedTitleRef.current;

      if (inFlightSaveRef.current) {
        const prev = await inFlightSaveRef.current;
        if (
          prev !== null &&
          (editVersionRef.current > savedVersionRef.current ||
            wantsRenameRefactor)
        ) {
          return persistNote(opts);
        }
        return prev;
      }

      const s = { ...latestStateRef.current };
      if (!s.noteId && !s.title.trim() && !s.content.trim()) return null;
      if (
        editVersionRef.current <= savedVersionRef.current &&
        !wantsRenameRefactor
      ) {
        return null;
      }
      const capturedVersion = editVersionRef.current;
      let saveFailed = false;

      const run = (async (): Promise<NoteItem | null> => {
        setSaveState("saving");
        try {
          if (!s.noteId) {
            createInFlightRef.current = true;
            const { note: created } = await createNoteApi({
              documentId: effectiveDocId,
              folderId: s.folderId,
              title: s.title,
              content: s.content,
              category: s.category,
              tags: s.tags,
              aliases: s.aliases,
              isPinned: s.isPinned,
              unitIndex: effectiveDocId ? s.unitIndex : null,
              unitLabel:
                effectiveDocId && s.unitIndex !== null ? s.unitLabel : "",
              sourceType: "manual",
            });
            setNoteId(created.id);
            latestStateRef.current.noteId = created.id;
            committedTitleRef.current = created.title.trim();
            savedVersionRef.current = capturedVersion;
            if (editVersionRef.current === capturedVersion) {
              setSaveState("saved");
              setTags(created.tags);
            }
            setSavedCount((c) => c + 1);
            onSaved(created, true);
            return created;
          } else {
            const { note: updated, updatedLinkedNotes } = await updateNoteApi(
              s.noteId,
              {
                folderId: s.folderId,
                title: s.title,
                content: s.content,
                category: s.category,
                tags: s.tags,
                aliases: s.aliases,
                isPinned: s.isPinned,
                unitIndex: effectiveDocId ? s.unitIndex : null,
                unitLabel:
                  effectiveDocId && s.unitIndex !== null ? s.unitLabel : "",
                updateIncomingLinks: wantsRenameRefactor,
              }
            );
            if (
              wantsRenameRefactor ||
              (!committedTitleRef.current && updated.title.trim())
            ) {
              committedTitleRef.current = updated.title.trim();
            }
            savedVersionRef.current = capturedVersion;
            if (editVersionRef.current === capturedVersion) {
              setSaveState("saved");
              setTags(updated.tags);
            }
            if (updatedLinkedNotes && updatedLinkedNotes.length > 0) {
              const map = new Map(updatedLinkedNotes.map((n) => [n.id, n]));
              setVaultNotes((prev) => prev.map((n) => map.get(n.id) ?? n));
            }
            setSavedCount((c) => c + 1);
            onSaved(updated, false);
            return updated;
          }
        } catch {
          saveFailed = true;
          setSaveState("error");
          return null;
        } finally {
          createInFlightRef.current = false;
          inFlightSaveRef.current = null;
        }
      })();

      inFlightSaveRef.current = run;
      const res = await run;
      if (
        !saveFailed &&
        !deletedRef.current &&
        editVersionRef.current > savedVersionRef.current
      ) {
        return persistNote();
      }
      return res;
    },
    [effectiveDocId, onSaved]
  );

  const handleOpenWikiLinkFromReader = useCallback(
    async (targetTitle: string) => {
      if (editVersionRef.current > savedVersionRef.current) {
        await persistNote({ refactorLinks: true });
      }
      const found = resolveVaultNote(targetTitle);
      if (found) {
        if (onOpenInPlaceNote) {
          onOpenInPlaceNote(found);
        } else {
          router.push(`/notes?noteId=${found.id}`);
        }
        return;
      }
      const { note: created } = await createNoteApi({
        documentId: null,
        title: targetTitle.trim(),
        content: `# ${targetTitle.trim()}\n\n`,
      });
      setVaultNotes((prev) => [created, ...prev]);
      if (onOpenInPlaceNote) {
        onOpenInPlaceNote(created);
      } else {
        router.push(`/notes?noteId=${created.id}`);
      }
    },
    [persistNote, resolveVaultNote, onOpenInPlaceNote, router]
  );

  const handleOpenBacklink = useCallback(
    async (sourceNoteId: string) => {
      if (editVersionRef.current > savedVersionRef.current) {
        await persistNote({ refactorLinks: true });
      }
      const found = vaultNotes.find((n) => n.id === sourceNoteId);
      if (found && onOpenInPlaceNote) {
        onOpenInPlaceNote(found);
      } else {
        router.push(`/notes?noteId=${sourceNoteId}`);
      }
    },
    [persistNote, vaultNotes, onOpenInPlaceNote, router]
  );

  // Debounced auto-save
  useEffect(() => {
    if (editVersionRef.current <= savedVersionRef.current) return;
    const timer = setTimeout(() => {
      void persistNote();
    }, 1000);
    return () => clearTimeout(timer);
  }, [
    title,
    content,
    folderId,
    category,
    tags,
    aliases,
    isPinned,
    unitIndex,
    unitLabel,
    persistNote,
  ]);

  // Flush unsaved changes on unmount (unless explicitly deleted or POST already in flight)
  useEffect(() => {
    return () => {
      if (deletedRef.current || editVersionRef.current <= savedVersionRef.current) {
        return;
      }
      const s = latestStateRef.current;
      if (!s.noteId && !s.title.trim() && !s.content.trim()) return;
      if (s.noteId) {
        const shouldRefactor =
          Boolean(s.title.trim()) &&
          Boolean(committedTitleRef.current) &&
          s.title.trim() !== committedTitleRef.current;
        if (initialNoteRef.current) {
          onSavedRef.current(
            {
              ...initialNoteRef.current,
              id: s.noteId,
              folderId: s.folderId,
              title: s.title.trim(),
              content: s.content,
              category: s.category,
              tags: s.tags,
              aliases: s.aliases,
              isPinned: s.isPinned,
              unitIndex: effectiveDocId ? s.unitIndex : null,
              unitLabel:
                effectiveDocId && s.unitIndex !== null ? s.unitLabel : "",
              updatedAt: Date.now(),
            },
            false
          );
        }
        void fetch(`/api/notes/${s.noteId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({
            folderId: s.folderId,
            title: s.title,
            content: s.content,
            category: s.category,
            tags: s.tags,
            aliases: s.aliases,
            isPinned: s.isPinned,
            unitIndex: effectiveDocId ? s.unitIndex : null,
            unitLabel:
              effectiveDocId && s.unitIndex !== null ? s.unitLabel : "",
            updateIncomingLinks: shouldRefactor,
          }),
        }).catch(() => {});
      } else if (!createInFlightRef.current) {
        void fetch("/api/notes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          body: JSON.stringify({
            documentId: effectiveDocId,
            folderId: s.folderId,
            title: s.title,
            content: s.content,
            category: s.category,
            tags: s.tags,
            aliases: s.aliases,
            isPinned: s.isPinned,
            unitIndex: effectiveDocId ? s.unitIndex : null,
            unitLabel:
              effectiveDocId && s.unitIndex !== null ? s.unitLabel : "",
            sourceType: "manual",
          }),
        }).catch(() => {});
      }
    };
  }, [effectiveDocId]);

  // Ctrl+S / Cmd+S / Escape shortcuts — ONLY fire when the Notes tab is actually visible
  useEffect(() => {
    if (!isActiveTab) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (rootRef.current && rootRef.current.offsetParent === null) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void persistNote({ refactorLinks: true });
      } else if (e.key === "Escape" && expanded) {
        setExpanded(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [persistNote, expanded, isActiveTab]);

  const markDirty = () => {
    editVersionRef.current += 1;
    setSaveState("idle");
  };

  const handleBack = async () => {
    if (editVersionRef.current > savedVersionRef.current) {
      await persistNote({ refactorLinks: true });
    }
    onBack();
  };

  const sectionFallback = (idx: number) =>
    locale === "vi" ? `Mục ${idx}` : `Section ${idx}`;

  const availableTemplates = useMemo(
    () =>
      content.trim()
        ? NOTE_TEMPLATES.filter((tpl) => tpl.id !== "blank")
        : NOTE_TEMPLATES,
    [content]
  );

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
            ? `${tplTitle}${unitLabel || sectionFallback(unitIndex)}`
            : tplTitle.replace(/\s*—\s*$/, "")
        );
      }
      if (tpl.id !== "blank") setCategory(tpl.defaultCategory);
    } else if (tplContent.trim()) {
      setContent((prev) => `${prev.trimEnd()}\n\n${tplContent}`);
    }
  };

  const addTag = (raw: string) => {
    const cleaned = raw.trim().replace(/^#/, "");
    if (!cleaned) return;
    if (!tags.some((tg) => tg.toLowerCase() === cleaned.toLowerCase())) {
      markDirty();
      setTags((prev) => [...prev, cleaned]);
    }
  };

  const inlineTagSet = useMemo(
    () => new Set(extractInlineTags(content).map((tg) => tg.toLowerCase())),
    [content]
  );

  const removeTag = (target: string) => {
    markDirty();
    setTags((prev) =>
      prev.filter((tg) => tg.toLowerCase() !== target.toLowerCase())
    );
    if (inlineTagSet.has(target.toLowerCase())) {
      const { content: cleaned, changed } = removeInlineTagFromMarkdown(
        latestStateRef.current.content,
        target
      );
      if (changed) {
        if (obsidianEditorRef.current) {
          obsidianEditorRef.current.replaceContent(cleaned);
        } else {
          setContent(cleaned);
        }
      }
    }
  };

  const handleCopyMarkdown = () => {
    const lines: string[] = [];
    if (title.trim()) lines.push(`# ${title.trim()}`, "");
    if (unitIndex !== null) {
      lines.push(`*${unitLabel || sectionFallback(unitIndex)}*`);
    }
    if (tags.length > 0) lines.push(tags.map((tg) => `#${tg}`).join(" "));
    if (lines.length > 0) lines.push("");
    lines.push(content);
    if (!navigator.clipboard?.writeText) return;
    navigator.clipboard
      .writeText(lines.join("\n").trim())
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      })
      .catch(() => {});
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
        documentId: effectiveDocId,
        noteId,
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
      const effectiveUnitIndex =
        action === "draft_from_unit" ? (unitIndex ?? currentUnit) : unitIndex;
      const effectiveUnitLabel =
        effectiveUnitIndex !== null ? unitLabel || currentUnitLabel : "";

      const data = await runNoteAiApi({
        action,
        documentId: effectiveDocId,
        noteId,
        title,
        content,
        unitIndex: effectiveUnitIndex,
        unitLabel: effectiveUnitLabel,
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
        if (action === "feynman_check") onFeynmanCompleted?.();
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
      const targetUnit = unitIndex ?? currentUnit;
      const data = await runNoteAiApi({
        action: "generate_flashcards",
        documentId: effectiveDocId ?? documentId,
        noteId,
        title:
          locale === "vi"
            ? `Lỗ hổng kiến thức Feynman — ${title || unitLabel || sectionFallback(targetUnit)}`
            : `Feynman Knowledge Gaps — ${title || unitLabel || sectionFallback(targetUnit)}`,
        content: feedbackMarkdown,
        unitIndex: targetUnit,
        unitLabel: unitLabel || currentUnitLabel,
        count: 4,
        locale,
      });
      const count = data.flashcards?.length || 0;
      setAiFlashcardMsg(
        locale === "vi"
          ? `Đã chuyển các lỗ hổng Feynman thành ${count} Flashcards!`
          : `Turned Feynman gaps into ${count} flashcards!`
      );
      onFlashcardsGenerated?.(count);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : "Failed to create cards");
    } finally {
      setCreatingGapCards(false);
    }
  };

  const handleSocraticDrillGaps = (feedbackMarkdown: string) => {
    if (!onAskTutor) return;
    const targetUnit = unitIndex ?? currentUnit;
    const snippet = feedbackMarkdown.slice(0, 1200);
    const prompt =
      locale === "vi"
        ? `Dựa trên đánh giá Feynman dưới đây cho ghi chú "${title || unitLabel || sectionFallback(targetUnit)}", hãy luyện Socratic với tôi từng bước một để vá các lỗ hổng và điểm còn thiếu. Chỉ hỏi 1 câu gợi mở đầu tiên trước.\n\nĐÁNH GIÁ FEYNMAN:\n${snippet}`
        : `Based on this Feynman evaluation for my note "${title || unitLabel || sectionFallback(targetUnit)}", run a step-by-step Socratic drill with me to close the gaps and misconceptions. Start by asking just 1 probing question.\n\nFEYNMAN FEEDBACK:\n${snippet}`;
    onAskTutor(prompt, targetUnit, unitIndex !== null ? "unit" : "book");
  };

  const handleManualFlashcard = async () => {
    setShowMoreMenu(false);
    const saved = (await persistNote()) || initialNote;
    if (!saved) return;
    onCreateFlashcardFromNote?.(saved);
  };

  const handleOpenInVault = async () => {
    setShowMoreMenu(false);
    if (editVersionRef.current > savedVersionRef.current) {
      await persistNote({ refactorLinks: true });
    }
    const targetId = latestStateRef.current.noteId || noteId;
    if (!targetId) return;
    const qs = effectiveDocId
      ? `documentId=${encodeURIComponent(effectiveDocId)}&noteId=${encodeURIComponent(targetId)}`
      : `noteId=${encodeURIComponent(targetId)}`;
    router.push(`/notes?${qs}`);
  };

  const hasAiBanner = Boolean(
    aiError || aiFlashcardMsg || aiResult || undoReplaceBackup !== null
  );

  const editorBody = (
    <div
      className={`flex flex-col min-h-0 overflow-hidden ${
        expanded
          ? "h-[90vh] w-full max-w-4xl rounded-2xl border shadow-2xl"
          : "h-full"
      }`}
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Compact Top Bar */}
      <div
        className="flex items-center justify-between gap-1.5 border-b px-2.5 py-1.5 shrink-0"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={() => void handleBack()}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium cursor-pointer hover:opacity-80 max-w-[150px]"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={backLabel || t("backToList")}
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{backLabel || t("backToList")}</span>
          </button>

          {saveState === "error" ? (
            <button
              type="button"
              onClick={() => void persistNote()}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer shrink-0"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger)",
              }}
              title={
                locale === "vi"
                  ? "Lưu thất bại — bấm thử lại"
                  : "Save failed — click to retry"
              }
            >
              <AlertCircle className="h-3 w-3" />
              <span>{locale === "vi" ? "Thử lại" : "Retry"}</span>
            </button>
          ) : (
            <span
              className="text-[10px] font-medium px-1 truncate"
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

        <div className="flex items-center gap-1 shrink-0">
          {/* Templates Menu (AnchoredMenu) */}
          <button
            ref={templatesBtnRef}
            type="button"
            onClick={() => {
              setShowTemplates((v) => !v);
              setShowAiMenu(false);
              setShowMoreMenu(false);
            }}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={t("chooseTemplate")}
          >
            <FileText className="h-3 w-3" />
            <span className="hidden sm:inline">{t("chooseTemplate")}</span>
          </button>
          <AnchoredMenu
            open={showTemplates}
            anchorRef={templatesBtnRef}
            onClose={() => setShowTemplates(false)}
            align="right"
            width={248}
          >
            {availableTemplates.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                role="menuitem"
                onClick={() => applyTemplate(tpl)}
                className="w-full rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-secondary)] cursor-pointer transition-colors"
              >
                <div className="text-xs font-semibold">{tpl.label[locale]}</div>
                <div
                  className="text-[10px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {tpl.description[locale]}
                </div>
              </button>
            ))}
          </AnchoredMenu>

          {/* AI Assist Menu */}
          <NoteAiMenu
            open={showAiMenu}
            loadingAction={aiLoading}
            hasDocument={Boolean(effectiveDocId)}
            hasContent={Boolean(content.trim())}
            onToggle={() => {
              setShowAiMenu((v) => !v);
              setShowTemplates(false);
              setShowMoreMenu(false);
            }}
            onClose={() => setShowAiMenu(false)}
            onRunAction={(action) => void handleRunAi(action)}
            className="relative"
          />

          {/* More Actions Menu (AnchoredMenu) */}
          <button
            ref={moreBtnRef}
            type="button"
            onClick={() => {
              setShowMoreMenu((v) => !v);
              setShowTemplates(false);
              setShowAiMenu(false);
            }}
            className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={t("moreActions")}
            aria-label={t("moreActions")}
          >
            <MoreHorizontal className="h-3.5 w-3.5" />
          </button>
          <AnchoredMenu
            open={showMoreMenu}
            anchorRef={moreBtnRef}
            onClose={() => setShowMoreMenu(false)}
            align="right"
            width={216}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setShowMoreMenu(false);
                markDirty();
                setIsPinned((p) => !p);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-secondary)] cursor-pointer"
            >
              <Pin
                className="h-3.5 w-3.5"
                style={{ color: isPinned ? "var(--accent)" : undefined }}
              />
              <span>{isPinned ? t("unpinNote") : t("pinNote")}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setShowMoreMenu(false);
                handleCopyMarkdown();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-secondary)] cursor-pointer"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-green-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copied ? t("copied") : t("copyMarkdown")}</span>
            </button>
            {noteId && effectiveDocId && (
              <a
                role="menuitem"
                href={`/api/export?documentId=${effectiveDocId}&format=markdown&noteId=${noteId}`}
                download
                onClick={() => setShowMoreMenu(false)}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-secondary)]"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t("exportNotes")}</span>
              </a>
            )}
            {onCreateFlashcardFromNote && (
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleManualFlashcard()}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-secondary)] cursor-pointer"
              >
                <Layers className="h-3.5 w-3.5" />
                <span>{t("actionFlashcard")}</span>
              </button>
            )}
            {noteId && (
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleOpenInVault()}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-secondary)] cursor-pointer"
                style={{ color: "var(--accent)" }}
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>{t("vaultOpenInVault")}</span>
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setShowMoreMenu(false);
                setExpanded((e) => !e);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-secondary)] cursor-pointer"
            >
              {expanded ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
              <span>{expanded ? t("collapseEditor") : t("expandEditor")}</span>
            </button>
            {noteId && onDelete && (
              <>
                <div
                  className="my-1 border-t"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowMoreMenu(false);
                    deletedRef.current = true;
                    onDelete({
                      id: noteId,
                      documentId: effectiveDocId,
                      folderId,
                      title,
                      content,
                      category,
                      tags,
                      aliases,
                      properties: initialNote?.properties ?? {},
                      dailyDate: initialNote?.dailyDate ?? null,
                      unitIndex,
                      unitLabel,
                      isPinned,
                      sourceType: initialNote?.sourceType ?? "manual",
                      createdAt: initialNote?.createdAt ?? Date.now(),
                      updatedAt: Date.now(),
                    });
                    onBack(true);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs hover:bg-[var(--bg-secondary)] cursor-pointer"
                  style={{ color: "var(--danger)" }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t("delete")}</span>
                </button>
              </>
            )}
          </AnchoredMenu>

          {/* Save Button */}
          <button
            type="button"
            onClick={() => void persistNote({ refactorLinks: true })}
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium cursor-pointer hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
            title={`${t("save")} (Ctrl+S)`}
          >
            <Check className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t("save")}</span>
          </button>
        </div>
      </div>

      {/* Prominent Title Row */}
      <div
        className="border-b px-3.5 py-2 shrink-0"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <input
          type="text"
          value={title}
          onChange={(e) => {
            markDirty();
            setTitle(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void persistNote({ refactorLinks: true });
              e.currentTarget.blur();
            }
          }}
          onBlur={() => void persistNote({ refactorLinks: true })}
          placeholder={t("noteTitlePlaceholder")}
          className="w-full bg-transparent text-base font-bold tracking-tight outline-none placeholder:opacity-45"
          style={{ color: "var(--text-primary)" }}
        />
      </div>

      {/* Collapsible 1-line Properties MetaBar */}
      <NoteEditorMetaBar
        units={effectiveDocId === documentId ? units : []}
        currentUnit={currentUnit}
        currentUnitLabel={currentUnitLabel}
        unitIndex={unitIndex}
        unitLabel={unitLabel}
        folderId={folderId}
        folders={vaultFolders}
        category={category}
        tags={tags}
        inlineTagSet={inlineTagSet}
        aliases={aliases}
        onChangeUnit={(nextUnit, nextLabel) => {
          markDirty();
          setUnitIndex(nextUnit);
          setUnitLabel(nextLabel);
        }}
        onChangeFolderId={(nextFolderId) => {
          markDirty();
          setFolderId(nextFolderId);
        }}
        onChangeCategory={(nextCat) => {
          markDirty();
          setCategory(nextCat);
        }}
        onAddTag={addTag}
        onRemoveTag={removeTag}
        onChangeAliases={(nextAliases) => {
          markDirty();
          setAliases(nextAliases);
        }}
      />

      {/* Sticky Top AI Result Drawer (immediately visible above editor) */}
      {hasAiBanner && (
        <div
          className="border-b px-3 py-2 max-h-64 overflow-y-auto shrink-0"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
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
              if (obsidianEditorRef.current) {
                obsidianEditorRef.current.replaceContent(undoReplaceBackup);
              } else {
                setContent(undoReplaceBackup);
              }
              setUndoReplaceBackup(null);
            }}
            onDismissError={() => setAiError(null)}
            onDismissFlashcardMsg={() => setAiFlashcardMsg(null)}
            onDismissResult={() => setAiResult(null)}
            onAppendResult={(res) => {
              markDirty();
              const feynmanHeader =
                locale === "vi" ? "Kiểm tra Feynman" : "Feynman Check";
              const prefix =
                res.action === "feynman_check"
                  ? `\n\n---\n### ${feynmanHeader}${typeof res.score === "number" ? ` (${res.score}/100)` : ""}\n`
                  : "\n\n---\n";
              const next = `${content.trimEnd()}${prefix}${res.markdown}`;
              if (obsidianEditorRef.current) {
                obsidianEditorRef.current.replaceContent(next);
              } else {
                setContent(next);
              }
              setAiResult(null);
            }}
            onReplaceResult={(md) => {
              setUndoReplaceBackup(content);
              markDirty();
              if (obsidianEditorRef.current) {
                obsidianEditorRef.current.replaceContent(md);
              } else {
                setContent(md);
              }
              setAiResult(null);
            }}
            onReplaceSelection={(selected, md) => {
              const cur = latestStateRef.current.content;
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
              if (obsidianEditorRef.current) {
                obsidianEditorRef.current.replaceContent(next);
              } else {
                setContent(next);
              }
              setAiResult(null);
            }}
            onCreateGapFlashcards={(md) => void handleCreateGapFlashcards(md)}
            onSocraticDrillGaps={
              onAskTutor ? handleSocraticDrillGaps : undefined
            }
            onNavigate={onNavigate}
            resolveNote={resolveVaultNote}
            onOpenWikiLink={(target) => void handleOpenWikiLinkFromReader(target)}
            onOpenDocument={(docId) => router.push(`/reader/${docId}`)}
          />
        </div>
      )}

      {/* Single-Scroll CodeMirror Editor (owns full remaining flex height) */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <ObsidianEditor
          ref={obsidianEditorRef}
          value={content}
          onChange={(next) => {
            markDirty();
            setContent(next);
          }}
          placeholder={t("notePlaceholder")}
          initialMode="live"
          compact={!expanded}
          minHeight="100%"
          units={effectiveDocId === documentId ? units : []}
          currentUnit={currentUnit}
          currentUnitLabel={currentUnitLabel}
          documentId={effectiveDocId}
          noteTitle={title}
          autocompleteSources={autocompleteSources}
          resolveNote={resolveVaultNote}
          visitedNoteIds={noteId ? [noteId] : []}
          onOpenWikiLink={(target) => void handleOpenWikiLinkFromReader(target)}
          onOpenDocument={(docId) => router.push(`/reader/${docId}`)}
          onNavigateUnit={onNavigate}
          onAskTutor={onAskTutor}
          onCreateFlashcardFromText={onCreateFlashcardFromText}
          onSelectionAiAction={(action, selected) =>
            void handleSelectionAiAction(action, selected)
          }
        />
      </div>

      {/* Compact Collapsible Backlinks Footer */}
      {backlinks.length > 0 && (
        <div
          className="border-t shrink-0"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => setBacklinksOpen((v) => !v)}
            className="flex w-full items-center justify-between px-3 py-1.5 text-[11px] font-semibold cursor-pointer hover:opacity-80"
            style={{ color: "var(--accent)" }}
          >
            <span className="inline-flex items-center gap-1.5">
              <Link2 className="h-3.5 w-3.5" />
              <span>
                {t("vaultBacklinks")} ({backlinks.length})
              </span>
            </span>
            {backlinksOpen ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronUp className="h-3.5 w-3.5" />
            )}
          </button>
          {backlinksOpen && (
            <div className="max-h-36 overflow-y-auto px-3 pb-2 space-y-1">
              {backlinks.map((bl) => (
                <button
                  key={bl.linkId}
                  type="button"
                  onClick={() => void handleOpenBacklink(bl.sourceNoteId)}
                  className="block w-full rounded-lg border px-2 py-1.5 text-left text-xs hover:border-[var(--accent)] cursor-pointer"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="font-semibold truncate">{bl.sourceTitle}</div>
                  {bl.contextSnippet && (
                    <div
                      className="text-[11px] line-clamp-1"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {bl.contextSnippet}
                    </div>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  // Keep identical DOM tree depth on expand/collapse so ObsidianEditor never remounts
  return (
    <div
      ref={rootRef}
      className={
        expanded
          ? "fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-xs"
          : "h-full"
      }
      style={expanded ? { backgroundColor: "rgba(0, 0, 0, 0.5)" } : undefined}
      onClick={(e) => {
        if (expanded && e.target === e.currentTarget) setExpanded(false);
      }}
    >
      {editorBody}
    </div>
  );
}
