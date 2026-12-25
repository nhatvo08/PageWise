"use client";

import { useMemo, useRef, useState } from "react";
import { Trash2 } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { visibleSpreadsheetRows } from "../spreadsheet-rows";
import { colIndexToLetter, spreadsheetReader } from "../formula";
import { parseWorkbookFromCode, serializeSheetToCsv, type SpreadsheetSheetData } from "../structured-types";
import { pasteSheetCells, spreadsheetValue, sheetRange, type SheetPoint } from "../sheet-range";
import { buildMergeMaps, toggleMergeRange } from "../sheet-merges";
import { editSheetStructure } from "../sheet-structure";
import { changeRange, fillRight, removeSheetRow } from "../sheet-tools";
import { useSheetGraphics } from "./SheetGraphics";
import { ArtifactSheetRibbon } from "./ArtifactSheetRibbon";
import { extractFormulaRefs, SheetFormulaBar } from "./SheetFormulaBar";
import {
  SheetGridCell,
  SheetGridHeader,
  SheetRowHeader,
  computeSheetColMax,
  computeSheetRangeStats,
  handleSheetGridKeyDown,
} from "./SheetGridCell";
import { SheetBottomBar, SheetOverlays, exportSpreadsheetFile } from "./SheetBottomBar";
import { Tool } from "./ArtifactControls";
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

  const colMax = useMemo(() => computeSheetColMax(rows.length, width, read), [rows.length, width, read]);
  const rangeStats = useMemo(
    () => computeSheetRangeStats(range.indices, range.left, range.right, read),
    [range.indices, range.left, range.right, read],
  );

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
    try { await exportSpreadsheetFile(format, title.slice(0, 180), sheets, active); }
    catch { setError(t.studioDownloadError); }
    finally { setBusy(false); }
  }

  const isRangeMerged = (sheet.merges ?? []).includes(`${colIndexToLetter(range.left)}${topRow + 1}:${colIndexToLetter(range.right)}${bottomRow + 1}`);
  const freezeRowCount = sheet.freezeRow ?? (sheet.freeze ? 1 : 0);
  const freezeColCount = sheet.freezeCol ?? 0;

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
        onKeyDown={e =>
          handleSheetGridKeyDown(e, {
            excel,
            width,
            pageLimit: PAGE_LIMIT,
            point,
            edge,
            order,
            raw,
            multiple,
            rangeIndices: range.indices,
            rangeLeft: range.left,
            rangeRight: range.right,
            onUndo: handleUndo,
            onRedo: handleRedo,
            onOpenFind: () => setFindOpen(true),
            onToggleFormulas: () => setShowFormulas(v => !v),
            onFillRight: () => patch(fillRight(sheet, range.indices, range.left, range.right)),
            onFillDown: () => patch(changeRange(sheet, range.indices, range.left, range.right, "fill")),
            onClearSelection: () =>
              update(rows.map((r, i) => (range.indices.has(i) ? r.map((v, c) => (c >= range.left && c <= range.right ? "" : v)) : r))),
            onSetEnd: setEnd,
            onSetPage: setPage,
            onSelect: select,
          })
        }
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
            <SheetGridHeader
              width={width}
              locale={locale}
              excel={excel}
              rangeLeft={range.left}
              rangeRight={range.right}
              sort={sort}
              colWidth={colWidth}
              onToggleSort={col => {
                setPage(0);
                setSort(sort?.col !== col ? { col, dir: "asc" } : sort.dir === "asc" ? { col, dir: "desc" } : null);
              }}
              onFitCol={fitCol}
              onResizeCol={resizeCol}
            />
            <tbody>
              {order.slice(offset, offset + PAGE_LIMIT).map(row => (
                <tr
                  key={row}
                  style={{ height: rowHeight(row) }}
                  className={row < freezeRowCount ? "sticky z-10 bg-[var(--bg-primary)]" : ""}
                >
                  <SheetRowHeader
                    row={row}
                    active={range.indices.has(row)}
                    excel={excel}
                    height={rowHeight(row)}
                    onResizeRow={resizeRow}
                  />
                  {Array.from({ length: width }, (_, col) => {
                    const keyRC = `${row}:${col}`;
                    if (mergeMaps.covered.has(keyRC)) return null;
                    const span = mergeMaps.masters.get(keyRC);
                    const cell = { row, col };
                    const cellAddr = address(cell);
                    const style = sheet.styles?.[cellAddr];
                    const evaluated = read(row, col);
                    const refHit = formulaRefs.find(r => row >= r.top && row <= r.bottom && col >= r.left && col <= r.right);
                    const numVal = Number(evaluated);
                    const barPct = style?.dataBar && Number.isFinite(numVal) && numVal > 0 && (colMax.get(col) ?? 0) > 0
                      ? Math.min(100, Math.round((numVal / colMax.get(col)!) * 100))
                      : 0;

                    return (
                      <SheetGridCell
                        key={col}
                        row={row}
                        col={col}
                        cellAddr={cellAddr}
                        span={span}
                        focus={row === point.row && col === point.col}
                        marked={range.indices.has(row) && col >= range.left && col <= range.right}
                        isBottomRight={row === bottomRow && col === range.right}
                        style={style}
                        validation={sheet.validations?.[cellAddr]}
                        rawCell={rows[row]?.[col]}
                        rawFocused={raw}
                        evaluated={evaluated}
                        showFormulas={showFormulas}
                        showGridlines={showGridlines}
                        frozen={col < freezeColCount}
                        excel={excel}
                        vi={vi}
                        locale={locale}
                        refColor={refHit?.color}
                        barPct={barPct}
                        graphic={visuals.objects.get(cellAddr)}
                        onMouseDown={(e, c) => {
                          if (e.button || e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
                          e.preventDefault();
                          drag.current = e.shiftKey ? point : c;
                          if (!e.shiftKey) setSelected(c);
                          setEnd(c);
                        }}
                        onMouseEnter={(e, c) => {
                          if (e.buttons === 1 && (drag.current || fillDrag.current)) setEnd(c);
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
                        onClick={(e, c) => { if (e.detail === 0) select(c, e.shiftKey); }}
                        onWrite={writeCell}
                        onStartFillDrag={c => { fillDrag.current = c; }}
                      />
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

      <SheetBottomBar
        locale={locale}
        excel={excel}
        sheets={sheets}
        active={active}
        sheet={sheet}
        width={width}
        renaming={renaming}
        lastPage={lastPage}
        offset={offset}
        pageLimit={PAGE_LIMIT}
        orderLength={order.length}
        rangeStats={rangeStats}
        multiple={multiple}
        raw={raw}
        evaluated={read(point.row, point.col)}
        zoom={zoom}
        onSetRenaming={setRenaming}
        onCommit={commit}
        onChangeSheet={changeSheet}
        onAddSheet={addSheet}
        onSetPage={setPage}
        onZoomChange={setZoom}
      />

      <SheetOverlays
        locale={locale}
        sheet={sheet}
        point={point}
        rangeIndices={range.indices}
        rangeLeft={range.left}
        rangeRight={range.right}
        isRangeMerged={isRangeMerged}
        ctxMenu={ctxMenu}
        findOpen={findOpen}
        valOpen={valOpen}
        onCloseCtx={() => setCtxMenu(c => ({ ...c, open: false }))}
        onCloseFind={() => setFindOpen(false)}
        onCloseVal={() => setValOpen(false)}
        onCopy={copy}
        onClearFormatting={() => patch(changeRange(sheet, range.indices, range.left, range.right, "clear"))}
        onRestructure={restructure}
        onToggleMerge={() => patch({ ...sheet, merges: toggleMergeRange(sheet.merges, topRow, bottomRow, range.left, range.right) })}
        onUpdateRows={update}
        onPatchSheet={patch}
      />
    </div>
  );
}
