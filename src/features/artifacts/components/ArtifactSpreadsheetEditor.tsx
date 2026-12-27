"use client";

import { useMemo, useRef, useState } from "react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { visibleSpreadsheetRows } from "../spreadsheet-rows";
import { colIndexToLetter, spreadsheetReader } from "../formula";
import { parseWorkbookFromCode } from "../structured-types";
import { sheetRange, type SheetPoint } from "../sheet-range";
import { buildMergeMaps, toggleMergeRange } from "../sheet-merges";
import { changeRange } from "../sheet-tools";
import { useSheetGraphics } from "./SheetGraphics";
import { ArtifactSheetRibbon } from "./ArtifactSheetRibbon";
import { extractFormulaRefs, SheetFormulaBar } from "./SheetFormulaBar";
import { computeSheetColMax, computeSheetRangeStats } from "./SheetGridCell";
import { SheetBottomBar, SheetOverlays } from "./SheetBottomBar";
import { useOfficeHistory } from "./office-ui/useOfficeHistory";
import {
  SheetGridViewport,
  cellAddress,
  computeFreezePatch,
  useSpreadsheetActions,
} from "./ArtifactSpreadsheetEditorParts";

interface Props {
  title: string;
  kind: "xlsx" | "csv";
  delimiter?: string;
  code: string;
  locale: Locale;
  onChangeCode: (code: string) => void;
}

const first: SheetPoint = { row: 0, col: 0 };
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

  const patchFromHook = (next: typeof sheet): void =>
    actions.patch(next);
  const visuals = useSheetGraphics(sheet, locale, point, range, read, patchFromHook, 6_000_000 - code.length, !!(sort || query.trim()));

  const actions = useSpreadsheetActions({
    title,
    kind,
    delimiter,
    code,
    excel,
    sheets,
    active,
    sheet,
    rows,
    point,
    rangeValues: range.values,
    pageLimit: PAGE_LIMIT,
    t,
    gridRef: grid,
    history,
    onChangeCode,
    setError,
    setBusy,
    setQuery,
    setSort,
    setPage,
    setSelected,
    setEnd,
    setRenaming,
    setIndex,
    resetVisuals: visuals.reset,
  });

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
          address={cellAddress(point)}
          canUndo={history.canUndo}
          canRedo={history.canRedo}
          showFormulas={showFormulas}
          showGridlines={showGridlines}
          busyExport={busy}
          isMerged={isRangeMerged}
          query={query}
          visualTools={visuals.tools}
          onQueryChange={q => { setQuery(q); setPage(0); setSelected(first); setEnd(first); }}
          onUndo={actions.handleUndo}
          onRedo={actions.handleRedo}
          onOpenFind={() => setFindOpen(true)}
          onOpenValidation={() => setValOpen(true)}
          onToggleMerge={() => actions.patch({ ...sheet, merges: toggleMergeRange(sheet.merges, topRow, bottomRow, range.left, range.right) })}
          onToggleShowFormulas={() => setShowFormulas(v => !v)}
          onToggleGridlines={() => setShowGridlines(v => !v)}
          onInsertFunction={fn => {
            const col = colIndexToLetter(point.col);
            actions.writeCell(point.row, point.col, `=${fn}(${point.row ? `${col}1:${col}${point.row}` : ""})`);
          }}
          onFreezeMode={mode => actions.patch(computeFreezePatch(mode, point, sheet))}
          onSortCol={dir => { setPage(0); setSort({ col: point.col, dir }); }}
          onAddRow={() => {
            actions.update([...sheet.rows, Array(width).fill("")]);
            setQuery(""); setSort(null); setPage(Math.floor(sheet.rows.length / PAGE_LIMIT));
            actions.select({ row: sheet.rows.length, col: 0 });
          }}
          onAddCol={() => actions.update(sheet.rows.map(r => [...r, ...Array(width - r.length + 1).fill("")]))}
          onRestructure={(axis, delta) => actions.restructure(axis, axis === "row" ? point.row : point.col, delta)}
          onCopy={actions.copy}
          onExport={actions.download}
          onFit={() => actions.fitCol(point.col)}
          onSheet={actions.patch}
        />
      )}

      <SheetFormulaBar
        addressLabel={multiple ? `${cellAddress(point)}:${cellAddress(edge)}` : cellAddress(point)}
        raw={raw}
        locale={locale}
        onChange={val => actions.writeCell(point.row, point.col, val)}
        onCommit={() => actions.select({ row: Math.min(order.length - 1, point.row + 1), col: point.col })}
        onJump={(s, e) => {
          setSelected({ row: Math.min(rows.length - 1, s.row), col: Math.min(width - 1, s.col) });
          setEnd({ row: Math.min(rows.length - 1, (e ?? s).row), col: Math.min(width - 1, (e ?? s).col) });
        }}
        onFocusFormula={setFormulaFocused}
      />

      {error && <p className="bg-red-500/10 px-3 py-1 text-red-500" role="alert">{error}</p>}

      <SheetGridViewport
        gridRef={grid}
        dragRef={drag}
        fillDragRef={fillDrag}
        zoom={zoom}
        excel={excel}
        vi={vi}
        locale={locale}
        t={t}
        sheet={sheet}
        rows={rows}
        width={width}
        order={order}
        offset={offset}
        pageLimit={PAGE_LIMIT}
        point={point}
        edge={edge}
        raw={raw}
        multiple={multiple}
        rangeIndices={range.indices}
        rangeLeft={range.left}
        rangeRight={range.right}
        rangeValues={range.values}
        bottomRow={bottomRow}
        freezeRowCount={freezeRowCount}
        freezeColCount={freezeColCount}
        sort={sort}
        showFormulas={showFormulas}
        showGridlines={showGridlines}
        mergeMaps={mergeMaps}
        formulaRefs={formulaRefs}
        colMax={colMax}
        visualObjects={visuals.objects}
        colWidth={colWidth}
        rowHeight={rowHeight}
        read={read}
        onSetCtxMenu={setCtxMenu}
        onSetError={setError}
        onUpdate={actions.update}
        onPatch={actions.patch}
        onRestructure={actions.restructure}
        onUndo={actions.handleUndo}
        onRedo={actions.handleRedo}
        onOpenFind={() => setFindOpen(true)}
        onToggleFormulas={() => setShowFormulas(v => !v)}
        onSetSelected={setSelected}
        onSetEnd={setEnd}
        onSetPage={setPage}
        onSetSort={setSort}
        onSelect={actions.select}
        onFitCol={actions.fitCol}
        onResizeCol={actions.resizeCol}
        onResizeRow={actions.resizeRow}
        onWriteCell={actions.writeCell}
      />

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
        onCommit={actions.commit}
        onChangeSheet={actions.changeSheet}
        onAddSheet={actions.addSheet}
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
        onCopy={actions.copy}
        onClearFormatting={() => actions.patch(changeRange(sheet, range.indices, range.left, range.right, "clear"))}
        onRestructure={actions.restructure}
        onToggleMerge={() => actions.patch({ ...sheet, merges: toggleMergeRange(sheet.merges, topRow, bottomRow, range.left, range.right) })}
        onUpdateRows={actions.update}
        onPatchSheet={actions.patch}
      />
    </div>
  );
}
