import type React from "react";
import type { ImperativePanelHandle } from "react-resizable-panels";
import type { UnitOption } from "@/lib/learning/units";
import type { PendingChatTrigger } from "@/features/chat";
import type { QuickCardAction } from "@/components/viewer/SelectionQuickCard";
import type { HighlightAnchorRect } from "@/components/viewer/HighlightPopover";
import type { NavigationHistoryEntry } from "@/components/viewer/useNavigationHistory";
import type { PrefillFlashcard } from "@/features/flashcards";
import type { QuizExternalTrigger } from "@/features/quiz";
import type { VisionCaptureRequest } from "@/features/vision";
import type { TocItem } from "@/lib/adapters/types";
import type { MasteryStatus } from "@/lib/learning/mastery";
import type {
  BookmarkItem,
  DocumentDetail,
  HighlightColor,
  HighlightItem,
  LearningMode,
  NavigationRequest,
  NoteItem,
  NoteSourceType,
  QuickAiAction,
  StudioTab,
  TextSelectionInfo,
} from "@/contracts";

export interface WorkspaceProviderProps {
  initialDocument: DocumentDetail;
  initialHighlights?: HighlightItem[];
  initialNotes?: NoteItem[];
  initialBookmarks?: BookmarkItem[];
  initialUnit?: number;
  initialTab?: StudioTab;
  initialOpenNoteId?: string | null;
  children: React.ReactNode;
}

export interface QuickCardInstance {
  id: string;
  selection: TextSelectionInfo;
  action: QuickCardAction;
  pinned: boolean;
  zIndex: number;
}

export interface WorkspaceContextValue {
  doc: DocumentDetail;
  units: UnitOption[];
  currentUnit: number;
  currentUnitLabel: string;
  noteCountsByUnit: Map<number, number>;
  highlights: HighlightItem[];
  setHighlights: React.Dispatch<React.SetStateAction<HighlightItem[]>>;
  bookmarks: BookmarkItem[];
  notes: NoteItem[];
  setNotes: React.Dispatch<React.SetStateAction<NoteItem[]>>;
  activeTab: StudioTab;
  setActiveTab: (tab: StudioTab) => void;
  swapped: boolean;
  toggleSwapped: () => void;
  studioCollapsed: boolean;
  setStudioCollapsed: (collapsed: boolean) => void;
  studioPanelRef: React.RefObject<ImperativePanelHandle | null>;
  mobilePane: "reader" | "studio";
  setMobilePane: (pane: "reader" | "studio") => void;
  navigationRequest: NavigationRequest | null;
  canGoBack: boolean;
  canGoForward: boolean;
  backTarget: NavigationHistoryEntry | null;
  forwardTarget: NavigationHistoryEntry | null;
  handleGoBack: () => void;
  handleGoForward: () => void;
  inspectedHighlight: { item: HighlightItem; rect: HighlightAnchorRect } | null;
  handleInspectHighlight: (item: HighlightItem, rect: HighlightAnchorRect) => void;
  closeInspectedHighlight: () => void;
  handleUpdateHighlight: (
    id: string,
    patch: { color?: HighlightColor; note?: string }
  ) => Promise<void>;
  handleDeleteHighlight: (id: string) => Promise<void>;
  handleAskAiFromHighlight: (item: HighlightItem) => void;
  handleCreateBookmark: (payload: {
    unitIndex: number;
    unitLabel: string;
    title: string;
    note?: string;
  }) => Promise<BookmarkItem | null>;
  handleUpdateBookmark: (
    id: string,
    patch: { title?: string; note?: string }
  ) => Promise<BookmarkItem | null>;
  handleDeleteBookmark: (id: string) => Promise<void>;
  pendingChatTrigger: PendingChatTrigger | null;
  clearPendingChatTrigger: () => void;
  quickCards: QuickCardInstance[];
  toggleQuickCardPin: (id: string) => void;
  focusQuickCard: (id: string) => void;
  closeQuickCardById: (id: string) => void;
  closeQuickCard: () => void;
  visionCapture: VisionCaptureRequest | null;
  openVisionCapture: (capture: VisionCaptureRequest) => void;
  closeVisionCapture: () => void;
  handleContinueVisionInChat: (payload: {
    imageDataUrl: string;
    prompt: string;
    unitIndex: number;
  }) => void;
  editingHighlightId: string | null;
  clearEditingHighlight: () => void;
  quickCaptureNonce: number;
  quickCaptureUnit: number | null;
  openNoteId: string | null;
  clearOpenNote: () => void;
  prefillFlashcard: PrefillFlashcard | null;
  clearPrefillFlashcard: () => void;
  quizExternalTrigger: QuizExternalTrigger | null;
  clearQuizExternalTrigger: () => void;
  flashcardReviewNonce: number;
  flashcardsRefreshKey: number;
  bumpFlashcardsRefresh: () => void;
  weakSpotCount: number;
  setWeakSpotCount: (count: number) => void;
  unitMasteryMap: Map<
    number,
    { status: MasteryStatus; masteryScore: number | null }
  >;
  refreshWeakSpotCount: () => Promise<void>;
  loadHighlights: () => Promise<void>;
  loadNotes: () => Promise<void>;
  handleUnitChange: (unitIndex: number) => void;
  handleTocChange: (nextToc: TocItem[]) => void;
  handleNavigate: (
    unitIndex: number,
    snippet?: string,
    opts?: {
      highlightId?: string;
      matchOccurrenceIndex?: number;
      recordHistory?: boolean;
    }
  ) => void;
  handleToggleStudio: () => void;
  handleCreateHighlight: (
    selection: TextSelectionInfo,
    color: HighlightColor,
    openNote: boolean
  ) => Promise<void>;
  handleSelectHighlight: (item: HighlightItem) => void;
  handleQuickAiAction: (selection: TextSelectionInfo, action: QuickAiAction) => void;
  handleContinueQuickCardInChat: (selection: TextSelectionInfo, prompt: string) => void;
  handleAskTutorDeep: (
    prompt: string,
    unitIndex: number,
    overrideScope?: "unit" | "book"
  ) => void;
  handleLaunchRemedialQuiz: (unitIndex?: number, remedial?: boolean) => void;
  handleStartFlashcardReview: () => void;
  handleCreateFlashcardFromText: (
    front: string,
    back: string,
    unitIndex: number
  ) => void;
  handleCreateFlashcardFromHighlight: (hl: HighlightItem) => void;
  handleCreateFlashcardFromNote: (note: NoteItem) => void;
  handleQuickNoteForUnit: (unitIndex: number) => void;
  handleOpenNotesForUnit: (unitIndex: number) => void;
  handleOpenNoteById: (noteId: string) => void;
  handleSaveToNote: (payload: {
    title: string;
    content: string;
    unitIndex: number | null;
    sourceType: NoteSourceType;
    tags?: string[];
    properties?: Record<string, string>;
  }) => Promise<NoteItem | null>;
  handleAppendToNote: (payload: {
    noteId: string;
    content: string;
    tags?: string[];
    properties?: Record<string, string>;
  }) => Promise<NoteItem | null>;
  registerPageCapture: (fn: (() => Promise<string | null>) | null) => void;
  captureCurrentPageSnapshot: () => Promise<string | null>;
}

export interface WorkspaceReadingContextValue {
  docTitle: string;
  docFileType: string;
  totalUnits: number;
  currentUnit: number;
  currentUnitLabel: string;
  completedUnits: number[];
  documentLearningMode: LearningMode | null;
  navigationRequest: NavigationRequest | null;
  canGoBack: boolean;
  canGoForward: boolean;
  backTarget: NavigationHistoryEntry | null;
  forwardTarget: NavigationHistoryEntry | null;
  handleGoBack: () => void;
  handleGoForward: () => void;
  handleUnitChange: (unit: number) => void;
  handleToggleUnitCompleted: (unitIndex?: number) => Promise<void>;
  handleSetDocumentLearningMode: (mode: LearningMode) => Promise<void>;
  handleNavigate: WorkspaceContextValue["handleNavigate"];
}

export interface WorkspaceLayoutContextValue {
  activeTab: StudioTab;
  setActiveTab: (tab: StudioTab) => void;
  swapped: boolean;
  toggleSwapped: () => void;
  studioCollapsed: boolean;
  setStudioCollapsed: (collapsed: boolean) => void;
  studioPanelRef: React.RefObject<ImperativePanelHandle | null>;
  mobilePane: "reader" | "studio";
  setMobilePane: (pane: "reader" | "studio") => void;
  handleToggleStudio: () => void;
}
