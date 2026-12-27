import type {
  RenderedSection,
  SupportedFileType,
  TocItem,
} from "@/lib/adapters/types";
import type { LearningMode } from "./learning";

export type DocumentOcrStatus = "none" | "needed" | "processing" | "done" | "failed";

export interface DocumentDetail {
  id: string;
  title: string;
  author: string;
  fileType: SupportedFileType;
  fileName: string;
  fileSize: number;
  sourceUrl: string | null;
  totalUnits: number;
  currentUnit: number;
  readingProgress: number;
  completedUnits?: number[];
  learningMode?: LearningMode | null;
  toc: TocItem[];
  sections: RenderedSection[];
  tags: string[];
  folder: string;
  mediaMeta?: Record<string, unknown>;
  ocrStatus?: DocumentOcrStatus;
  scannedPages?: number[];
  createdAt: number;
  lastOpenedAt: number;
}

export interface NormalizedRect {
  /** Normalized to [0..1] relative to the page / unit container */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface HighlightLocator {
  version: 1;
  kind: "text" | "area";
  rects?: NormalizedRect[];
  quote?: {
    exact: string;
    prefix?: string;
    suffix?: string;
  };
  imageAssetUrl?: string;
}

export interface TextSelectionInfo {
  text: string;
  unitIndex: number;
  unitLabel: string;
  rect: { top: number; left: number; width: number; height: number };
  locator?: HighlightLocator;
}

export interface NavigationRequest {
  unitIndex: number;
  snippet?: string;
  highlightId?: string;
  matchOccurrenceIndex?: number;
  nonce: number;
}
