import type { VisionCaptureRequest } from "@/features/vision";

import type { HighlightAnchorRect } from "./HighlightPopover";
import type { NavigationHistoryEntry } from "./useNavigationHistory";

import type { TocItem } from "@/lib/adapters/types";
import type { UnitOption } from "@/lib/learning/units";
import type {
  BookmarkItem,
  DocumentDetail,
  HighlightColor,
  HighlightItem,
  NavigationRequest,
  QuickAiAction,
  TextSelectionInfo,
} from "./types";
export interface DocumentViewerProps {
  compactMode?: boolean;
  document: DocumentDetail;
  units: UnitOption[];
  currentUnit: number;
  highlights: HighlightItem[];
  bookmarks: BookmarkItem[];
  noteCounts?: Map<number, number>;
  unitMasteryMap?: Map<number, { status: "weak" | "developing" | "strong" | "untested"; masteryScore: number | null }>;
  navigationRequest: NavigationRequest | null;
  activeHighlightId?: string | null;
  canGoBack: boolean;
  canGoForward: boolean;
  backTarget: NavigationHistoryEntry | null;
  forwardTarget: NavigationHistoryEntry | null;
  onGoBack: () => void;
  onGoForward: () => void;
  onUnitChange: (unitIndex: number) => void;
  onTocChange?: (nextToc: TocItem[]) => void;
  onNavigate: (
    unitIndex: number,
    snippet?: string,
    opts?: {
      highlightId?: string;
      matchOccurrenceIndex?: number;
      recordHistory?: boolean;
    },
  ) => void;
  onCreateHighlight: (selection: TextSelectionInfo, color: HighlightColor, openNote: boolean) => void;
  onInspectHighlight?: (item: HighlightItem, rect: HighlightAnchorRect) => void;
  onCreateBookmark: (payload: { unitIndex: number; unitLabel: string; title: string; note?: string }) => Promise<BookmarkItem | null>;
  onUpdateBookmark: (id: string, patch: { title?: string; note?: string }) => Promise<BookmarkItem | null>;
  onDeleteBookmark: (id: string) => Promise<void>;
  onQuickAiAction: (selection: TextSelectionInfo, action: QuickAiAction) => void;
  onInstantCloze?: (selection: TextSelectionInfo) => void;
  onInstantConcept?: (selection: TextSelectionInfo) => void;
  onInstantInsertNote?: (selection: TextSelectionInfo) => void;
  onRegisterPageCapture?: (fn: (() => Promise<string | null>) | null) => void;
  onQuickNoteForUnit?: (unitIndex: number) => void;
  onQuizUnit?: (unitIndex: number) => void;
  onAnalyzeImage?: (capture: VisionCaptureRequest) => void;
  onAskTutor?: (prompt: string, unitIndex: number, overrideScope?: "unit" | "book") => void;
  onCreateFlashcardFromText?: (front: string, back: string, unitIndex: number) => void;
}
