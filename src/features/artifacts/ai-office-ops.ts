import { z } from "zod";
import {
  officeOpSchema,
  sheetOpSchema,
  slideOpSchema,
  wordOpSchema,
  type OfficeOp,
} from "./ai-office-schemas";
import { colIndexToLetter, letterToColIndex, parseCellRef } from "./formula";
import { layerSchema, makeLayer } from "./scene";
import { editSheetStructure } from "./sheet-structure";
import { changeRange, validSheetName, type CellStyle } from "./sheet-tools";
import { applySlideTheme, relayoutSlide, sceneForSlide } from "./slide-scene";
import {
  parseSlideDeckFromCode,
  parseWorkbookFromCode,
  type SlideItemData,
  type SpreadsheetCellValue,
  type SpreadsheetSheetData,
  type SpreadsheetWorkbookData,
} from "./structured-types";
import { pageSetup, wordArticle, wordHtml } from "./word-source";

export { officeOpSchema, sheetOpSchema, slideOpSchema, wordOpSchema, type OfficeOp };

function resolveSheetIndex(wb: SpreadsheetWorkbookData, ref?: string | number): number {
  if (ref === undefined) return 0;
  if (typeof ref === "number") {
    if (ref < 0 || ref >= wb.sheets.length) throw new Error(`Sheet index ${ref} out of range.`);
    return ref;
  }
  const idx = wb.sheets.findIndex(s => s.name.toLowerCase() === ref.toLowerCase());
  if (idx < 0) throw new Error(`Sheet "${ref}" not found.`);
  return idx;
}

function setCellValue(sheet: SpreadsheetSheetData, r: number, c: number, val: SpreadsheetCellValue) {
  while (sheet.rows.length <= r) sheet.rows.push([]);
  const row = [...sheet.rows[r]];
  while (row.length <= c) row.push("");
  row[c] = val;
  sheet.rows[r] = row;
}

function applySheetOps(content: string, ops: z.infer<typeof sheetOpSchema>[]): string {
  const wb = parseWorkbookFromCode(content, "xlsx");
  let sheets = wb.sheets.map(s => ({ ...s, rows: s.rows.map(r => [...r]) }));

  for (const op of ops) {
    switch (op.op) {
      case "set_cells": {
        const idx = resolveSheetIndex({ sheets }, op.sheet);
        const target = { ...sheets[idx], rows: sheets[idx].rows.map(r => [...r]) };
        for (const [ref, val] of Object.entries(op.cells)) {
          const parsed = parseCellRef(ref);
          if (!parsed) throw new Error(`Invalid cell reference: ${ref}`);
          setCellValue(target, parsed.row, parsed.col, val);
        }
        sheets[idx] = target;
        break;
      }
      case "set_range": {
        const idx = resolveSheetIndex({ sheets }, op.sheet);
        const start = parseCellRef(op.start);
        if (!start) throw new Error(`Invalid start cell: ${op.start}`);
        const target = { ...sheets[idx], rows: sheets[idx].rows.map(r => [...r]) };
        for (let r = 0; r < op.rows.length; r++) {
          for (let c = 0; c < op.rows[r].length; c++) {
            setCellValue(target, start.row + r, start.col + c, op.rows[r][c]);
          }
        }
        sheets[idx] = target;
        break;
      }
      case "format_range": {
        const idx = resolveSheetIndex({ sheets }, op.sheet);
        const [a, b] = op.range.split(":");
        const p1 = parseCellRef(a);
        const p2 = parseCellRef(b ?? a);
        if (!p1 || !p2) throw new Error(`Invalid range: ${op.range}`);
        const top = Math.min(p1.row, p2.row);
        const bottom = Math.max(p1.row, p2.row);
        const left = Math.min(p1.col, p2.col);
        const right = Math.max(p1.col, p2.col);
        const indices = new Set<number>();
        for (let r = top; r <= bottom; r++) indices.add(r);
        sheets[idx] = changeRange(sheets[idx], indices, left, right, op.style as Partial<CellStyle>);
        break;
      }
      case "set_col_width": {
        const idx = resolveSheetIndex({ sheets }, op.sheet);
        const colIdx = typeof op.col === "number" ? op.col : letterToColIndex(op.col);
        sheets[idx] = { ...sheets[idx], widths: { ...sheets[idx].widths, [String(colIdx)]: op.width } };
        break;
      }
      case "set_freeze": {
        const idx = resolveSheetIndex({ sheets }, op.sheet);
        sheets[idx] = { ...sheets[idx], freeze: op.freeze };
        break;
      }
      case "insert_rows":
      case "delete_rows":
      case "insert_cols":
      case "delete_cols": {
        const idx = resolveSheetIndex({ sheets }, op.sheet);
        const axis = op.op.endsWith("rows") ? "row" : "col";
        const delta = op.op.startsWith("insert") ? 1 : -1;
        for (let k = 0; k < op.count; k++) {
          sheets = editSheetStructure(sheets, idx, axis, op.at, delta);
        }
        break;
      }
      case "add_sheet": {
        if (!validSheetName(op.name, sheets, -1)) throw new Error(`Invalid or duplicate sheet name: ${op.name}`);
        sheets = [...sheets, { name: op.name, rows: op.rows?.length ? op.rows : [[""]] }];
        break;
      }
      case "rename_sheet": {
        const idx = resolveSheetIndex({ sheets }, op.sheet);
        if (!validSheetName(op.name, sheets, idx)) throw new Error(`Invalid or duplicate sheet name: ${op.name}`);
        sheets[idx] = { ...sheets[idx], name: op.name };
        break;
      }
      case "delete_sheet": {
        if (sheets.length <= 1) throw new Error("Cannot delete the only remaining sheet.");
        const idx = resolveSheetIndex({ sheets }, op.sheet);
        sheets = sheets.filter((_, i) => i !== idx);
        break;
      }
      case "upsert_chart": {
        const idx = resolveSheetIndex({ sheets }, op.sheet);
        const graphics = [...(sheets[idx].graphics ?? [])];
        if (op.index !== undefined && op.index < graphics.length) graphics[op.index] = op.box;
        else graphics.push(op.box);
        sheets[idx] = { ...sheets[idx], graphics };
        break;
      }
    }
  }
  return JSON.stringify({ sheets }, null, 2);
}

function applySlideOps(content: string, ops: z.infer<typeof slideOpSchema>[]): string {
  let deck = parseSlideDeckFromCode(content);
  for (const op of ops) {
    switch (op.op) {
      case "set_theme": {
        deck = { theme: op.theme, slides: deck.slides.map(s => applySlideTheme(s, op.theme)) };
        break;
      }
      case "add_slide": {
        if (deck.slides.length >= 60) throw new Error("Maximum 60 slides reached.");
        const at = op.index === undefined ? deck.slides.length : Math.min(op.index, deck.slides.length);
        const nextSlides = [...deck.slides];
        nextSlides.splice(at, 0, op.slide as SlideItemData);
        deck = { ...deck, slides: nextSlides };
        break;
      }
      case "update_slide": {
        const current = deck.slides[op.index];
        if (!current) throw new Error(`Slide index ${op.index} out of range.`);
        let merged: SlideItemData = { ...current, ...op.patch };
        if (merged.scene) merged = relayoutSlide(merged, merged.layout ?? "content", deck.theme);
        deck = { ...deck, slides: deck.slides.map((s, i) => (i === op.index ? merged : s)) };
        break;
      }
      case "delete_slide": {
        if (deck.slides.length <= 1) throw new Error("Cannot delete the only remaining slide.");
        if (!deck.slides[op.index]) throw new Error(`Slide index ${op.index} out of range.`);
        deck = { ...deck, slides: deck.slides.filter((_, i) => i !== op.index) };
        break;
      }
      case "reorder_slides": {
        if (!deck.slides[op.from] || op.to >= deck.slides.length) throw new Error("Slide reorder index out of range.");
        const nextSlides = [...deck.slides];
        const [moved] = nextSlides.splice(op.from, 1);
        nextSlides.splice(op.to, 0, moved);
        deck = { ...deck, slides: nextSlides };
        break;
      }
      case "upsert_layer": {
        const current = deck.slides[op.slideIndex];
        if (!current) throw new Error(`Slide index ${op.slideIndex} out of range.`);
        const scene = sceneForSlide(current, deck.theme);
        const layers = [...scene.layers];
        if (op.layerIndex !== undefined && layers[op.layerIndex]) {
          layers[op.layerIndex] = layerSchema.parse({ ...layers[op.layerIndex], ...op.layer });
        } else {
          layers.push(makeLayer(op.layer.type ?? "text", op.layer.x ?? 80, op.layer.y ?? 140, op.layer));
        }
        deck = {
          ...deck,
          slides: deck.slides.map((s, i) => (i === op.slideIndex ? { ...s, scene: { ...scene, layers } } : s)),
        };
        break;
      }
      case "delete_layer": {
        const current = deck.slides[op.slideIndex];
        if (!current) throw new Error(`Slide index ${op.slideIndex} out of range.`);
        const scene = sceneForSlide(current, deck.theme);
        if (!scene.layers[op.layerIndex]) throw new Error(`Layer index ${op.layerIndex} out of range.`);
        const layers = scene.layers.filter((_, i) => i !== op.layerIndex);
        deck = {
          ...deck,
          slides: deck.slides.map((s, i) => (i === op.slideIndex ? { ...s, scene: { ...scene, layers } } : s)),
        };
        break;
      }
      case "set_notes": {
        if (!deck.slides[op.slideIndex]) throw new Error(`Slide index ${op.slideIndex} out of range.`);
        deck = {
          ...deck,
          slides: deck.slides.map((s, i) => (i === op.slideIndex ? { ...s, notes: op.notes } : s)),
        };
        break;
      }
      case "set_transition": {
        if (!deck.slides[op.slideIndex]) throw new Error(`Slide index ${op.slideIndex} out of range.`);
        deck = {
          ...deck,
          slides: deck.slides.map((s, i) =>
            i === op.slideIndex ? { ...s, transition: op.transition ?? undefined } : s
          ),
        };
        break;
      }
    }
  }
  return JSON.stringify(deck, null, 2);
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function renderBlockFragment(markdown?: string, html?: string): string {
  if (html && html.trim()) return html.trim();
  if (markdown && markdown.trim()) return wordHtml(markdown);
  return "";
}

function findHeadingRange(html: string, headingText: string) {
  const re = /<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi;
  const target = headingText.trim().toLowerCase();
  const matches = [...html.matchAll(re)];
  for (let i = 0; i < matches.length; i++) {
    const m = matches[i];
    const clean = m[2].replace(/<[^>]+>/g, "").trim().toLowerCase();
    if (clean === target || clean.includes(target)) {
      const level = Number(m[1]);
      const start = m.index!;
      const headingEnd = start + m[0].length;
      let sectionEnd = html.length;
      for (let j = i + 1; j < matches.length; j++) {
        if (Number(matches[j][1]) <= level) {
          sectionEnd = matches[j].index!;
          break;
        }
      }
      return { start, headingEnd, sectionEnd };
    }
  }
  return null;
}

function applyWordOps(content: string, ops: z.infer<typeof wordOpSchema>[]): string {
  let html = wordHtml(content);
  let setup = pageSetup(content);

  for (const op of ops) {
    switch (op.op) {
      case "append_blocks": {
        const frag = renderBlockFragment(op.markdown, op.html);
        if (frag) html = `${html}\n${frag}`.trim();
        break;
      }
      case "replace_section": {
        const found = findHeadingRange(html, op.heading);
        if (!found) throw new Error(`Heading "${op.heading}" not found.`);
        const frag = renderBlockFragment(op.markdown, op.html);
        const prefix = op.keepHeading ? html.slice(0, found.headingEnd) : html.slice(0, found.start);
        html = `${prefix}\n${frag}\n${html.slice(found.sectionEnd)}`.trim();
        break;
      }
      case "insert_after_heading": {
        const found = findHeadingRange(html, op.heading);
        if (!found) throw new Error(`Heading "${op.heading}" not found.`);
        const frag = renderBlockFragment(op.markdown, op.html);
        html = `${html.slice(0, found.headingEnd)}\n${frag}\n${html.slice(found.headingEnd)}`.trim();
        break;
      }
      case "insert_table": {
        const head = `<tr>${op.headers.map(h => `<th>${escapeHtml(h)}</th>`).join("")}</tr>`;
        const body = op.rows.map(r => `<tr>${r.map(c => `<td>${escapeHtml(c)}</td>`).join("")}</tr>`).join("");
        const tableHtml = `<table><thead>${head}</thead><tbody>${body}</tbody></table>`;
        if (op.afterHeading) {
          const found = findHeadingRange(html, op.afterHeading);
          if (!found) throw new Error(`Heading "${op.afterHeading}" not found.`);
          html = `${html.slice(0, found.headingEnd)}\n${tableHtml}\n${html.slice(found.headingEnd)}`.trim();
        } else {
          html = `${html}\n${tableHtml}`.trim();
        }
        break;
      }
      case "update_page_setup": {
        setup = {
          ...setup,
          ...(op.paper !== undefined && { paper: op.paper }),
          ...(op.landscape !== undefined && { landscape: op.landscape }),
          ...(op.margin !== undefined && { margin: op.margin }),
          ...(op.header !== undefined && { header: op.header }),
          ...(op.footer !== undefined && { footer: op.footer }),
          ...(op.numbered !== undefined && { numbered: op.numbered }),
          ...(op.columns !== undefined && { columns: op.columns }),
          ...(op.watermark !== undefined && { watermark: op.watermark }),
        };
        break;
      }
    }
  }
  return wordArticle(html, setup);
}

export function applyOfficeOps(language: string, currentContent: string, ops: OfficeOp[]): {
  content: string;
  appliedCount: number;
} {
  if (language === "xlsx") {
    const parsed = z.array(sheetOpSchema).min(1).parse(ops);
    return { content: applySheetOps(currentContent, parsed), appliedCount: parsed.length };
  }
  if (language === "pptx") {
    const parsed = z.array(slideOpSchema).min(1).parse(ops);
    return { content: applySlideOps(currentContent, parsed), appliedCount: parsed.length };
  }
  if (language === "docx") {
    const parsed = z.array(wordOpSchema).min(1).parse(ops);
    return { content: applyWordOps(currentContent, parsed), appliedCount: parsed.length };
  }
  throw new Error(`officeOps is only supported for xlsx, pptx, and docx (got "${language}").`);
}

export { colIndexToLetter };
