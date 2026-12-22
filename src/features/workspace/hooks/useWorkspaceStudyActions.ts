import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { fetchNotesApi, onVaultChange } from "@/features/notes";
import { type UnitOption } from "@/lib/learning/units";
import type { PendingChatTrigger } from "@/features/chat";
import type { PrefillFlashcard } from "@/features/flashcards";
import type { QuizExternalTrigger } from "@/features/quiz";
import type { VisionCaptureRequest } from "@/features/vision";
import type { Locale } from "@/lib/i18n/translations";
import type {
  DocumentDetail, HighlightItem, NoteItem, QuickAiAction, StudioTab, TextSelectionInfo,
} from "@/contracts";
import type { QuickCardInstance } from "../workspace-types";
import { useStudyNotes } from "./useStudyNotes";

interface UseWorkspaceStudyActionsArgs {
  docId: string;
  docFileType: DocumentDetail["fileType"];
  locale: Locale;
  units: UnitOption[];
  currentUnit: number;
  initialNotes: NoteItem[];
  initialOpenNoteId: string | null;
  openStudioPanel: () => void;
  setActiveTab: (tab: StudioTab) => void;
  setPendingChatTrigger: (trigger: PendingChatTrigger | null) => void;
}

export function useWorkspaceStudyActions({
  docId,
  docFileType,
  locale,
  units,
  currentUnit,
  initialNotes,
  initialOpenNoteId,
  openStudioPanel,
  setActiveTab,
  setPendingChatTrigger,
}: UseWorkspaceStudyActionsArgs) {
  const [notes, setNotes] = useState<NoteItem[]>(initialNotes);
  const [quickCards, setQuickCards] = useState<QuickCardInstance[]>([]);
  const quickCardZRef = useRef(50);
  const quickCardSeqRef = useRef(0);
  const [visionCapture, setVisionCapture] =
    useState<VisionCaptureRequest | null>(null);
  const [quickCaptureNonce, setQuickCaptureNonce] = useState(0);
  const [quickCaptureUnit, setQuickCaptureUnit] = useState<number | null>(null);
  const [openNoteId, setOpenNoteId] = useState<string | null>(
    initialOpenNoteId
  );
  const [prefillFlashcard, setPrefillFlashcard] =
    useState<PrefillFlashcard | null>(null);
  const [quizExternalTrigger, setQuizExternalTrigger] =
    useState<QuizExternalTrigger | null>(null);
  const [flashcardReviewNonce, setFlashcardReviewNonce] = useState(0);
  const [flashcardsRefreshKey, setFlashcardsRefreshKey] = useState(0);

  const noteCountsByUnit = useMemo(() => {
    const map = new Map<number, number>();
    for (const n of notes) {
      if (n.unitIndex !== null) {
        map.set(n.unitIndex, (map.get(n.unitIndex) || 0) + 1);
      }
    }
    return map;
  }, [notes]);

  const noteRequest = useRef<AbortController | null>(null);
  const loadNotes = useCallback(async () => {
    noteRequest.current?.abort();
    const request = new AbortController();
    noteRequest.current = request;
    try {
      const data = await fetchNotesApi({ documentId: docId, signal: request.signal });
      if (!request.signal.aborted) setNotes(data.notes);
    } catch {
      // A failed background refresh must preserve the reader's current notes.
    }
  }, [docId]);

  useEffect(() => {
    const unsubscribe = onVaultChange(() => void loadNotes());
    return () => {
      unsubscribe();
      noteRequest.current?.abort();
    };
  }, [loadNotes]);

  const handleQuickAiAction = useCallback(
    (selection: TextSelectionInfo, action: QuickAiAction) => {
      quickCardZRef.current += 1;
      const nextZ = quickCardZRef.current;
      setQuickCards((prev) => {
        const unpinnedIdx = prev.findLastIndex((c) => !c.pinned);
        if (unpinnedIdx >= 0) {
          const next = [...prev];
          next[unpinnedIdx] = {
            ...next[unpinnedIdx],
            selection,
            action,
            zIndex: nextZ,
          };
          return next;
        }
        quickCardSeqRef.current += 1;
        return [
          ...prev,
          {
            id: `qc-${Date.now()}-${quickCardSeqRef.current}`,
            selection,
            action,
            pinned: false,
            zIndex: nextZ,
          },
        ];
      });
    },
    []
  );

  const handleContinueQuickCardInChat = useCallback(
    (selection: TextSelectionInfo, prompt: string) => {
      openStudioPanel();
      setActiveTab("chat");
      setPendingChatTrigger({
        selection,
        customPrompt: prompt,
        overrideScope: "selection",
        unitIndex: selection.unitIndex,
        nonce: Date.now(),
      });
    },
    [openStudioPanel, setActiveTab, setPendingChatTrigger]
  );

  const openVisionCapture = useCallback((capture: VisionCaptureRequest) => {
    setVisionCapture(capture);
  }, []);

  const closeVisionCapture = useCallback(() => {
    setVisionCapture(null);
  }, []);

  const handleContinueVisionInChat = useCallback(
    (payload: { imageDataUrl: string; prompt: string; unitIndex: number }) => {
      openStudioPanel();
      setActiveTab("chat");
      setPendingChatTrigger({
        customPrompt: payload.prompt,
        imageDataUrl: payload.imageDataUrl,
        overrideScope: "unit",
        unitIndex: payload.unitIndex,
        nonce: Date.now(),
      });
    },
    [openStudioPanel, setActiveTab, setPendingChatTrigger]
  );

  const handleAskTutorDeep = useCallback(
    (
      prompt: string,
      unitIndex: number,
      overrideScope: "unit" | "book" = "unit"
    ) => {
      openStudioPanel();
      setActiveTab("chat");
      setPendingChatTrigger({
        customPrompt: prompt,
        overrideScope,
        unitIndex,
        nonce: Date.now(),
      });
    },
    [openStudioPanel, setActiveTab, setPendingChatTrigger]
  );

  const handleLaunchRemedialQuiz = useCallback(
    (unitIndex?: number, remedial = false) => {
      openStudioPanel();
      setActiveTab("quiz");
      setQuizExternalTrigger(
        unitIndex
          ? {
              scope: "unit",
              remedial,
              startUnit: unitIndex,
              endUnit: unitIndex,
              bloomLevel: "apply",
              autoGenerate: true,
              nonce: Date.now(),
            }
          : {
              scope: "mistakes",
              bloomLevel: "apply",
              autoGenerate: true,
              nonce: Date.now(),
            }
      );
    },
    [openStudioPanel, setActiveTab]
  );

  const handleStartFlashcardReview = useCallback(() => {
    openStudioPanel();
    setActiveTab("flashcards");
    setFlashcardReviewNonce((n) => n + 1);
  }, [openStudioPanel, setActiveTab]);

  const handleCreateFlashcardFromText = useCallback(
    (front: string, back: string, unitIndex: number) => {
      setPrefillFlashcard({ front, back, unitIndex, nonce: Date.now() });
      setActiveTab("flashcards");
      openStudioPanel();
    },
    [openStudioPanel, setActiveTab]
  );

  const handleQuickNoteForUnit = useCallback(
    (unitIndex: number) => {
      openStudioPanel();
      setActiveTab("notes");
      setQuickCaptureUnit(unitIndex);
      setQuickCaptureNonce((n) => n + 1);
    },
    [openStudioPanel, setActiveTab]
  );

  const handleOpenNotesForUnit = useCallback(
    (unitIndex: number) => {
      openStudioPanel();
      setActiveTab("notes");
      const existing = notes.find((n) => n.unitIndex === unitIndex);
      if (existing) {
        setOpenNoteId(existing.id);
      } else {
        setQuickCaptureUnit(unitIndex);
        setQuickCaptureNonce((n) => n + 1);
      }
    },
    [notes, openStudioPanel, setActiveTab]
  );

  // Quick Capture shortcut: Alt+N (ignores IME composition and macOS Option+N dead-key typing)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.key === "Dead") return;
      if (
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        e.key.toLowerCase() === "n"
      ) {
        const target = e.target as HTMLElement | null;
        const isEditable =
          target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.isContentEditable);
        if (isEditable) return;
        e.preventDefault();
        openStudioPanel();
        setActiveTab("notes");
        setQuickCaptureUnit(currentUnit);
        setQuickCaptureNonce((n) => n + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [openStudioPanel, setActiveTab, currentUnit]);

  const handleOpenNoteById = useCallback(
    (noteId: string) => {
      openStudioPanel();
      setActiveTab("notes");
      setOpenNoteId(noteId);
    },
    [openStudioPanel, setActiveTab]
  );

  const { handleSaveToNote, handleAppendToNote } = useStudyNotes({ units, docFileType, locale, docId, setNotes, notes });
  const handleCreateFlashcardFromHighlight = useCallback(
    (hl: HighlightItem) =>
      handleCreateFlashcardFromText(
        hl.note ||
          (locale === "vi"
            ? `Ý chính từ ${hl.unitLabel}:`
            : `Key idea from ${hl.unitLabel}:`),
        hl.selectedText,
        hl.unitIndex
      ),
    [handleCreateFlashcardFromText, locale]
  );

  const handleCreateFlashcardFromNote = useCallback(
    (note: NoteItem) =>
      handleCreateFlashcardFromText(
        note.title ||
          (locale === "vi"
            ? `Ý chính từ ${note.unitLabel || "ghi chú bài học"}:`
            : `Key concept from ${note.unitLabel || "lesson note"}:`),
        note.content.slice(0, 1500),
        note.unitIndex || currentUnit
      ),
    [handleCreateFlashcardFromText, locale, currentUnit]
  );

  const closeQuickCard = useCallback(() => setQuickCards([]), []);
  const closeQuickCardById = useCallback(
    (id: string) => setQuickCards((prev) => prev.filter((c) => c.id !== id)),
    []
  );
  const toggleQuickCardPin = useCallback((id: string) => {
    setQuickCards((prev) =>
      prev.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c))
    );
  }, []);
  const focusQuickCard = useCallback((id: string) => {
    quickCardZRef.current += 1;
    const nextZ = quickCardZRef.current;
    setQuickCards((prev) =>
      prev.map((c) => (c.id === id ? { ...c, zIndex: nextZ } : c))
    );
  }, []);
  const clearPrefillFlashcard = useCallback(
    () => setPrefillFlashcard(null),
    []
  );
  const clearQuizExternalTrigger = useCallback(
    () => setQuizExternalTrigger(null),
    []
  );
  const bumpFlashcardsRefresh = useCallback(
    () => setFlashcardsRefreshKey((n) => n + 1),
    []
  );
  const clearOpenNote = useCallback(() => setOpenNoteId(null), []);

  return useMemo(
    () => ({
      notes,
      setNotes,
      noteCountsByUnit,
      loadNotes,
      quickCards,
      toggleQuickCardPin,
      focusQuickCard,
      closeQuickCardById,
      closeQuickCard,
      visionCapture,
      openVisionCapture,
      closeVisionCapture,
      handleContinueVisionInChat,
      quickCaptureNonce,
      quickCaptureUnit,
      openNoteId,
      setOpenNoteId,
      clearOpenNote,
      prefillFlashcard,
      clearPrefillFlashcard,
      quizExternalTrigger,
      clearQuizExternalTrigger,
      flashcardReviewNonce,
      flashcardsRefreshKey,
      bumpFlashcardsRefresh,
      handleQuickAiAction,
      handleContinueQuickCardInChat,
      handleAskTutorDeep,
      handleLaunchRemedialQuiz,
      handleStartFlashcardReview,
      handleCreateFlashcardFromText,
      handleCreateFlashcardFromHighlight,
      handleCreateFlashcardFromNote,
      handleQuickNoteForUnit,
      handleOpenNotesForUnit,
      handleOpenNoteById,
      handleSaveToNote,
      handleAppendToNote,
    }),
    [
      notes,
      noteCountsByUnit,
      loadNotes,
      quickCards,
      toggleQuickCardPin,
      focusQuickCard,
      closeQuickCardById,
      closeQuickCard,
      visionCapture,
      openVisionCapture,
      closeVisionCapture,
      handleContinueVisionInChat,
      quickCaptureNonce,
      quickCaptureUnit,
      openNoteId,
      clearOpenNote,
      prefillFlashcard,
      clearPrefillFlashcard,
      quizExternalTrigger,
      clearQuizExternalTrigger,
      flashcardReviewNonce,
      flashcardsRefreshKey,
      bumpFlashcardsRefresh,
      handleQuickAiAction,
      handleContinueQuickCardInChat,
      handleAskTutorDeep,
      handleLaunchRemedialQuiz,
      handleStartFlashcardReview,
      handleCreateFlashcardFromText,
      handleCreateFlashcardFromHighlight,
      handleCreateFlashcardFromNote,
      handleQuickNoteForUnit,
      handleOpenNotesForUnit,
      handleOpenNoteById,
      handleSaveToNote,
      handleAppendToNote,
    ]
  );
}
