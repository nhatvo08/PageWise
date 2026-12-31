export {
  type JsonCanvasColor, type JsonCanvasSide, type CanvasEdgePathStyle,
  type CanvasEdgeLineStyle, type BuiltinCanvasShapeType, type CanvasShapeType,
  type CanvasShapeParams, type CanvasArrowHead, type CanvasNodeStyle, type CanvasManualGuide,
  type CanvasTableData, type CanvasCustomStencil, type CanvasDiagramSettings,
  type CanvasLayer, type CanvasWaypoint, type CanvasPathPoint, type CanvasPort,
  type CanvasPageMeta, type CanvasPage, type JsonCanvasNode, type JsonCanvasEdge,
  type JsonCanvasData, type NoteCanvasItem,
} from "./canvas";

export type LearningMode = "deep_mastery" | "exam_cram";
export type WorkspaceMode = "study" | "workspace";

export type StudyArtifactSource =
  | "ai"
  | "deterministic"
  | "manual"
  | "ai_upgraded";

export type HighlightColor = "yellow" | "green" | "blue" | "pink" | "purple";

export type HighlightSemanticRole =
  | "key_point"
  | "definition"
  | "example"
  | "confusion"
  | "exam_focus";

export interface HighlightSemanticEntry {
  role: HighlightSemanticRole;
  labelVi: string;
  labelEn: string;
}

export type HighlightSemanticMap = Record<HighlightColor, HighlightSemanticEntry>;

export const DEFAULT_HIGHLIGHT_SEMANTICS: HighlightSemanticMap = {
  yellow: { role: "key_point", labelVi: "Ý chính", labelEn: "Key Point" },
  blue: { role: "definition", labelVi: "Định nghĩa / Khái niệm", labelEn: "Definition / Concept" },
  green: { role: "example", labelVi: "Ví dụ / Ứng dụng", labelEn: "Example / Application" },
  pink: { role: "confusion", labelVi: "Chưa hiểu / Cần hỏi", labelEn: "Confusion / Question" },
  purple: { role: "exam_focus", labelVi: "Trọng tâm thi", labelEn: "Exam Focus" },
};

const VALID_ROLES = new Set<HighlightSemanticRole>([
  "key_point",
  "definition",
  "example",
  "confusion",
  "exam_focus",
]);

const HIGHLIGHT_COLORS: readonly HighlightColor[] = [
  "yellow",
  "blue",
  "green",
  "pink",
  "purple",
];

export function parseHighlightSemantics(raw?: string): HighlightSemanticMap {
  const base: HighlightSemanticMap = {
    yellow: { ...DEFAULT_HIGHLIGHT_SEMANTICS.yellow },
    blue: { ...DEFAULT_HIGHLIGHT_SEMANTICS.blue },
    green: { ...DEFAULT_HIGHLIGHT_SEMANTICS.green },
    pink: { ...DEFAULT_HIGHLIGHT_SEMANTICS.pink },
    purple: { ...DEFAULT_HIGHLIGHT_SEMANTICS.purple },
  };
  if (!raw || !raw.trim()) return base;
  try {
    const parsed = JSON.parse(raw) as Record<string, Partial<HighlightSemanticEntry>>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return base;
    for (const color of HIGHLIGHT_COLORS) {
      const entry = parsed[color];
      if (!entry || typeof entry !== "object") continue;
      if (entry.role && VALID_ROLES.has(entry.role)) {
        base[color].role = entry.role;
      }
      if (typeof entry.labelVi === "string" && entry.labelVi.trim()) {
        base[color].labelVi = entry.labelVi.trim().slice(0, 60);
      }
      if (typeof entry.labelEn === "string" && entry.labelEn.trim()) {
        base[color].labelEn = entry.labelEn.trim().slice(0, 60);
      }
    }
  } catch {
    return base;
  }
  return base;
}

export function getHighlightRoleLabel(
  color: HighlightColor,
  locale: "vi" | "en",
  semanticsMap?: HighlightSemanticMap
): string {
  const entry = (semanticsMap ?? DEFAULT_HIGHLIGHT_SEMANTICS)[color] ?? DEFAULT_HIGHLIGHT_SEMANTICS.yellow;
  return locale === "vi" ? entry.labelVi : entry.labelEn;
}

export interface HighlightItem {
  id: string;
  documentId: string;
  documentTitle?: string;
  color: HighlightColor;
  selectedText: string;
  note: string;
  unitIndex: number;
  unitLabel: string;
  locatorJson: string;
  createdAt: number;
  updatedAt: number;
}

export interface BookmarkItem {
  id: string;
  documentId: string;
  unitIndex: number;
  unitLabel: string;
  title: string;
  note: string;
  createdAt: number;
  updatedAt: number;
}

export type NoteCategory = "general" | "key_idea" | "question" | "review";

export type NoteSourceType =
  | "manual"
  | "ai_chat"
  | "summary"
  | "merged_highlights"
  | "daily"
  | "import";

export interface NoteItem {
  id: string;
  documentId: string | null;
  documentTitle?: string;
  folderId: string | null;
  title: string;
  content: string;
  category: NoteCategory;
  tags: string[];
  aliases: string[];
  properties: Record<string, string>;
  dailyDate: string | null;
  unitIndex: number | null;
  unitLabel: string;
  isPinned: boolean;
  sourceType: NoteSourceType;
  backlinkCount?: number;
  outgoingLinkCount?: number;
  createdAt: number;
  updatedAt: number;
}

export interface NoteFolderItem {
  id: string;
  name: string;
  parentId: string | null;
  icon: string;
  sortOrder: number;
  createdAt: number;
  updatedAt: number;
}

export type NoteLinkType = "wikilink" | "embed" | "doc_ref" | "unit_ref";

export interface NoteLinkItem {
  id: string;
  sourceNoteId: string;
  targetNoteId: string | null;
  targetDocId: string | null;
  targetTitle: string;
  targetHeading: string;
  alias: string;
  linkType: NoteLinkType;
  contextSnippet: string;
  createdAt: number;
}

export interface BacklinkMention {
  linkId: string;
  sourceNoteId: string;
  sourceTitle: string;
  sourceFolderId: string | null;
  sourceDocumentId: string | null;
  linkType: NoteLinkType;
  targetHeading: string;
  contextSnippet: string;
  updatedAt: number;
}

export interface UnlinkedMention {
  sourceNoteId: string;
  sourceTitle: string;
  matchedTerm: string;
  contextSnippet: string;
  updatedAt: number;
}

export interface OutgoingLinkSummary {
  id: string;
  targetNoteId: string | null;
  targetDocId: string | null;
  targetTitle: string;
  targetHeading: string;
  alias: string;
  linkType: NoteLinkType;
  isResolved: boolean;
}

export interface NoteOutlineHeading {
  level: number;
  text: string;
  slug: string;
  line: number;
}

export type VaultGraphNodeType = "note" | "ghost" | "document" | "tag";

export interface VaultGraphNode {
  id: string;
  type: VaultGraphNodeType;
  label: string;
  degree: number;
  folderId?: string | null;
  documentId?: string | null;
  category?: NoteCategory;
  isPinned?: boolean;
  isDaily?: boolean;
}

export interface VaultGraphEdge {
  source: string;
  target: string;
  type: "wikilink" | "embed" | "doc_ref" | "doc_attach" | "tag";
}

export interface VaultGraphData {
  nodes: VaultGraphNode[];
  edges: VaultGraphEdge[];
}

export type QuickAiAction =
  | "explain"
  | "summarize"
  | "translate"
  | "ask"
  | "flashcard";

export type TutorMode =
  | "general"
  | "standard"
  | "socratic"
  | "intuitive"
  | "exam";

export type SummaryFormat =
  | "overview"
  | "study_guide"
  | "glossary"
  | "cheatsheet";

export type BloomLevel = "understand" | "apply" | "case_study" | "adaptive_mix";

export type FlashcardType = "qa" | "cloze" | "image_occlusion";

export type OcclusionHideMode = "hide_all_guess_one" | "hide_one_guess_one";

export interface OcclusionMask {
  id: string;
  /** Normalized coordinates [0..1] relative to the source image */
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
}

export interface ImageOcclusionData {
  version: 1;
  imageAssetUrl: string;
  masks: OcclusionMask[];
  activeMaskId: string;
  hideMode: OcclusionHideMode;
}

export type StudioTab =
  | "chat"
  | "notes"
  | "flashcards"
  | "quiz"
  | "mindmap"
  | "coach";

export type NoteAttachmentKind =
  | "pdf"
  | "docx"
  | "pptx"
  | "spreadsheet"
  | "markdown"
  | "code"
  | "text"
  | "image"
  | "audio"
  | "video"
  | "html"
  | "epub"
  | "file";

export interface NoteAttachmentTablePreview {
  name: string;
  headers: string[];
  rows: string[][];
  totalRows: number;
}

export interface NoteAttachmentSlidePreview {
  index: number;
  title: string;
  body: string;
}

export interface NoteAttachmentMetadata {
  pageCount?: number;
  slideCount?: number;
  sheetNames?: string[];
  wordCount?: number;
  lineCount?: number;
  language?: string;
  previewExcerpt?: string;
  previewText?: string;
  previewTables?: NoteAttachmentTablePreview[];
  previewSlides?: NoteAttachmentSlidePreview[];
}

export interface NoteAttachmentItem {
  id: string;
  noteId: string | null;
  fileName: string;
  storedName: string;
  mimeType: string;
  fileKind: NoteAttachmentKind;
  fileSize: number;
  sha256: string;
  metadata: NoteAttachmentMetadata;
  extractedText?: string;
  linkedDocumentId: string | null;
  url: string;
  markdown: string;
  referencedByNoteCount?: number;
  isOrphan?: boolean;
  deletedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export type VaultTrashItemKind = "note" | "folder" | "canvas" | "attachment";

export interface VaultTrashItem {
  kind: VaultTrashItemKind;
  id: string;
  title: string;
  subtitle: string;
  originalPath: string;
  deletedAt: number;
  deletedBatchId: string | null;
  daysRemaining: number | null;
  sizeBytes?: number;
  fileKind?: NoteAttachmentKind;
  previewText?: string;
  itemCount?: number;
}

export interface FolderDeleteImpact {
  folderId: string;
  folderName: string;
  subfolderCount: number;
  noteCount: number;
  canvasCount: number;
  totalItems: number;
}

export interface CustomNoteTemplateItem {
  id: string;
  name: string;
  description: string;
  category: NoteCategory;
  content: string;
  tags: string[];
  createdAt: number;
  updatedAt: number;
}
