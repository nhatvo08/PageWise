"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Combine, Copy, Eraser, Plus, Trash2 } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { visibleSpreadsheetRows } from "../spreadsheet-rows";
import { exportArtifactBinaryApi } from "../api";
import { colIndexToLetter, spreadsheetReader } from "../formula";
import { parseWorkbookFromCode, serializeSheetToCsv, type SpreadsheetSheetData } from "../structured-types";
import { pasteSheetCells, spreadsheetValue, sheetRange, type SheetPoint } from "../sheet-range";
import { buildMergeMaps, toggleMergeRange } from "../sheet-merges";
import { editSheetStructure } from "../sheet-structure";
import { changeRange, changeSheetName, fillRight, formatCell, removeSheetRow, validSheetName, type CellStyle } from "../sheet-tools";
import { useSheetGraphics } from "./SheetGraphics";
import { ArtifactSheetRibbon } from "./ArtifactSheetRibbon";
import { extractFormulaRefs, SheetFormulaBar } from "./SheetFormulaBar";
import { SheetFindModal, SheetValidationModal } from "./SheetFindModal";
import { Tool, fieldStyle } from "./ArtifactControls";
import { OfficeStatusBar } from "./office-ui/OfficeShell";
import { OfficeContextMenu, type OfficeContextMenuItem } from "./office-ui/OfficeContextMenu";
import { useOfficeHistory } from "./office-ui/useOfficeHistory";

interface Props {
  title: string;
  kind: "xlsx" | "csv";
  delimiter?: string;
  code: string;
  locale: Locale;
  onChangeCode: (code: string) => void;
}

const first = { row: 0, col: 0 };
const address = ({ row, col }: SheetPoint) => colIndexToLetter(col) + (row + 1);
const PAGE_LIMIT = 400;

function borderCss(style?: CellStyle): React.CSSProperties {
  if (!style) return {};
  if (style.borderStyle === "bottom") return { borderBottom: "1px solid #475569" };
  if (style.borderStyle === "thick-bottom") return { borderBottom: "2px solid #1e293b" };
  if (style.borderStyle === "top-bottom") return { borderTop: "1px solid #475569", borderBottom: "1px solid #475569" };
  if (style.border || style.borderStyle === "all") return { border: "1px solid #64748b" };
  return {};
}

export function ArtifactSpreadsheetEditor({ title, kind, delimiter = ",", code, locale, onChangeCode }: Props) {
  const t = translations[locale];
  const vi = locale === "vi";
  const { sheets } = useMemo(() => parseWorkbookFromCode(code, kind, title.slice(0, 31), delimiter), [code, kind, title, delimiter]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState(first);
  const [end, setEnd] = useState(first);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ col: number; dir: "asc" | "desc" } | null>(null);
  const [page, setPage] = useState(0);
  const [error, setError] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState(100);
  const [showFormulas, setShowFormulas] = useState(false);
  const [showGridlines, setShowGridlines] = useState(true);
  const [findOpen, setFindOpen] = useState(false);
  const [valOpen, setValOpen] = useState(false);
  const [formulaFocused, setFormulaFocused] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<{ open: boolean; x: number; y: number }>({ open: false, x: 0, y: 0 });
  const drag = useRef<SheetPoint | null>(null);
  const fillDrag = useRef<SheetPoint | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const history = useOfficeHistory<string>(code);
  history.sync(code);

  const active = Math.min(index, sheets.length - 1);
  const sheet = sheets[active];
  const excel = kind === "xlsx";
  const minRows = Math.min(10000, Math.max(24, ...(sheet.graphics ?? []).map(b => b.y + 1)));
  const rows = useMemo(() => !excel || sheet.rows.length >= minRows ? sheet.rows :
    [...sheet.rows, ...Array.from({ length: minRows - sheet.rows.length }, () => [])], [sheet, excel, minRows]);
  const width = rows.reduce((max, row) => Math.max(max, row.length), excel ? Math.min(100, Math.max(10, ...(sheet.graphics ?? []).map(b => b.x + 1))) : 1);
  const colWidth = (i: number) => sheet.widths?.[i] ?? 112;
  const rowHeight = (r: number) => sheet.rowHeights?.[r] ?? 28;
  const read = useMemo(() => spreadsheetReader(rows, sheets, active), [rows, sheets, active]);
  const order = useMemo(() => visibleSpreadsheetRows(rows, query, sort, read), [rows, query, sort, read]);
  const lastPage = Math.max(0, Math.ceil(order.length / PAGE_LIMIT) - 1);
  const offset = Math.min(page, lastPage) * PAGE_LIMIT;
  const point = order.includes(selected.row) && selected.col < width ? selected : first;
  const edge = order.includes(end.row) && end.col < width ? end : point;
  const range = sheetRange(rows, order, point, edge, read);
  const multiple = range.indices.size > 1 || range.left !== range.right;
  const topRow = Math.min(point.row, edge.row);
  const bottomRow = Math.max(point.row, edge.row);
  const mergeMaps = useMemo(() => buildMergeMaps(sheet.merges), [sheet.merges]);
  const raw = String(rows[point.row]?.[point.col] ?? "");
  const formulaRefs = useMemo(() => (formulaFocused || raw.startsWith("=")) ? extractFormulaRefs(raw) : [], [formulaFocused, raw]);

  const colMax = useMemo(() => {
    const maxMap = new Map<number, number>();
    for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < width; c++) {
        const n = Number(read(r, c));
        if (Number.isFinite(n) && n > (maxMap.get(c) ?? 0)) maxMap.set(c, n);
      }
    }
    return maxMap;
  }, [rows, width, read]);

  const rangeStats = useMemo(() => {
    const nums: number[] = [];
    for (const r of range.indices) {
      for (let c = range.left; c <= range.right; c++) {
        const v = read(r, c);
        if (v.trim() && Number.isFinite(Number(v))) nums.push(Number(v));
      }
    }
    if (!nums.length) return null;
    const sum = nums.reduce((a, b) => a + b, 0);
    return { count: nums.length, sum, avg: sum / nums.length, min: Math.min(...nums), max: Math.max(...nums) };
  }, [range.indices, range.left, range.right, read]);

  function commit(next: SpreadsheetSheetData[], recordHistory = true) {
    setError("");
    const serialized = kind === "csv" ? serializeSheetToCsv(next[0].rows, delimiter) : JSON.stringify({ sheets: next }, null, 2);
    if (recordHistory && serialized !== code) history.push(code, serialized);
    onChangeCode(serialized);
  }

  function patch(next: SpreadsheetSheetData) {
    commit(sheets.map((s, i) => (i === active ? next : s)));
  }

  const visuals = useSheetGraphics(sheet, locale, point, range, read, patch, 6_000_000 - code.length, !!(sort || query.trim()));

  function restructure(axis: "row" | "col", at: number, delta: 1 | -1) {
    commit(editSheetStructure(sheets, active, axis, at, delta));
    setQuery(""); setSort(null); setPage(Math.floor(point.row / PAGE_LIMIT));
    setSelected(point); setEnd(point);
  }

  function resizeCol(col: number, w: number) {
    patch({ ...sheet, widths: { ...sheet.widths, [col]: Math.min(600, Math.max(48, Math.round(w))) } });
  }

  function resizeRow(row: number, h: number) {
    patch({ ...sheet, rowHeights: { ...sheet.rowHeights, [row]: Math.min(300, Math.max(22, Math.round(h))) } });
  }

  function fitCol(i: number) {
    const max = rows.reduce((n, r) => Math.max(n, String(r[i] ?? "").length), 5);
    resizeCol(i, max * 8 + 28);
  }

  function update(next: SpreadsheetSheetData["rows"]) {
    while (excel && next.length > sheet.rows.length && !next[next.length - 1].length) next.pop();
    patch({ ...sheet, rows: next });
  }

  function writeCell(row: number, col: number, value: string) {
    const next = [...rows];
    const cells = [...(next[row] ?? [])];
    while (cells.length < col) cells.push("");
    cells[col] = kind === "xlsx" ? spreadsheetValue(value) : value;
    next[row] = cells;
    update(next);
  }

  function select(cell: SheetPoint, extend = false) {
    if (!extend) setSelected(cell);
    setEnd(cell);
    requestAnimationFrame(() => {
      const node = grid.current?.querySelector<HTMLInputElement>("input[data-cell]");
      node?.focus({ preventScroll: true });
      node?.select();
      grid.current?.querySelector(`[data-address="${address(cell)}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }

  function changeSheet(i: number) {
    visuals.reset(); setRenaming(null); setIndex(i);
    setSelected(first); setEnd(first); setSort(null); setPage(0); setQuery("");
  }

  function addSheet(duplicate: boolean) {
    let n = sheets.length + 1;
    while (sheets.some(s => s.name.toLowerCase() === "sheet" + n)) n++;
    commit([...sheets, { ...(duplicate ? sheet : {}), name: "Sheet" + n, rows: duplicate ? sheet.rows : [["", "", ""], ["", "", ""]] }]);
    changeSheet(sheets.length);
  }

  function handleUndo() {
    const prev = history.undo();
    if (prev !== null) onChangeCode(prev);
  }

  function handleRedo() {
    const next = history.redo();
    if (next !== null) onChangeCode(next);
  }

  async function copy() {
    try { await navigator.clipboard.writeText(serializeSheetToCsv(range.values, "\t")); }
    catch { setError(t.studioCopyError); }
  }

  async function download(format: "xlsx" | "csv") {
    setBusy(true); setError("");
    try {
      const blob = await exportArtifactBinaryApi({
        format, title: title.slice(0, 180),
        content: JSON.stringify({ sheets: format === "csv" ? [sheets[active]] : sheets }),
      });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = (title.replace(/\.[^.]+$/, "") || "spreadsheet") + "." + format;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch { setError(t.studioDownloadError); }
    finally { setBusy(false); }
  }

  const isRangeMerged = (sheet.merges ?? []).includes(`${colIndexToLetter(range.left)}${topRow + 1}:${colIndexToLetter(range.right)}${bottomRow + 1}`);
  const freezeRowCount = sheet.freezeRow ?? (sheet.freeze ? 1 : 0);
  const freezeColCount = sheet.freezeCol ?? 0;

  const contextItems: OfficeContextMenuItem[] = [
    { id: "copy", label: vi ? "Sao chép" : "Copy", shortcut: "Ctrl+C", icon: <Copy />, onSelect: copy },
    { id: "clear", label: vi ? "Xóa định dạng" : "Clear formatting", icon: <Eraser />, onSelect: () => patch(changeRange(sheet, range.indices, range.left, range.right, "clear")) },
    { id: "d1", divider: true },
    { id: "ins-row", label: t.officeInsertAbove, icon: <Plus />, onSelect: () => restructure("row", point.row, 1) },
    { id: "del-row", label: t.studioRemoveRow, icon: <Trash2 />, danger: true, disabled: sheet.rows.length <= 1, onSelect: () => restructure("row", point.row, -1) },
    { id: "ins-col", label: t.officeInsertLeft, icon: <Plus />, onSelect: () => restructure("col", point.col, 1) },
    { id: "del-col", label: t.officeDeleteColumn, icon: <Trash2 />, danger: true, onSelect: () => restructure("col", point.col, -1) },
    { id: "d2", divider: true },
    { id: "merge", label: isRangeMerged ? (vi ? "Bỏ gộp ô" : "Unmerge cells") : (vi ? "Gộp & Căn giữa" : "Merge & Center"), icon: <Combine />, onSelect: () => patch({ ...sheet, merges: toggleMergeRange(sheet.merges, topRow, bottomRow, range.left, range.right) }) },
  ];

  return (
    <div className="flex h-full flex-col overflow-hidden text-xs">
      {excel && (
        <ArtifactSheetRibbon
          sheet={sheet}
          range={range}
          locale={locale}
          address={address(point)}
          canUndo={history.canUndo}
          canRedo={history.canRedo}
          showFormulas={showFormulas}
          showGridlines={showGridlines}
          busyExport={busy}
          isMerged={isRangeMerged}
          query={query}
          visualTools={visuals.tools}
          onQueryChange={q => { setQuery(q); setPage(0); setSelected(first); setEnd(first); }}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onOpenFind={() => setFindOpen(true)}
          onOpenValidation={() => setValOpen(true)}
          onToggleMerge={() => patch({ ...sheet, merges: toggleMergeRange(sheet.merges, topRow, bottomRow, range.left, range.right) })}
          onToggleShowFormulas={() => setShowFormulas(v => !v)}
          onToggleGridlines={() => setShowGridlines(v => !v)}
          onInsertFunction={fn => {
            const col = colIndexToLetter(point.col);
            const value = `=${fn}(${point.row ? `${col}1:${col}${point.row}` : ""})`;
            writeCell(point.row, point.col, value);
          }}
          onFreezeMode={mode => {
            if (mode === "none") patch({ ...sheet, freeze: false, freezeRow: 0, freezeCol: 0 });
            else if (mode === "top-row") patch({ ...sheet, freeze: true, freezeRow: 1, freezeCol: 0 });
            else if (mode === "first-col") patch({ ...sheet, freeze: false, freezeRow: 0, freezeCol: 1 });
            else patch({ ...sheet, freeze: point.row > 0, freezeRow: point.row, freezeCol: point.col });
          }}
          onSortCol={dir => { setPage(0); setSort({ col: point.col, dir }); }}
          onAddRow={() => {
            update([...sheet.rows, Array(width).fill("")]);
            setQuery(""); setSort(null); setPage(Math.floor(sheet.rows.length / PAGE_LIMIT));
            select({ row: sheet.rows.length, col: 0 });
          }}
          onAddCol={() => update(sheet.rows.map(r => [...r, ...Array(width - r.length + 1).fill("")]))}
          onRestructure={(axis, delta) => restructure(axis, axis === "row" ? point.row : point.col, delta)}
          onCopy={copy}
          onExport={download}
          onFit={() => fitCol(point.col)}
          onSheet={patch}
        />
      )}

      <SheetFormulaBar
        addressLabel={multiple ? `${address(point)}:${address(edge)}` : address(point)}
        raw={raw}
        locale={locale}
        onChange={val => writeCell(point.row, point.col, val)}
        onCommit={() => select({ row: Math.min(order.length - 1, point.row + 1), col: point.col })}
        onJump={(s, e) => {
          setSelected({ row: Math.min(rows.length - 1, s.row), col: Math.min(width - 1, s.col) });
          setEnd({ row: Math.min(rows.length - 1, (e ?? s).row), col: Math.min(width - 1, (e ?? s).col) });
        }}
        onFocusFormula={setFormulaFocused}
      />

      {error && <p className="bg-red-500/10 px-3 py-1 text-red-500" role="alert">{error}</p>}

      <div
        ref={grid}
        className="min-h-0 flex-1 overflow-auto bg-[var(--bg-primary)]"
        onContextMenu={e => {
          if (!excel) return;
          e.preventDefault();
          setCtxMenu({ open: true, x: e.clientX, y: e.clientY });
        }}
        onPaste={e => {
          const text = e.clipboardData.getData("text/plain");
          if (!/[\n\r\t]/.test(text)) return;
          e.preventDefault();
          const next = pasteSheetCells(rows, point, text, order, excel);
          if (excel && next && (next.length > 10000 || next.some(r => r.length > 100))) setError(t.officeLimit);
          else if (next) update(next);
          else setError(t.studioPasteLimit);
        }}
        onCopy={e => {
          if (!multiple) return;
          e.preventDefault();
          e.clipboardData.setData("text/plain", serializeSheetToCsv(range.values, "\t"));
        }}
        onKeyDown={e => {
          const mod = e.ctrlKey || e.metaKey;
          if (mod && e.key.toLowerCase() === "z") { e.preventDefault(); if (e.shiftKey) handleRedo(); else handleUndo(); return; }
          if (mod && e.key.toLowerCase() === "y") { e.preventDefault(); handleRedo(); return; }
          if (mod && e.key.toLowerCase() === "h") { e.preventDefault(); setFindOpen(true); return; }
          if (mod && e.key === "`") { e.preventDefault(); setShowFormulas(v => !v); return; }
          if (excel && mod && e.key.toLowerCase() === "r" && range.left !== range.right) {
            e.preventDefault(); patch(fillRight(sheet, range.indices, range.left, range.right)); return;
          }
          if (excel && mod && e.key.toLowerCase() === "d") {
            e.preventDefault();
            if (range.indices.size > 1) patch(changeRange(sheet, range.indices, range.left, range.right, "fill"));
            return;
          }
          if (e.nativeEvent.isComposing || e.altKey || mod) return;
          const current = e.shiftKey && e.key.startsWith("Arrow") ? edge : point;
          let pos = order.indexOf(current.row);
          let col = current.col;
          const input = e.target as HTMLInputElement;
          if (!input.dataset.cell) return;
          switch (e.key) {
            case "Escape": setEnd(point); return;
            case "ArrowUp": pos--; break;
            case "ArrowDown": pos++; break;
            case "Enter": pos += e.shiftKey ? -1 : 1; break;
            case "ArrowRight":
              if (!e.shiftKey && input.selectionStart === input.selectionEnd && input.selectionEnd !== raw.length) return;
              col++; break;
            case "ArrowLeft":
              if (!e.shiftKey && input.selectionStart === input.selectionEnd && input.selectionStart !== 0) return;
              col--; break;
            case "Tab":
              col += e.shiftKey ? -1 : 1;
              if (col === width) { pos++; col = 0; }
              if (col < 0) { pos--; col = width - 1; }
              break;
            case "Delete":
              if (!multiple) return;
              e.preventDefault();
              update(rows.map((r, i) => range.indices.has(i) ? r.map((v, c) => c >= range.left && c <= range.right ? "" : v) : r));
              return;
            default: return;
          }
          if (pos < 0 || pos >= order.length || col < 0 || col >= width) return;
          e.preventDefault();
          setPage(Math.floor(pos / PAGE_LIMIT));
          select({ row: order[pos], col }, e.shiftKey && e.key.startsWith("Arrow"));
        }}
      >
        <div style={{ zoom: zoom / 100 }}>
          <table
            className="table-fixed border-separate border-spacing-0 text-left tabular-nums"
            style={{ width: 80 + Array.from({ length: width }, (_, i) => colWidth(i)).reduce((a, b) => a + b, 0) }}
          >
            <colgroup>
              <col style={{ width: 42 }} />
              {Array.from({ length: width }, (_, i) => <col key={i} style={{ width: colWidth(i) }} />)}
              <col style={{ width: 34 }} />
            </colgroup>
            <thead className="sticky top-0 z-20 bg-[var(--bg-secondary)]">
              <tr>
                <th className="border-r border-b border-[var(--border-subtle)] px-2 text-center text-[10px] text-[var(--text-muted)]">#</th>
                {Array.from({ length: width }, (_, col) => (
                  <th
                    key={col}
                    className={`relative border-r border-b border-[var(--border-subtle)] ${col >= range.left && col <= range.right ? "bg-[#217346]/12 text-[#217346]" : ""}`}
                  >
                    <button
                      type="button"
                      className="flex w-full cursor-pointer items-center justify-center gap-1 py-1.5 text-[11px] font-semibold"
                      onClick={() => {
                        setPage(0);
                        setSort(sort?.col !== col ? { col, dir: "asc" } : sort.dir === "asc" ? { col, dir: "desc" } : null);
                      }}
                    >
                      {colIndexToLetter(col)}
                      {sort?.col === col && (sort.dir === "asc" ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
                    </button>
                    {excel && (
                      <span
                        className="absolute inset-y-0 right-0 w-1.5 cursor-col-resize touch-none hover:bg-[#217346]"
                        title={t.officeResize}
                        onDoubleClick={() => fitCol(col)}
                        onPointerDown={e => {
                          const handle = e.currentTarget;
                          const start = e.clientX, size = colWidth(col);
                          handle.setPointerCapture(e.pointerId);
                          handle.onpointermove = ev => { handle.style.transform = `translateX(${ev.clientX - start}px)`; };
                          handle.onlostpointercapture = () => { handle.style.transform = ""; handle.onpointermove = null; };
                          handle.onpointerup = ev => { if (ev.clientX !== start) resizeCol(col, size + ev.clientX - start); };
                        }}
                      />
                    )}
                  </th>
                ))}
                <th className="border-b border-[var(--border-subtle)]" />
              </tr>
            </thead>
            <tbody>
              {order.slice(offset, offset + PAGE_LIMIT).map(row => (
                <tr
                  key={row}
                  style={{ height: rowHeight(row) }}
                  className={row < freezeRowCount ? "sticky z-10 bg-[var(--bg-primary)]" : ""}
                >
                  <th
                    className={`sticky left-0 z-10 border-r border-b border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-1 text-center text-[10px] font-normal ${
                      range.indices.has(row) ? "bg-[#217346]/12 font-semibold text-[#217346]" : "text-[var(--text-muted)]"
                    }`}
                  >
                    {row + 1}
                    {excel && (
                      <span
                        className="absolute inset-x-0 bottom-0 h-1 cursor-row-resize hover:bg-[#217346]"
                        onPointerDown={e => {
                          const startY = e.clientY, startH = rowHeight(row);
                          const move = (ev: PointerEvent) => resizeRow(row, startH + ev.clientY - startY);
                          const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); };
                          window.addEventListener("pointermove", move);
                          window.addEventListener("pointerup", up);
                        }}
                      />
                    )}
                  </th>
                  {Array.from({ length: width }, (_, col) => {
                    const keyRC = `${row}:${col}`;
                    if (mergeMaps.covered.has(keyRC)) return null;
                    const span = mergeMaps.masters.get(keyRC);
                    const cell = { row, col };
                    const cellAddr = address(cell);
                    const focus = row === point.row && col === point.col;
                    const marked = range.indices.has(row) && col >= range.left && col <= range.right;
                    const isBottomRight = row === bottomRow && col === range.right;
                    const style = sheet.styles?.[cellAddr];
                    const validation = sheet.validations?.[cellAddr];
                    const value = showFormulas ? String(rows[row]?.[col] ?? "") : read(row, col);
                    const display = showFormulas ? value : formatCell(value, style?.format, locale, style?.digits);
                    const rule = style?.rule;
                    const hit = rule && value.trim() && Number.isFinite(+value) &&
                      (rule.op === "gt" ? +value > rule.threshold : rule.op === "lt" ? +value < rule.threshold : +value === rule.threshold);
                    const fill = hit ? rule.fill : style?.fill;
                    const refHit = formulaRefs.find(r => row >= r.top && row <= r.bottom && col >= r.left && col <= r.right);
                    const numVal = Number(read(row, col));
                    const barPct = style?.dataBar && Number.isFinite(numVal) && numVal > 0 && (colMax.get(col) ?? 0) > 0
                      ? Math.min(100, Math.round((numVal / colMax.get(col)!) * 100))
                      : 0;

                    return (
                      <td
                        key={col}
                        colSpan={span?.colSpan}
                        rowSpan={span?.rowSpan}
                        data-row={row}
                        data-col={col}
                        data-address={cellAddr}
                        style={{
                          backgroundColor: fill,
                          color: style?.color ?? (fill ? "#1e293b" : undefined),
                          fontFamily: style?.font,
                          verticalAlign: style?.vertical,
                          fontSize: style?.size ? `${style.size}pt` : undefined,
                          textDecoration: style?.underline ? "underline" : undefined,
                          fontWeight: style?.bold ? 700 : 400,
                          fontStyle: style?.italic ? "italic" : undefined,
                          textAlign: style?.align ?? (typeof rows[row]?.[col] === "number" ? "right" : "left"),
                          ...borderCss(style),
                          boxShadow: refHit
                            ? `inset 0 0 0 2px ${refHit.color}`
                            : marked
                            ? "inset 0 0 0 100vmax rgba(33, 115, 70, 0.11)"
                            : undefined,
                        }}
                        onMouseDown={e => {
                          if (e.button || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
                          e.preventDefault();
                          drag.current = e.shiftKey ? point : cell;
                          if (!e.shiftKey) setSelected(cell);
                          setEnd(cell);
                        }}
                        onMouseEnter={e => {
                          if (e.buttons !== 1) return;
                          if (drag.current) setEnd(cell);
                          if (fillDrag.current) setEnd(cell);
                        }}
                        onMouseUp={() => {
                          if (fillDrag.current) {
                            fillDrag.current = null;
                            if (range.indices.size > 1) patch(changeRange(sheet, range.indices, range.left, range.right, "fill"));
                            else if (range.left !== range.right) patch(fillRight(sheet, range.indices, range.left, range.right));
                          }
                          if (drag.current) {
                            drag.current = null;
                            const input = grid.current?.querySelector<HTMLInputElement>("input[data-cell]");
                            input?.focus({ preventScroll: true });
                            input?.select();
                          }
                        }}
                        className={`relative max-w-60 p-0 ${showGridlines ? "border-r border-b border-[var(--border-subtle)]" : ""} ${
                          col < freezeColCount ? "sticky left-[42px] z-10 bg-[var(--bg-primary)]" : ""
                        } ${focus ? "outline-2 -outline-offset-2 outline-[#217346]" : ""}`}
                        onClick={e => { if (e.detail === 0) select(cell, e.shiftKey); }}
                      >
                        {barPct > 0 && (
                          <div
                            className="pointer-events-none absolute inset-y-0.5 left-0.5 rounded-xs opacity-25"
                            style={{ width: `${barPct}%`, backgroundColor: style?.dataBar }}
                          />
                        )}
                        {visuals.objects.get(cellAddr)}
                        {focus && validation ? (
                          <select
                            data-cell={cellAddr}
                            aria-label={cellAddr}
                            className="w-full bg-[var(--bg-primary)] px-1.5 py-1 text-[inherit] outline-none"
                            value={raw}
                            onChange={e => writeCell(row, col, e.target.value)}
                          >
                            <option value="">—</option>
                            {validation.values.map(v => <option key={v} value={v}>{v}</option>)}
                          </select>
                        ) : focus ? (
                          <input
                            data-cell={cellAddr}
                            aria-label={cellAddr}
                            className="relative z-10 w-full bg-transparent px-2 py-1 text-[inherit] outline-none"
                            style={{ textAlign: "inherit" }}
                            value={raw}
                            onChange={e => writeCell(row, col, e.target.value)}
                          />
                        ) : (
                          <div
                            className={`relative z-10 min-h-6 select-none px-2 py-1 ${style?.wrap ? "whitespace-pre-wrap break-words" : "truncate"}`}
                            title={String(rows[row]?.[col] ?? "")}
                          >
                            {display}
                          </div>
                        )}
                        {excel && isBottomRight && (
                          <span
                            title={vi ? "Kéo để điền tự động" : "Drag to auto-fill"}
                            onMouseDown={e => { e.stopPropagation(); e.preventDefault(); fillDrag.current = cell; }}
                            className="absolute -right-1 -bottom-1 z-20 size-2.5 cursor-crosshair border border-white bg-[#217346]"
                          />
                        )}
                      </td>
                    );
                  })}
                  <td className="border-b border-[var(--border-subtle)] text-center">
                    <Tool
                      title={t.studioRemoveRow}
                      disabled={sheet.rows.length <= 1 || row >= sheet.rows.length}
                      onClick={() => {
                        if (excel) restructure("row", row, -1);
                        else { patch(removeSheetRow(sheet, row)); setSelected(first); setEnd(first); }
                      }}
                    >
                      <Trash2 />
                    </Tool>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sheet Tabs Bar */}
      <div className="flex shrink-0 items-center gap-1 border-t border-[var(--border-subtle)] bg-[var(--bg-secondary)] px-2 py-1 text-xs">
        {excel && (
          <>
            {renaming !== null ? (
              <>
                <input
                  autoFocus
                  aria-label={t.officeRename}
                  className={fieldStyle + " max-w-32"}
                  value={renaming}
                  onChange={e => setRenaming(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === "Escape") { e.stopPropagation(); setRenaming(null); }
                    if (e.key === "Enter" && validSheetName(renaming, sheets, active)) {
                      commit(changeSheetName(sheets, active, renaming.trim()));
                      setRenaming(null);
                    }
                  }}
                />
                <Tool title={t.officeApply} disabled={!validSheetName(renaming, sheets, active)} onClick={() => { commit(changeSheetName(sheets, active, renaming.trim())); setRenaming(null); }}>
                  {t.officeApply}
                </Tool>
                <Tool title={t.studioClose} onClick={() => setRenaming(null)}>×</Tool>
              </>
            ) : (
              <div className="flex max-w-[65%] overflow-auto">
                {sheets.map((s, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-pressed={active === i}
                    className="shrink-0 cursor-pointer border-b-2 border-transparent px-3 py-1 text-xs aria-pressed:border-[#217346] aria-pressed:bg-[var(--bg-primary)] aria-pressed:font-semibold aria-pressed:text-[#217346]"
                    onClick={() => changeSheet(i)}
                    onDoubleClick={() => setRenaming(s.name)}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
            )}
            <Tool title={t.studioAddSheet} disabled={sheets.length >= 20} onClick={() => addSheet(false)}><Plus /></Tool>
            <Tool title={t.studioDuplicate} disabled={sheets.length >= 20} onClick={() => addSheet(true)}><Copy /></Tool>
            <Tool title={t.studioRemoveSheet} disabled={sheets.length < 2} onClick={() => { commit(changeSheetName(sheets, active)); changeSheet(Math.max(0, active - 1)); }}><Trash2 /></Tool>
          </>
        )}
        {lastPage > 0 && (
          <select className={fieldStyle + " ml-auto"} value={offset / PAGE_LIMIT} onChange={e => setPage(Number(e.target.value))}>
            {Array.from({ length: lastPage + 1 }, (_, i) => (
              <option key={i} value={i}>{i * PAGE_LIMIT + 1}–{Math.min(order.length, (i + 1) * PAGE_LIMIT)}</option>
            ))}
          </select>
        )}
      </div>

      {/* MS Excel Status Bar */}
      <OfficeStatusBar
        brand="excel"
        left={
          <span className="font-medium text-[var(--text-secondary)]">
            {vi ? "Sẵn sàng" : "Ready"} · {sheet.rows.length} × {width}
          </span>
        }
        right={
          rangeStats && multiple ? (
            <div className="flex items-center gap-3 font-mono text-[11px]">
              <span>SUM: <strong>{rangeStats.sum.toLocaleString(locale)}</strong></span>
              <span>AVG: <strong>{rangeStats.avg.toLocaleString(locale, { maximumFractionDigits: 2 })}</strong></span>
              <span>COUNT: <strong>{rangeStats.count}</strong></span>
              <span>MIN: {rangeStats.min.toLocaleString(locale)}</span>
              <span>MAX: {rangeStats.max.toLocaleString(locale)}</span>
            </div>
          ) : raw.startsWith("=") ? (
            <span className="font-mono text-[11px]">= {read(point.row, point.col)}</span>
          ) : null
        }
        zoom={zoom}
        minZoom={60}
        maxZoom={150}
        onZoomChange={setZoom}
      />

      <OfficeContextMenu open={ctxMenu.open} x={ctxMenu.x} y={ctxMenu.y} items={contextItems} onClose={() => setCtxMenu(c => ({ ...c, open: false }))} />

      <SheetFindModal
        open={findOpen}
        locale={locale}
        onClose={() => setFindOpen(false)}
        onReplaceAll={(find, replace, matchCase) => {
          let replaced = 0;
          const needle = matchCase ? find : find.toLowerCase();
          const nextRows = sheet.rows.map(r =>
            r.map(v => {
              const s = String(v ?? "");
              const hay = matchCase ? s : s.toLowerCase();
              if (!hay.includes(needle)) return v;
              replaced++;
              const re = new RegExp(find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), matchCase ? "g" : "gi");
              return spreadsheetValue(s.replace(re, replace));
            })
          );
          if (replaced > 0) update(nextRows);
          return replaced;
        }}
      />

      <SheetValidationModal
        open={valOpen}
        locale={locale}
        initialValues={sheet.validations?.[address(point)]?.values}
        onClose={() => setValOpen(false)}
        onApply={values => {
          const nextVals = { ...sheet.validations };
          for (const r of range.indices) {
            for (let c = range.left; c <= range.right; c++) {
              const key = colIndexToLetter(c) + (r + 1);
              if (values) nextVals[key] = { type: "list", values };
              else delete nextVals[key];
            }
          }
          patch({ ...sheet, validations: Object.keys(nextVals).length ? nextVals : undefined });
        }}
      />
    </div>
  );
}
