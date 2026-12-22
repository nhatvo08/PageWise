import type { ShapeAnchor, ShapePrimitive, ShapeTextBox } from "@/core/shapes";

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

export type BuiltinCanvasShapeType =
  // Basic / General
  | "rect"
  | "rounded"
  | "ellipse"
  | "triangle"
  | "hexagon"
  | "pentagon"
  | "octagon"
  | "star"
  | "trapezoid"
  | "cube"
  | "plain_text"
  | "note_doc"
  // Flowchart
  | "diamond"
  | "parallelogram"
  | "cylinder"
  | "terminator"
  | "document"
  | "multi_document"
  | "predefined_process"
  | "manual_input"
  | "delay"
  | "internal_storage"
  | "merge"
  | "off_page"
  // UML
  | "uml_class"
  | "uml_interface"
  | "uml_actor"
  | "uml_usecase"
  | "uml_component"
  | "uml_package"
  | "uml_lifeline"
  // ERD / Database
  | "erd_entity"
  | "erd_table"
  | "erd_attribute"
  | "erd_relationship"
  // Swimlanes & Containers
  | "swimlane_h"
  | "swimlane_v"
  | "container"
  // Network / Cloud / Architecture
  | "cloud"
  | "server"
  | "client"
  | "mobile"
  | "browser"
  | "api_gateway"
  | "queue"
  | "cache"
  | "firewall"
  | "microservice"
  | "load_balancer"
  // Arrows & Callouts / Notes
  | "arrow_right"
  | "arrow_left"
  | "arrow_up"
  | "arrow_down"
  | "arrow_double"
  | "chevron"
  | "sticky"
  | "callout"
  // BPMN 2.0
  | "bpmn_task"
  | "bpmn_subprocess"
  | "bpmn_event_start"
  | "bpmn_event_intermediate"
  | "bpmn_event_end"
  | "bpmn_gateway_xor"
  | "bpmn_gateway_and"
  | "bpmn_gateway_or"
  | "bpmn_data_object"
  // Cloud / DevOps / K8s
  | "docker"
  | "k8s_pod"
  | "k8s_node"
  | "k8s_cluster"
  | "cdn"
  | "object_storage"
  | "iam_auth"
  | "monitoring"
  | "message_bus"
  | "webhook"
  | "worker"
  | "db_replica"
  // UI / Wireframe & Study
  | "ui_button"
  | "ui_input"
  | "ui_card"
  | "ui_navbar"
  | "ui_tabs"
  | "ui_sidebar"
  | "ui_frame_phone"
  | "ui_frame_desktop"
  | "study_checklist"
  | "study_comparison"
  | "study_timeline"
  | "venn_circle"
  | "bracket_left"
  // Logic / Electrical
  | "logic_and"
  | "logic_or"
  | "logic_not"
  | "logic_xor"
  | "logic_nand"
  | "logic_nor"
  | "elec_switch"
  | "elec_resistor"
  | "elec_capacitor"
  | "elec_amp"
  // Badges / Icons / Callouts
  | "speech_bubble"
  | "banner"
  | "shield"
  | "lock"
  | "key_shape"
  | "user_group"
  | "gear"
  | "lightning"
  | "folder_shape"
  | "globe"
  | "trophy"
  | "target";

export type CanvasShapeType = BuiltinCanvasShapeType | (string & {});

export interface CanvasShapeParams {
  cornerRadius?: number;
  skew?: number; // [0..0.45] parallelogram skew ratio
  inset?: number; // [0..0.45] trapezoid / hexagon inset ratio
  cut?: number; // [0..0.45] octagon corner cut ratio
  headLength?: number; // [0.15..0.75] arrow head length ratio
  shaftWidth?: number; // [0.2..0.85] arrow shaft thickness ratio
  tailX?: number; // [0.1..0.9] callout/speech tail tip X ratio
  tailY?: number; // [0.65..1.0] callout/speech body bottom ratio
  tailWidth?: number; // [0.06..0.35] callout tail base width ratio
  capDepth?: number; // [0.06..0.35] cylinder/cache cap ellipse ratio
  innerRadius?: number; // [0.15..0.85] star inner radius ratio
  points?: number; // [3..12] star point count
  depth3d?: number; // [0.06..0.38] cube 3D bevel depth ratio
  foldSize?: number; // [0.06..0.38] note_doc/sticky fold ratio
  waveHeight?: number; // [0.04..0.28] document wave ratio
  headerSize?: number; // [18..120] swimlane/container/browser header px
}

export type CanvasArrowHead =
  | "none"
  | "arrow"
  | "open"
  | "diamond"
  | "diamond_open"
  | "circle"
  | "circle_open"
  | "uml_inheritance"
  | "uml_composition"
  | "uml_aggregation"
  | "erd_one"
  | "erd_only_one"
  | "erd_zero_one"
  | "erd_many"
  | "erd_one_many"
  | "erd_zero_many";

export interface CanvasNodeStyle {
  fill?: string;
  fillGradient?: string;
  gradientDir?: "vertical" | "horizontal" | "diagonal";
  stroke?: string;
  strokeWidth?: number;
  strokeDash?: CanvasEdgeLineStyle;
  borderRadius?: number;
  opacity?: number;
  textColor?: string;
  textBg?: string;
  fontSize?: number;
  fontFamily?: "sans" | "serif" | "mono" | "hand";
  fontWeight?: "normal" | "bold";
  fontStyle?: "normal" | "italic";
  textDecoration?: "none" | "underline" | "line-through";
  lineHeight?: number;
  textAlign?: "left" | "center" | "right";
  verticalAlign?: "top" | "middle" | "bottom";
  labelPosition?: "inside" | "bottom" | "top" | "left" | "right";
  shadow?: boolean;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  doubleBorder?: boolean;
  iconBadge?: string;
  iconPosition?: "top-left" | "top-right" | "inline" | "above";
  sketch?: boolean;
  glass?: boolean;
}

export interface CanvasManualGuide {
  id: string;
  axis: "x" | "y";
  pos: number;
}

export interface CanvasTableData {
  rows: string[][];
  colWidths?: number[];
  headerRow?: boolean;
}

export interface CanvasCustomStencil {
  svgPath?: string;
  svgBody?: string;
  colorMode?: "preserve" | "tintable";
  viewBox: string;
  name?: string;
  packId?: string;
  shapeId?: string;
  primitives?: ShapePrimitive[];
  anchors?: ShapeAnchor[];
  textBox?: ShapeTextBox;
  keepAspect?: boolean;
}

export interface CanvasDiagramSettings {
  gridEnabled?: boolean;
  gridSize?: number;
  gridStyle?: "dot" | "line" | "none";
  gridColor?: string;
  backgroundColor?: string;
  pageView?: boolean;
  pageFormat?: "a4" | "letter" | "16_9" | "a3";
  pageOrientation?: "portrait" | "landscape";
  showRulers?: boolean;
  showConnectionArrows?: boolean;
  showConnectionPoints?: boolean;
  themePreset?: string;
  adaptiveColors?: boolean;
  lineJumps?: "none" | "arc" | "gap";
  defaultEdgeStyle?: CanvasEdgePathStyle;
}

export interface CanvasLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity?: number;
  order: number;
}

export interface CanvasWaypoint {
  x: number;
  y: number;
}

export interface CanvasPathPoint {
  x: number;
  y: number;
}

export interface CanvasPort {
  side: JsonCanvasSide;
  offset?: number; // normalized [0..1] along the side, default 0.5
  rowIndex?: number; // optional row index for structured UML/ERD table shapes
}

export interface CanvasPageMeta {
  id: string;
  title: string;
}

export interface CanvasPage {
  id: string;
  title: string;
  nodes: JsonCanvasNode[];
  edges: JsonCanvasEdge[];
  layers?: CanvasLayer[];
  camera?: { x: number; y: number; zoom: number };
  diagram?: CanvasDiagramSettings;
  guides?: CanvasManualGuide[];
}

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
  // Draw.io / Diagram Studio extensions
  pwShape?: CanvasShapeType;
  pwShapeParams?: CanvasShapeParams;
  pwStyle?: CanvasNodeStyle;
  pwLayerId?: string;
  pwHidden?: boolean;
  pwKind?: "shape" | "freehand" | "line";
  pwPathPoints?: CanvasPathPoint[];
  pwStartArrow?: CanvasArrowHead;
  pwEndArrow?: CanvasArrowHead;
  pwRotation?: number;
  pwFlipX?: boolean;
  pwFlipY?: boolean;
  pwGroupId?: string;
  pwParentId?: string;
  pwTableRows?: string[];
  pwFrameOrder?: number;
  pwFrameTitle?: string;
  // Canvas v2 semantic draw.io extensions
  pwTags?: string[];
  pwData?: Record<string, string>;
  pwLinkPageId?: string;
  pwLinkNoteId?: string;
  pwTableData?: CanvasTableData;
  pwCustomStencil?: CanvasCustomStencil;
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
  // Draw.io / Diagram Studio extensions
  pwFromPort?: CanvasPort;
  pwToPort?: CanvasPort;
  pwFromArrow?: CanvasArrowHead;
  pwToArrow?: CanvasArrowHead;
  pwStrokeWidth?: number;
  pwWaypoints?: CanvasWaypoint[];
  pwAutoRoute?: boolean;
  pwLayerId?: string;
  pwRounded?: boolean;
  pwAnimated?: boolean;
  pwJumpStyle?: "none" | "arc" | "gap";
  pwLabelOffset?: number;
  pwLabelBg?: string;
  pwFontSize?: number;
  // Canvas v2 connector extensions
  pwFloatingFrom?: boolean;
  pwFloatingTo?: boolean;
  pwTags?: string[];
  pwData?: Record<string, string>;
}

export interface JsonCanvasData {
  nodes: JsonCanvasNode[];
  edges: JsonCanvasEdge[];
  // Multi-layer, multi-page & diagram settings (page 1 stays at root for JSON Canvas 1.0 compat)
  pwLayers?: CanvasLayer[];
  pwPages?: CanvasPage[];
  pwActivePageId?: string;
  pwPageMeta?: CanvasPageMeta;
  pwDiagram?: CanvasDiagramSettings;
  pwGuides?: CanvasManualGuide[];
  pwHiddenTags?: string[];
  pwAdaptiveColors?: boolean;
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
