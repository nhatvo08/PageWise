"use client";

import { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { NOTE_TEMPLATES, type NoteTemplate } from "@/lib/learning/note-templates";
import type { NoteCategory, NoteItem } from "@/contracts";
import { useNotePreview } from "../hooks/useNotePreview";
import { extractInlineTags, removeInlineTagFromMarkdown } from "@/lib/notes/wikilink-parser";
import { type ObsidianEditorHandle } from "./editor/LazyObsidianEditor";
import type { NoteAiResultState } from "../schemas";
import { useNoteState } from "./useNoteState";

interface UseNoteActionsArgs {
  isActiveTab: boolean;
  rootRef: React.RefObject<HTMLDivElement | null>;
  persistNote: (leaving?: boolean) => Promise<NoteItem | null>;
  expanded: boolean;
  setExpanded: React.Dispatch<React.SetStateAction<boolean>>;
  editVersionRef: React.RefObject<number>;
  setSaveState: React.Dispatch<React.SetStateAction<'saved' | 'saving' | 'error' | 'idle'>>;
  savedVersionRef: React.RefObject<number>;
  latestStateRef: ReturnType<typeof useNoteState>["latestStateRef"];
  onBack: (skipRefresh?: boolean) => void;
  locale: "vi" | "en";
  content: string;
  setShowTemplates: React.Dispatch<React.SetStateAction<boolean>>;
  setContent: React.Dispatch<React.SetStateAction<string>>;
  title: string;
  setTitle: React.Dispatch<React.SetStateAction<string>>;
  unitIndex: number | null;
  unitLabel: string;
  setCategory: React.Dispatch<React.SetStateAction<NoteCategory>>;
  tags: string[];
  setTags: React.Dispatch<React.SetStateAction<string[]>>;
  obsidianEditorRef: React.RefObject<ObsidianEditorHandle | null>;
  setCopied: React.Dispatch<React.SetStateAction<boolean>>;
  onAskTutor: ((prompt: string, unitIndex: number, overrideScope?: 'unit' | 'book') => void) | undefined;
  currentUnit: number;
  setShowMoreMenu: React.Dispatch<React.SetStateAction<boolean>>;
  lastSaved: React.RefObject<NoteItem | null>;
  onCreateFlashcardFromNote: ((note: NoteItem) => void) | undefined;
  noteId: string | null;
  effectiveDocId: string | null;
  router: ReturnType<typeof useRouter>;
  aiError: string | null;
  aiFlashcardMsg: string | null;
  aiResult: NoteAiResultState | null;
  undoReplaceBackup: string | null;
}

export function useNoteActions({
  isActiveTab, rootRef, persistNote, expanded, setExpanded, editVersionRef, setSaveState,
  savedVersionRef, latestStateRef, onBack, locale, content, setShowTemplates, setContent,
  title, setTitle, unitIndex, unitLabel, setCategory, tags, setTags, obsidianEditorRef,
  setCopied, onAskTutor, currentUnit, setShowMoreMenu, lastSaved, onCreateFlashcardFromNote,
  noteId, effectiveDocId, router, aiError, aiFlashcardMsg, aiResult, undoReplaceBackup,
}: UseNoteActionsArgs) {
  // Ctrl+S / Cmd+S / Escape shortcuts — ONLY fire when the Notes tab is actually visible
  useEffect(() => {
    if (!isActiveTab) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (rootRef.current && rootRef.current.offsetParent === null) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void persistNote();
      } else if (e.key === "Escape" && expanded) {
        setExpanded(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [persistNote, expanded, isActiveTab, rootRef, setExpanded]);

  const markDirty = () => {
    editVersionRef.current += 1;
    setSaveState("idle");
  };

  const handleBack = async () => {
    if (editVersionRef.current > savedVersionRef.current) {
      await persistNote();
      const draft = latestStateRef.current;
      if (editVersionRef.current > savedVersionRef.current &&
          (draft.noteId || draft.title.trim() || draft.content.trim())) return;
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

  const indexedContent = useNotePreview(content);
  const inlineTagSet = useMemo(
    () => new Set(extractInlineTags(indexedContent).map((tg) => tg.toLowerCase())),
    [indexedContent]
  );

  const removeTag = (target: string) => {
    markDirty();
    setTags((prev) =>
      prev.filter((tg) => tg.toLowerCase() !== target.toLowerCase())
    );
    if (indexedContent !== content || inlineTagSet.has(target.toLowerCase())) {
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
    const saved = (await persistNote()) || lastSaved.current;
    if (!saved || editVersionRef.current > savedVersionRef.current) return;
    onCreateFlashcardFromNote?.(saved);
  };

  const handleOpenInVault = async () => {
    setShowMoreMenu(false);
    if (editVersionRef.current > savedVersionRef.current) {
      await persistNote();
      if (editVersionRef.current > savedVersionRef.current) return;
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

  return {
    handleBack, availableTemplates, applyTemplate, markDirty, handleCopyMarkdown,
    handleManualFlashcard, handleOpenInVault, inlineTagSet, addTag, removeTag, hasAiBanner,
    handleSocraticDrillGaps,
  };
}
