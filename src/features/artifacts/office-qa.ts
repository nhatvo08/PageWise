import { colIndexToLetter, spreadsheetReader } from "./formula";
import { wrapLayerText, type Layer } from "./scene";
import { sceneForSlide } from "./slide-scene";
import {
  parseSlideDeckFromCode,
  parseWorkbookFromCode,
  type SlideDeckData,
  type SpreadsheetWorkbookData,
} from "./structured-types";
import { wordHtml } from "./word-source";

export interface OfficeQaIssue {
  severity: "error" | "warning";
  location: string;
  code: string;
  message: string;
}

export interface OfficeQaReport {
  ok: boolean;
  errorCount: number;
  warningCount: number;
  issues: OfficeQaIssue[];
  summary: string;
}

const FORMULA_ERROR_RE = /^#(?:DIV\/0!|REF!|VALUE!|NAME\?|NUM!|N\/A|ERR!|CYCLE!)$/i;

function makeReport(issues: OfficeQaIssue[]): OfficeQaReport {
  const errorCount = issues.filter(i => i.severity === "error").length;
  const warningCount = issues.filter(i => i.severity === "warning").length;
  const ok = errorCount === 0;
  const summary =
    errorCount === 0 && warningCount === 0
      ? "QA passed with no errors or warnings."
      : `QA found ${errorCount} error(s) and ${warningCount} warning(s).`;
  return { ok, errorCount, warningCount, issues: issues.slice(0, 30), summary };
}

export function auditSpreadsheet(workbook: SpreadsheetWorkbookData): OfficeQaReport {
  const issues: OfficeQaIssue[] = [];
  for (let sIdx = 0; sIdx < workbook.sheets.length; sIdx++) {
    const sheet = workbook.sheets[sIdx];
    const read = spreadsheetReader(sheet.rows, workbook.sheets, sIdx);
    let nonEmpty = 0;
    for (let r = 0; r < sheet.rows.length; r++) {
      const row = sheet.rows[r] ?? [];
      for (let c = 0; c < row.length; c++) {
        const raw = row[c];
        if (raw === null || raw === undefined || String(raw).trim() === "") continue;
        nonEmpty++;
        if (typeof raw === "string" && raw.trim().startsWith("=")) {
          const evaluated = read(r, c);
          if (FORMULA_ERROR_RE.test(evaluated.trim())) {
            issues.push({
              severity: "error",
              location: `${sheet.name}!${colIndexToLetter(c)}${r + 1}`,
              code: "formula_error",
              message: `Formula "${raw}" evaluated to ${evaluated}.`,
            });
          }
        }
      }
    }
    if (nonEmpty === 0) {
      issues.push({
        severity: "warning",
        location: sheet.name,
        code: "empty_sheet",
        message: `Sheet "${sheet.name}" has no data cells.`,
      });
    }
  }
  return makeReport(issues);
}

function hexLuminance(hex: string): number | null {
  const m = /^#([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return null;
  const rgb = [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)].map(v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function contrastRatio(fg: string, bg: string): number | null {
  const l1 = hexLuminance(fg);
  const l2 = hexLuminance(bg);
  if (l1 === null || l2 === null) return null;
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function overlapArea(a: Layer, b: Layer): number {
  const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return x * y;
}

export function auditSlideDeck(deck: SlideDeckData): OfficeQaReport {
  const issues: OfficeQaIssue[] = [];
  for (let i = 0; i < deck.slides.length; i++) {
    const slide = deck.slides[i];
    const loc = `Slide ${i + 1}`;
    const scene = sceneForSlide(slide, deck.theme);
    const textLayers = scene.layers.filter(l => l.text.trim().length > 0);

    if (textLayers.length === 0 && scene.layers.length === 0) {
      issues.push({
        severity: "warning",
        location: loc,
        code: "empty_slide",
        message: "Slide has no visible layers or content.",
      });
    }

    if ((slide.bullets?.length ?? 0) > 7) {
      issues.push({
        severity: "warning",
        location: loc,
        code: "dense_bullets",
        message: `Slide has ${slide.bullets!.length} bullets; consider splitting into 2 slides (<= 6 bullets recommended).`,
      });
    }

    for (let j = 0; j < textLayers.length; j++) {
      const l = textLayers[j];
      const wrapped = wrapLayerText(l);
      const neededHeight = wrapped.length * l.size * 1.25;
      if (neededHeight > l.h * 1.15) {
        issues.push({
          severity: "warning",
          location: `${loc} · Layer ${j + 1}`,
          code: "text_overflow",
          message: `Text "${l.text.slice(0, 32)}…" (~${Math.round(neededHeight)}px) may overflow box height (${Math.round(l.h)}px).`,
        });
      }
      if (l.x < 0 || l.y < 0 || l.x + l.w > scene.width + 4 || l.y + l.h > scene.height + 4) {
        issues.push({
          severity: "warning",
          location: `${loc} · Layer ${j + 1}`,
          code: "out_of_bounds",
          message: `Layer extends outside slide canvas (${scene.width}x${scene.height}).`,
        });
      }
      const bgColor = l.fill !== "none" ? l.fill : scene.background;
      if (bgColor !== "none") {
        const ratio = contrastRatio(l.color, bgColor);
        if (ratio !== null && ratio < 3.0) {
          issues.push({
            severity: "warning",
            location: `${loc} · Layer ${j + 1}`,
            code: "low_contrast",
            message: `Low text contrast (${ratio.toFixed(1)}:1) between ${l.color} and ${bgColor}.`,
          });
        }
      }
      for (let k = j + 1; k < textLayers.length; k++) {
        const other = textLayers[k];
        const area = overlapArea(l, other);
        const minArea = Math.min(l.w * l.h, other.w * other.h);
        if (minArea > 0 && area / minArea > 0.15) {
          issues.push({
            severity: "warning",
            location: `${loc} · Layers ${j + 1}/${k + 1}`,
            code: "text_overlap",
            message: `Text layers overlap by ${Math.round((area / minArea) * 100)}%.`,
          });
        }
      }
    }
  }
  return makeReport(issues);
}

export function auditWordDocument(source: string): OfficeQaReport {
  const issues: OfficeQaIssue[] = [];
  const html = wordHtml(source);
  const headings = [...html.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi)].map(m => ({
    level: Number(m[1]),
    text: m[2].replace(/<[^>]+>/g, "").trim(),
  }));

  let prevLevel = 0;
  for (const h of headings) {
    if (prevLevel > 0 && h.level > prevLevel + 1) {
      issues.push({
        severity: "warning",
        location: `Heading "${h.text.slice(0, 32)}"`,
        code: "heading_skip",
        message: `Heading jumps from H${prevLevel} to H${h.level}.`,
      });
    }
    prevLevel = h.level;
  }

  const tables = [...html.matchAll(/<table[\s\S]*?<\/table>/gi)];
  tables.forEach((t, idx) => {
    const rows = [...t[0].matchAll(/<tr[\s\S]*?<\/tr>/gi)];
    if (rows.length === 0) {
      issues.push({
        severity: "warning",
        location: `Table ${idx + 1}`,
        code: "empty_table",
        message: "Table has no rows.",
      });
      return;
    }
    const counts = rows.map(r => (r[0].match(/<(?:td|th)\b/gi) ?? []).length);
    const first = counts[0] ?? 0;
    if (first > 0 && counts.some(c => c !== first && !/colspan=/i.test(t[0]))) {
      issues.push({
        severity: "warning",
        location: `Table ${idx + 1}`,
        code: "ragged_table",
        message: `Table rows have inconsistent column counts (${counts.join(", ")}).`,
      });
    }
  });

  const plainText = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (!plainText) {
    issues.push({
      severity: "error",
      location: "Document",
      code: "empty_document",
      message: "Document contains no visible text.",
    });
  }
  return makeReport(issues);
}

export function auditOfficeArtifact(language: string, content: string): OfficeQaReport | undefined {
  try {
    if (language === "xlsx") return auditSpreadsheet(parseWorkbookFromCode(content, "xlsx"));
    if (language === "pptx") return auditSlideDeck(parseSlideDeckFromCode(content));
    if (language === "docx") return auditWordDocument(content);
  } catch (err) {
    return makeReport([
      {
        severity: "error",
        location: language,
        code: "parse_error",
        message: err instanceof Error ? err.message : "Failed to parse office artifact.",
      },
    ]);
  }
  return undefined;
}
