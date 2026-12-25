import { colIndexToLetter, spreadsheetReader } from "./formula";
import { auditOfficeArtifact, type OfficeQaReport } from "./office-qa";
import { sceneForSlide } from "./slide-scene";
import { parseSlideDeckFromCode, parseWorkbookFromCode } from "./structured-types";
import { pageSetup, wordHtml } from "./word-source";

export interface OfficeInspectionResult {
  language: string;
  qaReport?: OfficeQaReport;
  overview: Record<string, unknown>;
}

function inspectXlsx(content: string): Record<string, unknown> {
  const wb = parseWorkbookFromCode(content, "xlsx");
  return {
    sheetCount: wb.sheets.length,
    sheets: wb.sheets.map((sheet, sIdx) => {
      const read = spreadsheetReader(sheet.rows, wb.sheets, sIdx);
      const colCount = sheet.rows.reduce((m, r) => Math.max(m, r.length), 0);
      const formulas: { cell: string; formula: string; value: string }[] = [];
      for (let r = 0; r < sheet.rows.length; r++) {
        const row = sheet.rows[r] ?? [];
        for (let c = 0; c < row.length; c++) {
          const raw = row[c];
          if (typeof raw === "string" && raw.trim().startsWith("=")) {
            formulas.push({
              cell: `${colIndexToLetter(c)}${r + 1}`,
              formula: raw,
              value: read(r, c),
            });
          }
        }
      }
      const sampleRows = sheet.rows.slice(0, 6).map((row, r) =>
        row.slice(0, 12).map((_, c) => read(r, c))
      );
      return {
        index: sIdx,
        name: sheet.name,
        rowCount: sheet.rows.length,
        colCount,
        freeze: Boolean(sheet.freeze),
        styleCount: Object.keys(sheet.styles ?? {}).length,
        chartCount: sheet.graphics?.length ?? 0,
        formulaCount: formulas.length,
        formulas: formulas.slice(0, 25),
        sampleRows,
      };
    }),
  };
}

function inspectPptx(content: string): Record<string, unknown> {
  const deck = parseSlideDeckFromCode(content);
  return {
    theme: deck.theme,
    slideCount: deck.slides.length,
    slides: deck.slides.map((slide, idx) => {
      const scene = sceneForSlide(slide, deck.theme);
      return {
        index: idx,
        title: slide.title,
        subtitle: slide.subtitle,
        layout: slide.layout ?? "content",
        transition: slide.transition ?? null,
        hidden: Boolean(slide.hidden),
        bulletCount: slide.bullets?.length ?? 0,
        hasNotes: Boolean(slide.notes?.trim()),
        hasCustomScene: Boolean(slide.scene),
        layerCount: scene.layers.length,
        layers: scene.layers.slice(0, 15).map((l, li) => ({
          index: li,
          type: l.type,
          role: l.role ?? null,
          x: Math.round(l.x),
          y: Math.round(l.y),
          w: Math.round(l.w),
          h: Math.round(l.h),
          text: l.text ? l.text.slice(0, 60) : undefined,
        })),
      };
    }),
  };
}

function inspectDocx(content: string): Record<string, unknown> {
  const html = wordHtml(content);
  const setup = pageSetup(content);
  const headings = [...html.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi)].map((m, idx) => ({
    index: idx,
    level: Number(m[1]),
    text: m[2].replace(/<[^>]+>/g, "").trim(),
  }));
  const plainText = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  const wordCount = plainText ? plainText.split(/\s+/).length : 0;
  return {
    pageSetup: setup,
    wordCount,
    headingCount: headings.length,
    headings: headings.slice(0, 40),
    tableCount: (html.match(/<table\b/gi) ?? []).length,
    imageCount: (html.match(/<img\b|data-word-image/gi) ?? []).length,
    footnoteCount: (html.match(/data-word-footnote/gi) ?? []).length,
    mathCount: (html.match(/data-word-math/gi) ?? []).length,
  };
}

export function inspectOfficeArtifact(language: string, content: string): OfficeInspectionResult {
  const qaReport = auditOfficeArtifact(language, content);
  if (language === "xlsx") return { language, overview: inspectXlsx(content), qaReport };
  if (language === "pptx") return { language, overview: inspectPptx(content), qaReport };
  if (language === "docx") return { language, overview: inspectDocx(content), qaReport };
  return {
    language,
    overview: {
      length: content.length,
      lineCount: content.split(/\r?\n/).length,
      preview: content.slice(0, 600),
    },
  };
}
