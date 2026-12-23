import { z } from "zod";
import { chartSchema, chartWarning } from "./chart";
import { boardSchema, flashcardsSchema } from "./formats";
import { boxSchema } from "./office-graphic";
import { sceneSchema } from "./scene";
import { sheetOptions, validSheetName } from "./sheet-tools";
import { compileDesign } from "./visual-source";

const cell = z.union([z.string(), z.number(), z.boolean(), z.null()]);
const workbook = z.object({
  sheets: z.array(z.object({
    name: z.string().trim().min(1).max(31),
    rows: z.array(z.array(cell).max(100)).min(1).max(10_000),
    styles: sheetOptions.shape.styles.removeCatch(),
    widths: sheetOptions.shape.widths.removeCatch(),
    freeze: z.boolean().optional(),
    graphics: z.array(boxSchema).max(40).optional(),
  }).strict()).min(1).max(20),
}).refine(({ sheets }) => sheets.every((s, i) => validSheetName(s.name, sheets, i)),
  "Use valid, unique Excel sheet names.");

const deck = z.object({
  theme: z.enum(["corporate", "academic", "light", "dark"]).optional(),
  slides: z.array(z.object({
    title: z.string().min(1), subtitle: z.string().optional(), body: z.string().optional(),
    bullets: z.array(z.string()).optional(), notes: z.string().optional(),
    layout: z.enum(["title", "content", "two_column"]).optional(),
    transition: z.enum(["fade", "push", "wipe"]).optional(), hidden: z.boolean().optional(),
    scene: sceneSchema.optional(),
  }).strict()).min(1).max(60),
});

export const studioLanguages = [
  "chart", "design", "whiteboard", "flashcards", "xlsx", "pptx", "docx", "markdown",
  "html", "tsx", "jsx", "svg", "mermaid", "latex", "csv", "tsv", "json", "yaml", "xml", "ics",
] as const;

// Interactive viewers can fall back to raw text for damaged imports. AI output
// should instead return actionable feedback while the model can still retry.
export function validateStudioSource(language: string, source: string) {
  if (!source.trim()) throw new Error("Supply non-empty content.");
  if (source.length > 300_000) throw new Error("Artifact exceeds 300,000 characters.");
  if (language === "svg" && !/<svg[\s>]/i.test(source)) throw new Error("Expected an SVG document.");
  if (language === "ics" && !source.includes("BEGIN:VCALENDAR")) throw new Error("Expected iCalendar source.");
  if ((language === "csv" || language === "tsv") && !source.trim().includes("\n"))
    throw new Error("Supply a header and at least one data row.");
  if (language === "pptx" && !/^\s*[\[{]/.test(source)) return;
  if (!["chart", "design", "whiteboard", "flashcards", "xlsx", "pptx", "json"].includes(language)) return;
  const data = JSON.parse(source);
  switch (language) {
    case "chart": {
      const chart = chartSchema.parse(data);
      if (chartWarning(chart)) throw new Error("Check label count and nonnegative values for pie, donut or radar. Pie and donut require one series with a positive total.");
      break;
    }
    case "design":
      if (!data?.layers?.length || !compileDesign(source)) throw new Error("Invalid design. Supply width, height, background and non-empty layers with type, x, y, w, h.");
      break;
    case "whiteboard": boardSchema.parse(data); break;
    case "flashcards": flashcardsSchema.parse(data); break;
    case "xlsx": workbook.parse(data); break;
    case "pptx": deck.parse(data); break;
  }
}

export function studioSourceError(error: unknown) {
  if (error instanceof z.ZodError) {
    return error.issues.slice(0, 3).map(issue =>
      (issue.path.join(".") || "content") + " — " + issue.message).join("\n").slice(0, 500);
  }
  return error instanceof Error ? error.message.slice(0, 500) : "Invalid artifact content.";
}
