import { layerSchema } from "./scene";
import { z } from "zod";
import type { ArtifactKind } from "./schemas";

export const chartSchema = z.object({
  type: z.enum(["bar", "line", "area"]).default("bar"),
  color: z.string().regex(/^#[\da-f]{6}$/i).optional(),
  labels: z.array(z.string()).min(1).max(100),
  values: z.array(z.number().min(-1e15).max(1e15)).min(1).max(100),
}).refine((chart) => chart.values.length === chart.labels.length);

export const boardSchema = z.object({
  layers: z.array(layerSchema).max(250).optional(),
  cards: z.array(z.object({
    text: z.string(),
    x: z.number().min(0).max(2000),
    y: z.number().min(0).max(2000),
    color: z.enum(["yellow", "pink", "blue", "green"]).default("yellow"),
  })).max(100),
});

export const flashcardsSchema = z.object({
  cards: z.array(z.object({ front: z.string(), back: z.string() })).min(1).max(500),
});

export function parseArtifactData<T>(code: string, schema: z.ZodType<T>): T | null {
  try {
    return schema.safeParse(JSON.parse(code)).data ?? null;
  } catch {
    return null;
  }
}

const formats = new Map<string, ArtifactKind>([
  ["xlsx", "xlsx"], ["csv", "csv"], ["tsv", "csv"], ["pptx", "pptx"],
  ["docx", "docx"], ["pdf", "pdf"], ["zip", "zip"], ["ics", "ics"],
  ["html", "html"], ["htm", "html"], ["svg", "svg"], ["jsx", "react"],
  ["tsx", "react"], ["mmd", "mermaid"], ["mermaid", "mermaid"],
  ["md", "markdown"], ["markdown", "markdown"], ["json", "json"],
  ["yaml", "yaml"], ["yml", "yaml"], ["xml", "xml"],
  ["tex", "latex"], ["latex", "latex"], ["chart", "chart"],
  ["whiteboard", "whiteboard"], ["flashcards", "flashcards"],
]);

export function resolveArtifactKind(fileName: string): ArtifactKind {
  const name = fileName.toLowerCase();
  if (/\.(mp3|wav|ogg|webm)$/.test(name)) return "audio";
  if (/\.(png|jpe?g|webp|gif|bmp|avif|ico)$/.test(name)) return "image";
  const suffix = name.match(/\.(chart|whiteboard|flashcards)\.json$/)?.[1];
  return formats.get(suffix ?? name.split(".").pop() ?? "") ?? "code";
}

export function artifactExtension(kind: ArtifactKind, lang: string) {
  if (kind === "whiteboard" || kind === "chart" || kind === "flashcards") return kind + ".json";
  if (kind === "latex") return "tex";
  if (kind === "markdown") return "md";
  if (kind === "react") return lang === "jsx" ? "jsx" : "tsx";
  if (kind === "csv" && lang === "tsv") return "tsv";
  if (kind === "code") return lang || "txt";
  return kind;
}

export const studioFences = new Map<string, [ArtifactKind, string]>([
  ["docx", ["docx", "Document"]], ["docs", ["docx", "Document"]],
  ["xlsx", ["xlsx", "Spreadsheet"]], ["sheets", ["xlsx", "Spreadsheet"]],
  ["pptx", ["pptx", "Presentation"]], ["slides", ["pptx", "Presentation"]],
  ["chart", ["chart", "Chart"]], ["whiteboard", ["whiteboard", "Whiteboard"]],
  ["flashcards", ["flashcards", "Flashcards"]], ["latex", ["latex", "LaTeX"]],
  ["tex", ["latex", "LaTeX"]], ["math", ["latex", "LaTeX"]],
]);
