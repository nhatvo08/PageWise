import { useMemo } from "react";
import { type UnitOption } from "@/lib/learning/units";
import type { PendingChatTrigger } from "@/features/chat";
import type { Locale } from "@/lib/i18n/translations";
import type {
  DocumentDetail,
  NoteItem,
  StudioTab,
} from "@/contracts";
import { useStudyNotes } from "./useStudyNotes";
import {
  useFlashcardAndQuizTriggers,
  useQuickCardsState,
  useVisionAndChatTriggers,
  useWorkspaceNotesState,
} from "./useWorkspaceStudyActionsHelpers";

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
  const quickCardsState = useQuickCardsState();
  const notesState = useWorkspaceNotesState({
    docId,
    initialNotes,
    initialOpenNoteId,
    currentUnit,
    openStudioPanel,
    setActiveTab,
  });
  const visionAndChat = useVisionAndChatTriggers({
    openStudioPanel,
    setActiveTab,
    setPendingChatTrigger,
  });
  const flashcardAndQuiz = useFlashcardAndQuizTriggers({
    locale,
    currentUnit,
    openStudioPanel,
    setActiveTab,
  });
  const { handleSaveToNote, handleAppendToNote } = useStudyNotes({
    units,
    docFileType,
    locale,
    docId,
    setNotes: notesState.setNotes,
    notes: notesState.notes,
  });

  return useMemo(
    () => ({
      ...notesState,
      ...quickCardsState,
      ...visionAndChat,
      ...flashcardAndQuiz,
      handleSaveToNote,
      handleAppendToNote,
    }),
    [
      notesState,
      quickCardsState,
      visionAndChat,
      flashcardAndQuiz,
      handleSaveToNote,
      handleAppendToNote,
    ]
  );
}
