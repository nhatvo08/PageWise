import { z } from "zod";
import { FORBIDDEN_NOTE_PROPERTY_KEYS, SAFE_NOTE_PROPERTY_KEY_RE } from "./note-properties";
import { NOTE_MAX_CONTENT_BYTES, utf8ByteLength } from "./content-limits";
import { canvasShapeTypeSchema, canvasArrowHeadSchema } from "./canvas-styles";
import { createCanvasSchema, updateCanvasSchema } from "./canvas-schemas";
export {
  NOTE_MAX_CONTENT_BYTES, NOTE_LARGE_EDITOR_BYTES, NOTE_LARGE_AUTOSAVE_BYTES,
  CANVAS_MAX_JSON_BYTES, CANVAS_MAX_NODE_TEXT_BYTES, CANVAS_MAX_NODES, CANVAS_MAX_EDGES,
  CANVAS_CARD_PREVIEW_MAX_CHARS, CANVAS_SEARCH_NOTE_SNIPPET_CHARS, utf8ByteLength,
  truncateUtf8Bytes,
} from "./content-limits";
export {
  builtinCanvasShapeTypeSchema, canvasShapeTypeSchema, canvasShapeParamsSchema,
  canvasArrowHeadSchema, canvasNodeStyleSchema, canvasManualGuideSchema,
  canvasTableDataSchema, canvasCustomStencilSchema, canvasDiagramSettingsSchema,
  canvasLayerSchema, canvasPointSchema, canvasPortSchema,
} from "./canvas-styles";
export {
  jsonCanvasNodeSchema, jsonCanvasEdgeSchema, canvasPageSchema, jsonCanvasDataSchema,
  createCanvasSchema, updateCanvasSchema,
} from "./canvas-schemas";

const propertyKeySchema = z
  .string()
  .regex(SAFE_NOTE_PROPERTY_KEY_RE)
  .refine((k) => !FORBIDDEN_NOTE_PROPERTY_KEYS.has(k), {
    message: "Invalid property key",
  });

function isValidCalendarDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

const calendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isValidCalendarDate, { message: "Invalid calendar date" });

const noteContentSchema = z
  .string()
  .refine(
    (v) => v.length <= NOTE_MAX_CONTENT_BYTES && utf8ByteLength(v) <= NOTE_MAX_CONTENT_BYTES,
    {
      message: "Note content exceeds 5 MB (UTF-8) limit",
    }
  );

export const createNoteSchema = z.object({
  documentId: z.string().min(1).nullable().optional().default(null),
  folderId: z.string().min(1).nullable().optional().default(null),
  title: z.string().max(300).optional().default(""),
  content: noteContentSchema.optional().default(""),
  category: z
    .enum(["general", "key_idea", "question", "review"])
    .optional()
    .default("general"),
  tags: z
    .array(z.string().trim().min(1).max(60))
    .max(50)
    .optional()
    .default([]),
  aliases: z
    .array(z.string().trim().min(1).max(120))
    .max(30)
    .optional()
    .default([]),
  properties: z
    .record(propertyKeySchema, z.string().max(500))
    .optional()
    .default({}),
  dailyDate: calendarDateSchema.nullable().optional().default(null),
  unitIndex: z.number().int().min(1).nullable().optional().default(null),
  unitLabel: z.string().max(120).optional().default(""),
  isPinned: z.boolean().optional().default(false),
  sourceType: z
    .enum(["manual", "ai_chat", "summary", "merged_highlights", "daily", "import"])
    .optional()
    .default("manual"),
});

export const updateNoteSchema = z.object({
  documentId: z.string().min(1).nullable().optional(),
  folderId: z.string().min(1).nullable().optional(),
  title: z.string().max(300).optional(),
  content: noteContentSchema.optional(),
  category: z.enum(["general", "key_idea", "question", "review"]).optional(),
  tags: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
  aliases: z.array(z.string().trim().min(1).max(120)).max(30).optional(),
  properties: z
    .record(propertyKeySchema, z.string().max(500))
    .optional(),
  dailyDate: calendarDateSchema.nullable().optional(),
  unitIndex: z.number().int().min(1).nullable().optional(),
  unitLabel: z.string().max(120).optional(),
  isPinned: z.boolean().optional(),
  updateIncomingLinks: z.boolean().optional(),
});

export const createFolderSchema = z.object({
  name: z.string().trim().min(1).max(120),
  parentId: z.string().min(1).nullable().optional().default(null),
  icon: z.string().max(24).optional().default(""),
  sortOrder: z.number().int().optional().default(0),
});

export const updateFolderSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  parentId: z.string().min(1).nullable().optional(),
  icon: z.string().max(24).optional(),
  sortOrder: z.number().int().optional(),
});

export const dailyNoteSchema = z.object({
  date: calendarDateSchema.optional(),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const noteAiSchema = z.object({
  action: z.enum([
    "refine",
    "summarize",
    "feynman_check",
    "generate_flashcards",
    "draft_from_unit",
    "synthesize_highlights",
    "rewrite_selection",
    "explain_selection",
    "summarize_selection",
    "expand_mermaid_node",
    "simplify_mermaid",
    "repair_mermaid",
  ]),
  documentId: z.string().min(1).nullable().optional().default(null),
  targetDocumentId: z.string().min(1).nullable().optional().default(null),
  noteId: z.string().nullable().optional().default(null),
  title: z.string().max(300).optional().default(""),
  content: noteContentSchema.optional().default(""),
  selectedText: z.string().max(40000).optional().default(""),
  mermaidCode: z.string().max(50000).optional().default(""),
  nodeLabel: z.string().max(300).optional().default(""),
  errorMessage: z.string().max(1000).optional().default(""),
  unitIndex: z.number().int().min(1).nullable().optional().default(null),
  unitLabel: z.string().max(120).optional().default(""),
  highlightColor: z
    .enum(["all", "yellow", "green", "blue", "pink", "purple"])
    .optional()
    .default("all"),
  highlightIds: z.array(z.string().min(1)).max(80).optional(),
  count: z.number().int().min(1).max(10).optional().default(4),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
});

export const crossDocAiSchema = z
  .object({
    action: z.enum(["compare_synthesize", "interleaved_flashcards"]),
    noteIds: z.array(z.string().min(1)).max(20).optional().default([]),
    documentIds: z.array(z.string().min(1)).max(8).optional().default([]),
    focusTopic: z.string().max(400).optional().default(""),
    count: z.number().int().min(2).max(16).optional().default(8),
    locale: z.enum(["vi", "en"]).optional().default("vi"),
  })
  .refine(
    (data) => data.noteIds.length + data.documentIds.length >= 2,
    {
      message: "Select at least 2 notes or documents for cross-document AI.",
    }
  );

export const feynmanSchema = z.object({
  score: z.number().min(0).max(100).optional().default(75),
  verdict: z.string().optional().default(""),
  feedbackMarkdown: z.string().min(10),
});

export const noteCardsSchema = z.array(
  z.object({
    front: z.string().trim().min(3),
    back: z.string().trim().min(1),
    cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
  })
);

export const crossDocCardsSchema = z.array(
  z.object({
    front: z.string().trim().min(4),
    back: z.string().trim().min(1),
    cardType: z.enum(["qa", "cloze"]).optional().default("qa"),
    documentId: z.string().min(1).optional(),
    unitIndex: z.number().int().min(1).optional().default(1),
    unitLabel: z.string().max(120).optional().default(""),
  })
);

export const canvasAiCardInputSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["text", "file", "link", "group"]),
  title: z.string().max(300).optional().default(""),
  content: z.string().max(20000).optional().default(""),
  noteId: z.string().min(1).nullable().optional(),
  documentId: z.string().min(1).nullable().optional(),
});

export const canvasAiDiagramTypeSchema = z.enum([
  "flowchart",
  "architecture",
  "uml",
  "erd",
  "mindmap",
  "swimlane",
]);

export const canvasAiSchema = z
  .object({
    action: z.enum([
      "synthesize",
      "expand",
      "generate_flashcards",
      "generate_diagram",
    ]),
    canvasTitle: z.string().max(200).optional().default("Canvas"),
    cards: z.array(canvasAiCardInputSchema).max(20).optional().default([]),
    focusPrompt: z.string().max(1000).optional().default(""),
    diagramType: canvasAiDiagramTypeSchema.optional().default("flowchart"),
    targetDocumentId: z.string().min(1).nullable().optional().default(null),
    count: z.number().int().min(2).max(12).optional().default(4),
    locale: z.enum(["vi", "en"]).optional().default("vi"),
  })
  .refine(
    (d) =>
      d.action === "generate_diagram"
        ? d.cards.length > 0 || d.focusPrompt.trim().length > 0
        : d.cards.length >= 1,
    { message: "Select at least one card or provide a diagram prompt." }
  );

export const canvasDiagramOutputSchema = z.object({
  direction: z.enum(["TB", "LR"]).optional().default("TB"),
  nodes: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(60),
        label: z.string().trim().min(1).max(300),
        shape: canvasShapeTypeSchema.optional().default("rounded"),
        fill: z.string().max(40).optional(),
        stroke: z.string().max(40).optional(),
        tableRows: z.array(z.string().max(200)).max(15).optional(),
      })
    )
    .min(2)
    .max(20),
  edges: z
    .array(
      z.object({
        from: z.string().trim().min(1).max(60),
        to: z.string().trim().min(1).max(60),
        label: z.string().trim().max(100).optional().default(""),
        dashed: z.boolean().optional().default(false),
        fromArrow: canvasArrowHeadSchema.optional(),
        toArrow: canvasArrowHeadSchema.optional(),
      })
    )
    .max(40)
    .default([]),
});

export const canvasExpandOutputSchema = z.object({
  branches: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(160),
        markdown: z.string().trim().min(4).max(4000),
        edgeLabel: z.string().trim().max(80).optional().default(""),
        color: z.enum(["1", "2", "3", "4", "5", "6"]).optional(),
      })
    )
    .min(1)
    .max(6),
});

export const canvasSynthesizeOutputSchema = z.object({
  title: z.string().trim().min(1).max(160),
  markdown: z.string().trim().min(10).max(12000),
  edgeLabel: z.string().trim().max(80).optional().default(""),
});

export type CreateNoteInput = z.infer<typeof createNoteSchema>;
export type UpdateNoteInput = z.infer<typeof updateNoteSchema>;
export type CreateFolderInput = z.infer<typeof createFolderSchema>;
export type UpdateFolderInput = z.infer<typeof updateFolderSchema>;
export type DailyNoteInput = z.infer<typeof dailyNoteSchema>;
export type CreateCanvasInput = z.infer<typeof createCanvasSchema>;
export type UpdateCanvasInput = z.infer<typeof updateCanvasSchema>;
export type CanvasAiInput = z.infer<typeof canvasAiSchema>;
export type CanvasAiAction = CanvasAiInput["action"];
export type NoteAiInput = z.infer<typeof noteAiSchema>;
export type NoteAiAction =
  | "refine"
  | "summarize"
  | "feynman_check"
  | "generate_flashcards"
  | "draft_from_unit"
  | "synthesize_highlights";
export type SelectionNoteAiAction =
  | "rewrite_selection"
  | "explain_selection"
  | "summarize_selection";
export type MermaidNoteAiAction =
  | "expand_mermaid_node"
  | "simplify_mermaid"
  | "repair_mermaid";
export type CrossDocAiInput = z.infer<typeof crossDocAiSchema>;

export interface NoteAiResultState {
  action:
    | "refine"
    | "summarize"
    | "feynman_check"
    | "draft_from_unit"
    | "synthesize_highlights"
    | "rewrite_selection"
    | "explain_selection"
    | "summarize_selection";
  markdown: string;
  selectedText?: string;
  selectionStart?: number;
  sourceContent?: string;
  score?: number | null;
  verdict?: string;
}
