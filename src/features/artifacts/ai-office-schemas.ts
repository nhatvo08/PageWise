import { z } from "zod";
import { openAiSafeRecord } from "@/lib/ai/json-schema-compat";
import { boxSchema } from "./office-graphic";
import { layerSchema } from "./scene";
import { styleSchema } from "./sheet-tools";

const cellValueSchema = z.union([z.string(), z.number(), z.boolean(), z.null()]);
const sheetRefSchema = z.union([z.string().min(1).max(31), z.number().int().min(0)]).optional();

export const sheetOpSchema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("set_cells"),
    sheet: sheetRefSchema,
    cells: openAiSafeRecord(
      cellValueSchema,
      /^[A-Za-z]{1,3}[1-9]\d{0,4}$/,
      "Invalid cell reference (expected A1 notation, e.g. A1, B12)"
    ),
  }),
  z.object({
    op: z.literal("set_range"),
    sheet: sheetRefSchema,
    start: z.string().regex(/^[A-Za-z]{1,3}[1-9]\d{0,4}$/),
    rows: z.array(z.array(cellValueSchema).max(100)).min(1).max(500),
  }),
  z.object({
    op: z.literal("format_range"),
    sheet: sheetRefSchema,
    range: z.string().regex(/^[A-Za-z]{1,3}[1-9]\d{0,4}(?::[A-Za-z]{1,3}[1-9]\d{0,4})?$/),
    style: styleSchema,
  }),
  z.object({
    op: z.literal("set_col_width"),
    sheet: sheetRefSchema,
    col: z.union([z.string().regex(/^[A-Za-z]{1,3}$/), z.number().int().min(0).max(99)]),
    width: z.number().min(48).max(600),
  }),
  z.object({
    op: z.literal("set_freeze"),
    sheet: sheetRefSchema,
    freeze: z.boolean(),
  }),
  z.object({
    op: z.literal("insert_rows"),
    sheet: sheetRefSchema,
    at: z.number().int().min(0).max(9999),
    count: z.number().int().min(1).max(100).default(1),
  }),
  z.object({
    op: z.literal("delete_rows"),
    sheet: sheetRefSchema,
    at: z.number().int().min(0).max(9999),
    count: z.number().int().min(1).max(100).default(1),
  }),
  z.object({
    op: z.literal("insert_cols"),
    sheet: sheetRefSchema,
    at: z.number().int().min(0).max(99),
    count: z.number().int().min(1).max(20).default(1),
  }),
  z.object({
    op: z.literal("delete_cols"),
    sheet: sheetRefSchema,
    at: z.number().int().min(0).max(99),
    count: z.number().int().min(1).max(20).default(1),
  }),
  z.object({
    op: z.literal("add_sheet"),
    name: z.string().trim().min(1).max(31),
    rows: z.array(z.array(cellValueSchema).max(100)).max(500).optional(),
  }),
  z.object({
    op: z.literal("rename_sheet"),
    sheet: sheetRefSchema,
    name: z.string().trim().min(1).max(31),
  }),
  z.object({
    op: z.literal("delete_sheet"),
    sheet: sheetRefSchema,
  }),
  z.object({
    op: z.literal("upsert_chart"),
    sheet: sheetRefSchema,
    index: z.number().int().min(0).optional(),
    box: boxSchema,
  }),
]);

const slideInputSchema = z.object({
  title: z.string().min(1),
  subtitle: z.string().optional(),
  bullets: z.array(z.string()).optional(),
  body: z.string().optional(),
  notes: z.string().optional(),
  layout: z.enum(["title", "section_header", "content", "two_column", "comparison", "big_stat", "picture_caption", "blank"]).optional(),
  transition: z.enum(["fade", "push", "wipe", "zoom"]).optional(),
  hidden: z.boolean().optional(),
});

export const slideOpSchema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("set_theme"),
    theme: z.enum(["corporate", "academic", "light", "dark", "modern_teal", "executive_gold"]),
  }),
  z.object({
    op: z.literal("add_slide"),
    index: z.number().int().min(0).optional(),
    slide: slideInputSchema,
  }),
  z.object({
    op: z.literal("update_slide"),
    index: z.number().int().min(0),
    patch: slideInputSchema.partial(),
  }),
  z.object({
    op: z.literal("delete_slide"),
    index: z.number().int().min(0),
  }),
  z.object({
    op: z.literal("reorder_slides"),
    from: z.number().int().min(0),
    to: z.number().int().min(0),
  }),
  z.object({
    op: z.literal("upsert_layer"),
    slideIndex: z.number().int().min(0),
    layerIndex: z.number().int().min(0).optional(),
    layer: layerSchema.partial(),
  }),
  z.object({
    op: z.literal("delete_layer"),
    slideIndex: z.number().int().min(0),
    layerIndex: z.number().int().min(0),
  }),
  z.object({
    op: z.literal("set_notes"),
    slideIndex: z.number().int().min(0),
    notes: z.string(),
  }),
  z.object({
    op: z.literal("set_transition"),
    slideIndex: z.number().int().min(0),
    transition: z.enum(["fade", "push", "wipe", "zoom"]).nullable(),
  }),
]);

export const wordOpSchema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("append_blocks"),
    markdown: z.string().optional(),
    html: z.string().optional(),
  }),
  z.object({
    op: z.literal("replace_section"),
    heading: z.string().min(1),
    markdown: z.string().optional(),
    html: z.string().optional(),
    keepHeading: z.boolean().default(true),
  }),
  z.object({
    op: z.literal("insert_after_heading"),
    heading: z.string().min(1),
    markdown: z.string().optional(),
    html: z.string().optional(),
  }),
  z.object({
    op: z.literal("insert_table"),
    afterHeading: z.string().optional(),
    headers: z.array(z.string()).min(1).max(20),
    rows: z.array(z.array(z.string()).max(20)).max(200),
  }),
  z.object({
    op: z.literal("update_page_setup"),
    paper: z.enum(["A4", "Letter", "A5", "Legal"]).optional(),
    landscape: z.boolean().optional(),
    margin: z.number().min(8).max(60).optional(),
    header: z.string().max(160).optional(),
    footer: z.string().max(160).optional(),
    numbered: z.boolean().optional(),
    columns: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
    watermark: z.string().max(80).optional(),
  }),
]);

export const officeOpSchema = z.union([sheetOpSchema, slideOpSchema, wordOpSchema]);
export type OfficeOp = z.infer<typeof officeOpSchema>;
