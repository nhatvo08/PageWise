import type {
  RenderedSection,
  SupportedFileType,
  TocItem,
} from "@/lib/adapters/types";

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
  toc: TocItem[];
  sections: RenderedSection[];
  tags: string[];
  folder: string;
  createdAt: number;
  lastOpenedAt: number;
}

export interface TextSelectionInfo {
  text: string;
  unitIndex: number;
  unitLabel: string;
  rect: { top: number; left: number; width: number; height: number };
}

export interface NavigationRequest {
  unitIndex: number;
  snippet?: string;
  nonce: number;
}
