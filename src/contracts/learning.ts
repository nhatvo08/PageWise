export type HighlightColor = "yellow" | "green" | "blue" | "pink" | "purple";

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

export type JsonCanvasColor = "1" | "2" | "3" | "4" | "5" | "6" | string;
export type JsonCanvasSide = "top" | "right" | "bottom" | "left";
export type CanvasEdgePathStyle = "bezier" | "straight" | "orthogonal";
export type CanvasEdgeLineStyle = "solid" | "dashed" | "dotted";

export interface JsonCanvasNode {
  id: string;
  type: "text" | "file" | "link" | "group";
  x: number;
  y: number;
  width: number;
  height: number;
  color?: JsonCanvasColor;
  text?: string;
  file?: string;
  subpath?: string;
  url?: string;
  label?: string;
  // PageWise extensions preserved alongside JSON Canvas 1.0 fields
  pwNoteId?: string;
  pwDocId?: string;
  pwUnitIndex?: number;
  pwLocked?: boolean;
  pwCollapsed?: boolean;
  pwAssetUrl?: string;
  pwHighlightId?: string;
  pwHighlightColor?: HighlightColor;
  pwZIndex?: number;
}

export interface JsonCanvasEdge {
  id: string;
  fromNode: string;
  fromSide?: JsonCanvasSide;
  fromEnd?: "none" | "arrow";
  toNode: string;
  toSide?: JsonCanvasSide;
  toEnd?: "none" | "arrow";
  color?: JsonCanvasColor;
  label?: string;
  // PageWise extensions preserved alongside JSON Canvas 1.0 fields
  pwPathStyle?: CanvasEdgePathStyle;
  pwLineStyle?: CanvasEdgeLineStyle;
}

export interface JsonCanvasData {
  nodes: JsonCanvasNode[];
  edges: JsonCanvasEdge[];
}

export interface NoteCanvasItem {
  id: string;
  title: string;
  folderId: string | null;
  data: JsonCanvasData;
  createdAt: number;
  updatedAt: number;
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
