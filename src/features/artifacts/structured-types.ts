import { boxSchema, type Box } from "./office-graphic";
import { sceneSchema, type Scene } from "./scene";
import { z } from "zod";
import { sheetOptions, type CellStyle, type CellValidation } from "./sheet-tools";
import { parseCsvRows } from "./parser";

export type SpreadsheetCellValue = string | number | boolean | null;

export interface SpreadsheetSheetData {
  name: string;
  rows: SpreadsheetCellValue[][];
  styles?: Record<string, CellStyle>;
  widths?: Record<string, number>;
  rowHeights?: Record<string, number>;
  freeze?: boolean;
  freezeRow?: number;
  freezeCol?: number;
  merges?: string[];
  validations?: Record<string, CellValidation>;
  graphics?: Box[];
}

export interface SpreadsheetWorkbookData {
  sheets: SpreadsheetSheetData[];
}

export type SlideThemeId = "corporate" | "academic" | "light" | "dark" | "modern_teal" | "executive_gold";
export type SlideLayoutId =
  | "title"
  | "section_header"
  | "content"
  | "two_column"
  | "comparison"
  | "big_stat"
  | "picture_caption"
  | "blank";

export type Transition = "fade" | "push" | "wipe" | "zoom";
export type SlideAnimationEffect = "appear" | "fade" | "fly_in" | "zoom";
export interface SlideAnimationStep {
  layerIndex: number;
  effect: SlideAnimationEffect;
}
export interface SlideItemData {
  transition?: Transition;
  hidden?: boolean;
  title: string;
  subtitle?: string;
  bullets?: string[];
  body?: string;
  notes?: string;
  layout?: SlideLayoutId;
  animations?: SlideAnimationStep[];
  scene?: Scene;
}

export interface SlideDeckData {
  theme: SlideThemeId;
  slides: SlideItemData[];
}

export interface ZipEntryPreview {
  path: string;
  size: number;
  isText: boolean;
  content?: string;
}

export interface ZipArchiveData {
  entries: ZipEntryPreview[];
}

export interface IcsEventData {
  summary: string;
  start: string;
  end?: string;
  location?: string;
  description?: string;
  timezone?: string;
}

export function parseWorkbookFromCode(
  code: string,
  kind: "xlsx" | "csv",
  fallbackSheetName = "Sheet1",
  delimiter = ","
): SpreadsheetWorkbookData {
  if (kind === "csv") {
    const rows = parseCsvRows(code, Infinity, delimiter, true);
    return {
      sheets: [{ name: fallbackSheetName, rows: rows.length > 0 ? rows : [[""]] }],
    };
  }
  try {
    const parsed = JSON.parse(code) as Partial<SpreadsheetWorkbookData>;
    if (Array.isArray(parsed.sheets) && parsed.sheets.length > 0) {
      return {
        sheets: parsed.sheets.map((s, idx) => ({
          ...sheetOptions.safeParse(s).data,
          graphics: z.array(boxSchema).max(40).safeParse(s?.graphics).data,
          name: String(s?.name || `Sheet${idx + 1}`).slice(0, 31),
          rows: Array.isArray(s?.rows) && s.rows.length > 0
            ? s.rows.map((r) =>
                Array.isArray(r) ? r.map((c) => (c === undefined ? "" : c)) : []
              )
            : [[""]],
        })),
      };
    }
  } catch {
    // Fall back to CSV parsing if legacy previewContent was plain text
  }
  const rows = parseCsvRows(code, Infinity, ",", true);
  return {
    sheets: [{ name: fallbackSheetName, rows: rows.length > 0 ? rows : [[""]] }],
  };
}

export function serializeSheetToCsv(rows: SpreadsheetCellValue[][], delimiter = ","): string {
  return rows
    .map((row) =>
      row
        .map((cell) => {
          const str = cell === null || cell === undefined ? "" : String(cell);
          if (str === "" && row.length === 1) return '""';
          if (str.includes(delimiter) || /["\r\n]/.test(str)) {
            return `"${str.replace(/"/g, '""')}"`;
          }
          return str;
        })
        .join(delimiter)
    )
    .join("\n");
}

export function parseSlideDeckFromCode(code: string): SlideDeckData {
  try {
    const parsed = JSON.parse(code) as Partial<SlideDeckData>;
    if (Array.isArray(parsed.slides) && parsed.slides.length > 0) {
      const theme: SlideThemeId =
        parsed.theme === "academic" ||
        parsed.theme === "light" ||
        parsed.theme === "dark" ||
        parsed.theme === "modern_teal" ||
        parsed.theme === "executive_gold"
          ? parsed.theme
          : "corporate";
      const validLayouts: SlideLayoutId[] = [
        "title", "section_header", "content", "two_column",
        "comparison", "big_stat", "picture_caption", "blank",
      ];
      return {
        theme,
        slides: parsed.slides.map((s, i) => ({
          transition: s?.transition === "fade" || s?.transition === "push" || s?.transition === "wipe" || s?.transition === "zoom" ? s.transition : undefined,
          hidden: s?.hidden === true || undefined,
          scene: sceneSchema.safeParse(s?.scene).data,
          animations: Array.isArray(s?.animations)
            ? s.animations
                .filter(a => typeof a?.layerIndex === "number" && ["appear", "fade", "fly_in", "zoom"].includes(String(a?.effect)))
                .map(a => ({ layerIndex: Math.max(0, Math.trunc(a.layerIndex)), effect: a.effect as SlideAnimationEffect }))
            : undefined,
          title: String(s?.title ?? `Slide ${i + 1}`),
          subtitle: s?.subtitle ? String(s.subtitle) : undefined,
          bullets: Array.isArray(s?.bullets)
            ? s.bullets.map((b) => String(b))
            : undefined,
          body: s?.body ? String(s.body) : undefined,
          notes: s?.notes ? String(s.notes) : undefined,
          layout: validLayouts.includes(s?.layout as SlideLayoutId)
            ? (s?.layout as SlideLayoutId)
            : "content",
        })),
      };
    }
  } catch {
    // Fallback: parse markdown slides separated by ---
  }
  const blocks = code
    .split(/\n---+\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (blocks.length === 0) {
    return { theme: "corporate", slides: [{ title: "Slide 1", bullets: [] }] };
  }
  const slides: SlideItemData[] = blocks.map((block, idx) => {
    const lines = block.split(/\r?\n/);
    let title = `Slide ${idx + 1}`;
    const bullets: string[] = [];
    const bodyLines: string[] = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (/^#{1,3}\s+/.test(trimmed) && title === `Slide ${idx + 1}`) {
        title = trimmed.replace(/^#{1,3}\s+/, "");
      } else if (/^[-*•]\s+/.test(trimmed)) {
        bullets.push(trimmed.replace(/^[-*•]\s+/, ""));
      } else {
        bodyLines.push(trimmed);
      }
    }
    return {
      title,
      bullets: bullets.length > 0 ? bullets : undefined,
      body: bodyLines.length > 0 ? bodyLines.join("\n") : undefined,
      layout: idx === 0 ? "title" : "content",
    };
  });
  return { theme: "corporate", slides };
}

export function parseZipArchiveFromCode(code: string): ZipArchiveData {
  try {
    const parsed = JSON.parse(code) as Partial<ZipArchiveData>;
    if (Array.isArray(parsed.entries)) {
      return {
        entries: parsed.entries.map((e) => ({
          path: String(e?.path || ""),
          size: Number(e?.size || 0),
          isText: Boolean(e?.isText),
          content: typeof e?.content === "string" ? e.content : undefined,
        })),
      };
    }
  } catch {
    // ignore
  }
  return { entries: [] };
}

export function parseIcsEvents(icsText: string): IcsEventData[] {
  const events: IcsEventData[] = [];
  const blocks = icsText.replace(/\r?\n[ \t]/g, "").split(/^BEGIN:VEVENT\s*$/im).slice(1);
  for (const raw of blocks) {
    const body = raw.split(/^(?:BEGIN:VALARM|END:VEVENT)/im)[0] || "";
    const getField = (name: string): string | undefined => {
      const re = new RegExp(`^${name}(?:;[^:]*)?:(.*)$`, "im");
      const m = re.exec(body);
      return m?.[1]
        ?.replace(/\\([nN,;\\])/g, (_, escaped) => escaped.toLowerCase() === "n" ? "\n" : escaped);
    };
    const summary = getField("SUMMARY");
    const start = getField("DTSTART");
    if (summary === undefined && start === undefined) continue;
    events.push({
      summary: summary ?? "",
      start: start || "",
      end: getField("DTEND"),
      location: getField("LOCATION"),
      description: getField("DESCRIPTION"),
      timezone: /^DTSTART;[^:\r\n]*TZID=([^;:\r\n]+)/im.exec(body)?.[1],
    });
  }
  return events;
}

export const artifactExportRequestSchema = z.object({
  format: z.enum(["xlsx", "docx", "pptx", "pdf", "ics", "csv"]),
  title: z.string().min(1).max(180),
  fileName: z.string().min(1).max(180).optional(),
  content: z.string().max(6_000_000),
}).refine(value=>["xlsx","docx","pptx"].includes(value.format) || value.content.length<=1_000_000,{path:["content"]});

export type ArtifactExportRequest = z.infer<typeof artifactExportRequestSchema>;
