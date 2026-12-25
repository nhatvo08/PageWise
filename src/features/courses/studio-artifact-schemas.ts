import { z } from "zod";

export const slideSchema = z.object({
  title: z.string().min(2).max(160),
  summary: z.string().max(1200).default(""),
  slides: z
    .array(
      z.object({
        title: z.string().min(2).max(160),
        subtitle: z.string().max(160).optional().default(""),
        layout: z.enum(["title", "content", "two_column"]).optional().default("content"),
        bullets: z.array(z.string().max(380)).min(1).max(6),
        narration: z.string().max(2200).optional().default(""),
        cite: z.number().int().optional().default(1),
      })
    )
    .min(1)
    .max(30),
});

export const dataTableSchema = z.object({
  title: z.string().min(2).max(160),
  summary: z.string().max(1400).default(""),
  columns: z.array(z.string().min(1).max(80)).min(2).max(10),
  rows: z
    .array(
      z.object({
        topic: z.string().min(1).max(140),
        cells: z.array(z.union([z.number(), z.string()])).min(1).max(10),
        cite: z.number().int().optional().default(1),
      })
    )
    .min(1)
    .max(30),
});

export const infographicSchema = z.object({
  title: z.string().min(2).max(140),
  subtitle: z.string().max(240).optional().default(""),
  summary: z.string().max(1200).default(""),
  sections: z
    .array(
      z.object({
        heading: z.string().min(2).max(120),
        metric: z.string().max(48).optional().default(""),
        badge: z.string().max(60).optional().default(""),
        points: z.array(z.string().max(260)).min(1).max(4),
        cite: z.number().int().optional().default(1),
      })
    )
    .min(2)
    .max(12),
});

export const interactiveReportSchema = z.object({
  title: z.string().min(2).max(160),
  summary: z.string().max(1600).default(""),
  highlights: z
    .array(z.object({ label: z.string().max(80), value: z.string().max(120) }))
    .max(6)
    .optional()
    .default([]),
  sections: z
    .array(
      z.object({
        title: z.string().min(2).max(160),
        tag: z.string().max(80).optional().default(""),
        summary: z.string().max(500).optional().default(""),
        points: z.array(z.string().max(450)).min(1).max(6),
        checkQuestion: z.string().max(260).optional().default(""),
        checkAnswer: z.string().max(400).optional().default(""),
        cite: z.number().int().optional().default(1),
      })
    )
    .min(1)
    .max(16),
});

export const timelineSchema = z.object({
  title: z.string().min(2).max(160),
  summary: z.string().max(1200).default(""),
  events: z
    .array(
      z.object({
        title: z.string().min(2).max(160),
        label: z.string().max(100),
        points: z.array(z.string().max(360)).min(1).max(5),
        significance: z.string().max(320).optional().default(""),
        cite: z.number().int().optional().default(1),
      })
    )
    .min(1)
    .max(30),
});

type LegacyItem = {
  title?: string;
  label?: string;
  points?: string[];
  narration?: string;
  cells?: Array<string | number>;
  cite?: number;
};

function extractLegacyItems(data: unknown): LegacyItem[] {
  if (
    data &&
    typeof data === "object" &&
    "items" in data &&
    Array.isArray((data as { items: unknown }).items)
  ) {
    return (data as { items: LegacyItem[] }).items;
  }
  return [];
}

export function legacyItemsToSlides(data: unknown) {
  return extractLegacyItems(data).map((x) => ({
    title: x.title || "Slide",
    subtitle: x.label || "",
    layout: "content" as const,
    bullets: x.points?.length ? x.points : [""],
    narration: x.narration || "",
    cite: x.cite ?? 1,
  }));
}

export function legacyItemsToRows(data: unknown) {
  return extractLegacyItems(data).map((x) => ({
    topic: x.title || "Item",
    cells: x.cells?.length ? x.cells : x.points ?? [],
    cite: x.cite ?? 1,
  }));
}

export function legacyItemsToInfographicSections(data: unknown) {
  return extractLegacyItems(data).map((x) => ({
    heading: x.title || "Section",
    metric: "",
    badge: x.label || "",
    points: x.points?.length ? x.points : [""],
    cite: x.cite ?? 1,
  }));
}

export function legacyItemsToReportSections(data: unknown) {
  return extractLegacyItems(data).map((x) => ({
    title: x.title || "Section",
    tag: x.label || "",
    summary: "",
    points: x.points?.length ? x.points : [""],
    checkQuestion: "",
    checkAnswer: "",
    cite: x.cite ?? 1,
  }));
}

export function legacyItemsToEvents(data: unknown) {
  return extractLegacyItems(data).map((x) => ({
    title: x.title || "Milestone",
    label: x.label || "",
    points: x.points?.length ? x.points : [""],
    significance: "",
    cite: x.cite ?? 1,
  }));
}
