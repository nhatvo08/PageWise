import { z } from "zod";
import {
  FORBIDDEN_NOTE_PROPERTY_KEYS,
  SAFE_NOTE_PROPERTY_KEY_RE,
} from "./note-properties";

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

export const createNoteSchema = z.object({
  documentId: z.string().min(1).nullable().optional().default(null),
  folderId: z.string().min(1).nullable().optional().default(null),
  title: z.string().max(300).optional().default(""),
  content: z.string().max(200000).optional().default(""),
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
  content: z.string().max(200000).optional(),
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

export const jsonCanvasNodeSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["text", "file", "link", "group"]),
  x: z.number(),
  y: z.number(),
  width: z.number().min(20),
  height: z.number().min(20),
  color: z.string().max(40).optional(),
  text: z.string().max(50000).optional(),
  file: z.string().max(500).optional(),
  subpath: z.string().max(200).optional(),
  url: z.string().max(1000).optional(),
  label: z.string().max(300).optional(),
  pwNoteId: z.string().optional(),
  pwDocId: z.string().optional(),
  pwUnitIndex: z.number().int().min(1).optional(),
  pwLocked: z.boolean().optional(),
  pwCollapsed: z.boolean().optional(),
  pwAssetUrl: z.string().max(1000).optional(),
  pwHighlightId: z.string().max(120).optional(),
  pwHighlightColor: z
    .enum(["yellow", "green", "blue", "pink", "purple"])
    .optional(),
  pwZIndex: z.number().int().optional(),
});

export const jsonCanvasEdgeSchema = z.object({
  id: z.string().min(1),
  fromNode: z.string().min(1),
  fromSide: z.enum(["top", "right", "bottom", "left"]).optional(),
  fromEnd: z.enum(["none", "arrow"]).optional(),
  toNode: z.string().min(1),
  toSide: z.enum(["top", "right", "bottom", "left"]).optional(),
  toEnd: z.enum(["none", "arrow"]).optional(),
  color: z.string().max(40).optional(),
  label: z.string().max(200).optional(),
  pwPathStyle: z.enum(["bezier", "straight", "orthogonal"]).optional(),
  pwLineStyle: z.enum(["solid", "dashed", "dotted"]).optional(),
});

export const jsonCanvasDataSchema = z.object({
  nodes: z.array(jsonCanvasNodeSchema).max(500).default([]),
  edges: z.array(jsonCanvasEdgeSchema).max(1500).default([]),
});

export const createCanvasSchema = z.object({
  title: z.string().trim().min(1).max(200),
  folderId: z.string().min(1).nullable().optional().default(null),
  data: jsonCanvasDataSchema.optional().default({ nodes: [], edges: [] }),
});

export const updateCanvasSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  folderId: z.string().min(1).nullable().optional(),
  data: jsonCanvasDataSchema.optional(),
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
  content: z.string().max(200000).optional().default(""),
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

export const canvasAiSchema = z.object({
  action: z.enum(["synthesize", "expand", "generate_flashcards"]),
  canvasTitle: z.string().max(200).optional().default("Canvas"),
  cards: z.array(canvasAiCardInputSchema).min(1).max(20),
  focusPrompt: z.string().max(400).optional().default(""),
  targetDocumentId: z.string().min(1).nullable().optional().default(null),
  count: z.number().int().min(2).max(12).optional().default(4),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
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
  score?: number | null;
  verdict?: string;
}
