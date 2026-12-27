"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { JsonCanvasNode, NoteItem } from "@/contracts";
import type { TranslationKey } from "@/lib/i18n/translations";
import { createNoteApi, updateNoteApi, uploadNoteImageApi } from "../../api";
import { enqueueVaultWrite } from "../../hooks/useVaultAutosave";
import type { CanvasContextMenuState } from "./CanvasContextMenu";
import type { KnowledgePickerMode } from "./CanvasKnowledgePickerModal";
import { getPresentationSlides } from "./CanvasPresentationBar";
import { ensureCustomPacksHydrated } from "./shapes";
import type { CanvasController } from "./useCanvasController";

export function useCanvasWorkspaceUiState(onCloseSearch: () => void) {
  const [pickerMode, setPickerMode] = useState<KnowledgePickerMode>(null);
  const [contextMenu, setContextMenu] = useState<CanvasContextMenuState | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [mermaidOpen, setMermaidOpen] = useState(false);
  const [metadataOpen, setMetadataOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [tableEditorOpen, setTableEditorOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(msg);
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      setToast((cur) => (cur === msg ? null : cur));
    }, 2800);
  }, []);

  useEffect(() => {
    ensureCustomPacksHydrated();
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const handleEscape = useCallback(() => {
    setContextMenu(null);
    setAiOpen(false);
    setPickerMode(null);
    setMermaidOpen(false);
    setMetadataOpen(false);
    setTableEditorOpen(false);
    setCommandOpen(false);
    setShortcutsOpen(false);
    onCloseSearch();
  }, [onCloseSearch]);

  return {
    pickerMode, setPickerMode, contextMenu, setContextMenu,
    aiOpen, setAiOpen, mermaidOpen, setMermaidOpen,
    metadataOpen, setMetadataOpen, commandOpen, setCommandOpen,
    tableEditorOpen, setTableEditorOpen, shortcutsOpen, setShortcutsOpen,
    toast, showToast, handleEscape,
  };
}

export function useCanvasNoteBridge({
  ctrl,
  folderId,
  notes,
  noteMap,
  locale,
  t,
  showToast,
  onNoteUpdated,
  onNoteCreated,
  onOpenNote,
}: {
  ctrl: CanvasController;
  folderId: string | null;
  notes: NoteItem[];
  noteMap: Map<string, NoteItem>;
  locale: string;
  t: (key: TranslationKey) => string;
  showToast: (msg: string) => void;
  onNoteUpdated?: (note: NoteItem) => void;
  onNoteCreated?: (note: NoteItem) => void;
  onOpenNote: (note: NoteItem) => void;
}) {
  const handleUploadImageFile = useCallback(
    async (file: File, pos?: { x: number; y: number }) => {
      showToast(t("uploadingImage"));
      try {
        const asset = await uploadNoteImageApi(file);
        ctrl.addImageNodeAt(asset.url, asset.fileName, pos);
      } catch {
        showToast(t("imageUploadFailed"));
      }
    },
    [ctrl, showToast, t]
  );

  const handleSaveLinkedNote = useCallback(
    async (noteId: string, content: string) => {
      try {
        await enqueueVaultWrite("note:" + noteId, async () => {
          const { note } = await updateNoteApi(noteId, { content });
          onNoteUpdated?.(note);
        });
      } catch {
        showToast(t("canvasNoteSaveFailed"));
      }
    },
    [onNoteUpdated, showToast, t]
  );

  const handleConvertTextToNote = useCallback(
    async (node: JsonCanvasNode) => {
      const text = (node.text || "").trim();
      const firstLine = text
        .split(/\r?\n/)
        .map((l) => l.replace(/^#+\s*/, "").trim())
        .find(Boolean);
      const noteTitle = firstLine
        ? firstLine.slice(0, 80)
        : locale === "vi"
          ? "Ghi chú từ Canvas"
          : "Canvas Note";
      try {
        const { note } = await createNoteApi({
          title: noteTitle,
          content: text,
          folderId,
        });
        onNoteCreated?.(note);
        ctrl.updateNodesByIds(new Set([node.id]), {
          type: "file",
          file: `${note.title}.md`,
          pwNoteId: note.id,
          text: undefined,
        });
        showToast(t("savedToNote"));
      } catch {
        showToast(locale === "vi" ? "Không thể lưu ghi chú" : "Failed to save note");
      }
    },
    [folderId, ctrl, locale, onNoteCreated, showToast, t]
  );

  const handleOpenNoteById = useCallback(
    (noteId: string) => {
      const found = noteMap.get(noteId);
      if (found) onOpenNote(found);
      else showToast(locale === "vi" ? "Ghi chú liên kết không còn tồn tại" : "Linked note not found");
    },
    [noteMap, onOpenNote, showToast, locale]
  );

  const handleOpenNoteByTitle = useCallback(
    (titleText: string) => {
      const lower = titleText.trim().toLowerCase();
      const found = notes.find((n) => n.title.trim().toLowerCase() === lower);
      if (found) onOpenNote(found);
    },
    [notes, onOpenNote]
  );

  const handleToggleTagHidden = useCallback(
    (tag: string) => {
      ctrl.mutateData((prev) => {
        const cur = new Set(prev.pwHiddenTags ?? []);
        if (cur.has(tag)) cur.delete(tag);
        else cur.add(tag);
        return { ...prev, pwHiddenTags: Array.from(cur) };
      });
    },
    [ctrl]
  );

  return {
    handleUploadImageFile,
    handleSaveLinkedNote,
    handleConvertTextToNote,
    handleOpenNoteById,
    handleOpenNoteByTitle,
    handleToggleTagHidden,
  };
}

export function useCanvasStudioPanels({
  ctrl,
  locale,
  showToast,
}: {
  ctrl: CanvasController;
  locale: string;
  showToast: (msg: string) => void;
}) {
  // Draw.io Studio Mode defaults: Left Shapes + Right Format Panel open; Focus Mode hides both
  const [shapesPanelOpen, setShapesPanelOpen] = useState(true);
  const [inspectorPanelOpen, setInspectorPanelOpen] = useState(true);
  const [focusMode, setFocusMode] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const prePresentPanelsRef = useRef<{
    shapes: boolean;
    inspector: boolean;
    focus: boolean;
  } | null>(null);

  const handleToggleFocusMode = useCallback(() => {
    setFocusMode((prev) => {
      const next = !prev;
      setShapesPanelOpen(!next);
      setInspectorPanelOpen(!next);
      return next;
    });
  }, []);

  const handleStartPresentation = useCallback(() => {
    const slides = getPresentationSlides(ctrl.data.nodes);
    if (slides.length === 0) {
      showToast(
        locale === "vi"
          ? "Canvas chưa có nội dung để trình chiếu"
          : "Canvas has no content to present"
      );
      return;
    }
    prePresentPanelsRef.current = {
      shapes: shapesPanelOpen,
      inspector: inspectorPanelOpen,
      focus: focusMode,
    };
    setFocusMode(true);
    setShapesPanelOpen(false);
    setInspectorPanelOpen(false);
    setPresenting(true);
    setSlideIdx(0);
    setTimeout(() => ctrl.fitView([slides[0]]), 40);
  }, [ctrl, focusMode, inspectorPanelOpen, locale, shapesPanelOpen, showToast]);

  const handleExitPresentation = useCallback(() => {
    setPresenting(false);
    const saved = prePresentPanelsRef.current;
    prePresentPanelsRef.current = null;
    if (saved) {
      setFocusMode(saved.focus);
      setShapesPanelOpen(saved.shapes);
      setInspectorPanelOpen(saved.inspector);
    } else {
      setFocusMode(false);
      setShapesPanelOpen(true);
      setInspectorPanelOpen(true);
    }
  }, []);

  return {
    shapesPanelOpen,
    setShapesPanelOpen,
    inspectorPanelOpen,
    setInspectorPanelOpen,
    focusMode,
    presenting,
    slideIdx,
    setSlideIdx,
    handleToggleFocusMode,
    handleStartPresentation,
    handleExitPresentation,
  };
}
