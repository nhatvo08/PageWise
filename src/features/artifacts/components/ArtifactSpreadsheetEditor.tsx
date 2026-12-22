"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import { translations, type Locale } from "@/lib/i18n/translations";
import { visibleSpreadsheetRows } from "../spreadsheet-rows";
import { exportArtifactBinaryApi } from "../api";
import { colIndexToLetter, spreadsheetReader } from "../formula";
import { parseWorkbookFromCode, serializeSheetToCsv, type SpreadsheetSheetData } from "../structured-types";
import { pasteSheetCells, spreadsheetValue, sheetRange, type SheetPoint } from "../sheet-range";
import { useSheetGraphics } from "./SheetGraphics";
import { ArtifactSheetRibbon } from "./ArtifactSheetRibbon";
import { editSheetStructure } from "../sheet-structure";
import { changeRange, changeSheetName, fillRight, formatCell, removeSheetRow, validSheetName } from "../sheet-tools";
import { Tool, ToolRow, fieldStyle } from "./ArtifactControls";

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
const limit = 250;

export function ArtifactSpreadsheetEditor({ title, kind, delimiter = ",", code, locale, onChangeCode }: Props) {
  const t = translations[locale];
  const { sheets } = useMemo(() => parseWorkbookFromCode(code, kind, title.slice(0, 31), delimiter), [code, kind, title, delimiter]);
  const [index, setIndex] = useState(0);
  const [selected, setSelected] = useState(first);
  const [end, setEnd] = useState(first);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ col: number; dir: "asc" | "desc" } | null>(null);
  const [page, setPage] = useState(0);
  const [error, setError] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const drag = useRef<SheetPoint | null>(null);
  const [busy, setBusy] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const active = Math.min(index, sheets.length - 1);
  const sheet = sheets[active];
  const excel = kind === "xlsx";
  const minRows=Math.min(10000,Math.max(24,...(sheet.graphics ?? []).map(b=>b.y+1)));
  const rows = useMemo(() => !excel || sheet.rows.length >= minRows ? sheet.rows :
    [...sheet.rows, ...Array.from({length:minRows-sheet.rows.length}, () => [])], [sheet,excel,minRows]);
  const width = rows.reduce((max, row) => Math.max(max, row.length), excel ? Math.min(100,Math.max(8,...(sheet.graphics ?? []).map(b=>b.x+1))) : 1);
  const colWidth = (i: number) => sheet.widths?.[i] ?? 112;
  const read = useMemo(() => spreadsheetReader(rows,sheets,active),[rows,sheets,active]);
  const order = useMemo(() => visibleSpreadsheetRows(rows, query, sort,read), [rows, query, sort,read]);
  const lastPage = Math.max(0, Math.ceil(order.length / limit) - 1);
  const offset = Math.min(page, lastPage) * limit;
  const point = order.includes(selected.row) && selected.col < width ? selected : first;
  const edge = order.includes(end.row) && end.col < width ? end : point;
  const range = sheetRange(rows, order, point, edge,read);
  const multiple = range.indices.size > 1 || range.left !== range.right;
  function patch(next: SpreadsheetSheetData) {
    commit(sheets.map((s,i) => i === active ? next : s));
  }

  const visuals=useSheetGraphics(sheet,locale,point,range,read,patch,6000000-code.length,!!(sort || query.trim()));
  function restructure(axis:"row"|"col",at:number,delta:1|-1) {
    commit(editSheetStructure(sheets,active,axis,at,delta));
    setQuery(""); setSort(null); setPage(Math.floor(point.row/limit));
    setSelected(point); setEnd(point);
  }

  function resize(col: number, w: number) {
    patch({...sheet,widths: {...sheet.widths, [col]: Math.min(600, Math.max(48,Math.round(w))) }});
  }

  function fit(i: number) {
    const max = rows.reduce((n,r) => Math.max(n,String(r[i] ?? "").length), 5);
    resize(i, max*8+28);
  }

  const raw = String(rows[point.row]?.[point.col] ?? "");

  function commit(next: SpreadsheetSheetData[]) {
    setError("");
    onChangeCode(kind === "csv" ? serializeSheetToCsv(next[0].rows, delimiter) : JSON.stringify({ sheets: next }, null, 2));
  }

  function update(next: SpreadsheetSheetData["rows"]) {
    while (excel && next.length > sheet.rows.length && !next[next.length-1].length) next.pop();
    patch({ ...sheet, rows: next });
  }

  function write(value: string) {
    const next = [...rows];
    const cells = [...(next[point.row] ?? [])];
    while (cells.length < point.col) cells.push("");
    cells[point.col] = kind === "xlsx" ? spreadsheetValue(value) : value;
    next[point.row] = cells;
    update(next);
  }

  function select(cell: SheetPoint, extend = false) {
    if (!extend) setSelected(cell);
    setEnd(cell);
    requestAnimationFrame(() => {
      const node = grid.current?.querySelector<HTMLInputElement>("input[data-cell]");
      node?.focus({ preventScroll: true });
      node?.select();
      grid.current?.querySelector('[data-address="' + address(cell) + '"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  }

  function changeSheet(i: number) {
    visuals.reset();
    setRenaming(null);
    setIndex(i);
    setSelected(first);
    setEnd(first);
    setSort(null);
    setPage(0);
    setQuery("");
  }

  function addSheet(duplicate: boolean) {
    let n = sheets.length + 1;
    while (sheets.some(s => s.name.toLowerCase() === "sheet" + n)) n++;
    commit([...sheets, { ...(duplicate ? sheet : {}), name: "Sheet" + n, rows: duplicate ? sheet.rows : [["", "", ""], ["", "", ""]] }]);
    changeSheet(sheets.length);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(serializeSheetToCsv(range.values, "\t"));
    } catch {
      setError(t.studioCopyError);
    }
  }

  async function download(format: "xlsx" | "csv") {
    setBusy(true);
    setError("");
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
    } catch {
      setError(t.studioDownloadError);
    } finally { setBusy(false); }
  }

  return <div className="flex h-full flex-col overflow-hidden text-xs">
    <div className="max-h-[42%] shrink-0 overflow-auto">
    <ToolRow>
      <input type="search" className={fieldStyle + " w-28 min-w-24 flex-1"} placeholder={t.studioFilter}
        value={query} onChange={e => { setQuery(e.target.value); setPage(0); setSelected(first); setEnd(first); }}/>
      <Tool title={t.studioAddRow} disabled={excel && sheet.rows.length >= 10000} onClick={() => {
        update([...sheet.rows, Array(width).fill("")]);
        setQuery(""); setSort(null); setPage(Math.floor(sheet.rows.length / limit));
        select({ row: sheet.rows.length, col: 0 });
      }}><Plus/>{t.studioRow}</Tool>
      <Tool title={t.studioCol} disabled={excel && width >= 100} onClick={() => update(sheet.rows.map(r => [...r, ...Array(width - r.length + 1).fill("")]))}>
        <Plus/>{t.studioCol}
      </Tool>
      {excel && <select className={fieldStyle+" max-w-32"} aria-label={t.officeStructure} value="" onChange={e=>{
        const action=e.target.value;
        if (action==="row") restructure("row",point.row,1);
        if (action==="col") restructure("col",point.col,1);
        if (action==="remove") restructure("col",point.col,-1);
      }}>
        <option value="" disabled>{t.officeStructure}</option>
        <option value="row" disabled={sheet.rows.length>=10000}>{t.officeInsertAbove}</option>
        <option value="col" disabled={width>=100}>{t.officeInsertLeft}</option>
        <option value="remove">{t.officeDeleteColumn}</option>
      </select>}
      {excel && visuals.tools}
      <Tool title={t.studioCopyRange} onClick={copy}><Copy/></Tool>
      <Tool title="XLSX" disabled={busy} onClick={() => download("xlsx")}>.xlsx</Tool>
      <Tool title="CSV" disabled={busy} onClick={() => download("csv")}>.csv</Tool>
    </ToolRow>
    {excel && <ArtifactSheetRibbon sheet={sheet} range={range} locale={locale} address={address(point)}
      onFit={() => fit(point.col)} onSheet={patch}/>}
    <ToolRow>
      <span className="px-2 font-mono text-[var(--accent)]">{address(point)}{multiple && "–" + address(edge)}</span>
      <select className={fieldStyle+" max-w-20"} value="" aria-label={t.officeFormula} onChange={e => {
        const col = colIndexToLetter(point.col);
        const fn=e.target.value;
        const needsArgs=["IF","IFERROR","VLOOKUP","ROUND"].includes(fn);
        const input=grid.current?.querySelector<HTMLInputElement>("input[data-cell]");
        const value="="+fn+"("+(point.row && !needsArgs ? col+"1:"+col+point.row : "")+
          (["COUNTIF","SUMIF","AVERAGEIF"].includes(fn) && point.row ? "," : "")+")";
        write(value);
        requestAnimationFrame(()=>{input?.focus(); input?.setSelectionRange(value.length-1,value.length-1);});
      }}>
        <option value="" disabled>ƒx</option>
        {["SUM","AVERAGE","MIN","MAX","COUNT","COUNTA","MEDIAN","PRODUCT","IF","IFERROR","COUNTIF","SUMIF","AVERAGEIF","VLOOKUP","AND","OR","CONCATENATE","ROUND"].map(fn => <option key={fn}>{fn}</option>)}
      </select>
      <input className={fieldStyle + " flex-1 font-mono"} value={raw} placeholder="=SUM(B2:B10)"
        onChange={e => write(e.target.value)} onKeyDown={e => { if (e.key === "Enter") select(point); }}/>
    </ToolRow>
    </div>
    {error && <p className="px-3 text-[var(--danger)]" role="alert">{error}</p>}
    <div ref={grid} className="min-h-0 flex-1 overflow-auto bg-[var(--bg-primary)]"
      onPaste={e => {
        const text = e.clipboardData.getData("text/plain");
        if (!/[\n\r\t]/.test(text)) return;
        e.preventDefault();
        const next = pasteSheetCells(rows, point, text, order, kind === "xlsx");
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
        if (excel && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "r" && range.left!==range.right) {
          e.preventDefault(); patch(fillRight(sheet,range.indices,range.left,range.right)); return;
        }
        if (excel && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
          e.preventDefault();
          if (range.indices.size > 1) patch(changeRange(sheet,range.indices,range.left,range.right,"fill"));
          return;
        }
        if (e.nativeEvent.isComposing || e.altKey || e.metaKey || e.ctrlKey) return;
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
            update(rows.map((r,i) => range.indices.has(i) ? r.map((v,c) => c >= range.left && c <= range.right ? "" : v) : r));
            return;
          default: return;
        }
        if (pos < 0 || pos >= order.length || col < 0 || col >= width) return;
        e.preventDefault();
        setPage(Math.floor(pos / limit));
        select({ row: order[pos], col }, e.shiftKey && e.key.startsWith("Arrow"));
      }}>
      <table className="table-fixed border-separate border-spacing-0 text-left tabular-nums"
        style={{ width: 80 + Array.from({length:width},(_,i) => colWidth(i)).reduce((a,b)=>a+b,0) }}>
        <colgroup><col style={{width:42}}/>{Array.from({length:width},(_,i) => <col key={i} style={{width:colWidth(i)}}/>)}<col style={{width:38}}/></colgroup>
        <thead className="sticky top-0 z-20 bg-[var(--bg-secondary)]">
          <tr><th className="px-3">#</th>
            {Array.from({ length: width }, (_, col) => <th key={col} className="relative border-r border-[var(--border-subtle)]">
              <button type="button" className="flex w-full cursor-pointer items-center justify-center gap-1 p-2 text-[11px]"
                onClick={() => { setPage(0); setSort(sort?.col !== col ? { col, dir: "asc" } : sort.dir === "asc" ? { col, dir: "desc" } : null); }}>
                {colIndexToLetter(col)}{sort?.col === col && (sort.dir === "asc" ? <ArrowUp size={12}/> : <ArrowDown size={12}/>)}
              </button>
              {excel && <span className="absolute inset-y-0 right-0 w-1.5 cursor-col-resize touch-none hover:bg-[var(--accent)]"
                title={t.officeResize} onDoubleClick={() => fit(col)}
                onPointerDown={e => {
                  const handle = e.currentTarget;
                  const start = e.clientX, size = colWidth(col);
                  handle.setPointerCapture(e.pointerId);
                  handle.onpointermove = ev => { handle.style.transform = "translateX("+(ev.clientX-start)+"px)"; };
                  handle.onlostpointercapture = () => { handle.style.transform = ""; handle.onpointermove = null; };
                  handle.onpointerup = ev => { if (ev.clientX !== start) resize(col,size+ev.clientX-start); };
                }}/>}
            </th>)}<th/>
          </tr>
        </thead>
        <tbody>{order.slice(offset, offset + limit).map(row => <tr key={row} className={row === 0 && sheet.freeze ? "sticky top-8 z-10 bg-[var(--bg-primary)]" : ""}>
          <th className="sticky left-0 z-10 bg-[var(--bg-secondary)] px-2 text-center text-[10px]">{row+1}</th>
          {Array.from({ length: width }, (_, col) => {
            const cell = { row, col };
            const focus = row === point.row && col === point.col;
            const marked = range.indices.has(row) && col >= range.left && col <= range.right;
            const style = sheet.styles?.[address(cell)];
            const value=read(row,col);
            const display = formatCell(value,style?.format,locale,style?.digits);
            const rule=style?.rule;
            const hit=rule && value.trim() && Number.isFinite(+value) && (rule.op==="gt" ? +value>rule.threshold :
              rule.op==="lt" ? +value<rule.threshold : +value===rule.threshold);
            const fill=hit ? rule.fill : style?.fill;
            return <td key={col} data-row={row} data-col={col}
              style={{ backgroundColor: fill, color: style?.color ?? (fill ? "#1e293b" : undefined),
                fontFamily: style?.font, verticalAlign:style?.vertical,
                fontSize: style?.size && style.size+"pt", textDecoration: style?.underline ? "underline":undefined,
                border: style?.border ? "1px solid #64748b":undefined,
                fontWeight: style?.bold ? 700 : 400, fontStyle: style?.italic ? "italic" : undefined,
                textAlign: style?.align ?? (typeof rows[row]?.[col] === "number" ? "right" : "left"),
                boxShadow: marked ? "inset 0 0 0 100vmax color-mix(in srgb, var(--accent) 12%, transparent)" : undefined }}
              onMouseDown={e => {
                if (e.button || e.target instanceof HTMLInputElement) return;
                e.preventDefault();
                drag.current = e.shiftKey ? point : cell;
                if (!e.shiftKey) setSelected(cell);
                setEnd(cell);
              }}
              onMouseEnter={e => { if (drag.current && e.buttons===1) setEnd(cell); }}
              onMouseUp={() => {
                if (drag.current) {
                  drag.current = null;
                  const input = grid.current?.querySelector<HTMLInputElement>("input[data-cell]");
                  input?.focus({preventScroll:true}); input?.select();
                }
              }} data-address={address(cell)}
              className={"relative max-w-56 border-r border-b border-[var(--border-subtle)] p-0 " + (marked ? "bg-[var(--accent-soft)] " : "") +
                (focus ? "outline-2 -outline-offset-2 outline-[var(--accent)]" : "")}
              onClick={e => { if (e.detail === 0) select(cell,e.shiftKey); }}>
              {visuals.objects.get(address(cell))}
              {focus ? <input data-cell={address(cell)} aria-label={address(cell)} className="w-full bg-transparent px-2 py-1.5 text-[inherit] outline-none" style={{textAlign:"inherit"}}
                value={raw} onChange={e => write(e.target.value)}/> :
                <div className={"min-h-7 select-none px-2 py-1.5 " + (style?.wrap ? "whitespace-pre-wrap break-words" : "truncate")} title={String(rows[row][col] ?? "")}>{display}</div>}
            </td>;
          })}
          <td><Tool title={t.studioRemoveRow} disabled={sheet.rows.length <= 1 || row >= sheet.rows.length} onClick={() => {
            if (excel) restructure("row",row,-1);
            else { patch(removeSheetRow(sheet,row)); setSelected(first); setEnd(first); }
          }}><Trash2/></Tool></td>
        </tr>)}</tbody>
      </table>
    </div>
    <ToolRow>
      {kind === "xlsx" && <>
        {renaming !== null ? <>
          <input autoFocus aria-label={t.officeRename} className={fieldStyle+" max-w-32"} value={renaming}
            onChange={e => setRenaming(e.target.value)} onKeyDown={e => {
              if (e.key==="Escape") { e.stopPropagation(); setRenaming(null); }
              if (e.key==="Enter" && validSheetName(renaming,sheets,active)) {
                commit(changeSheetName(sheets,active,renaming.trim())); setRenaming(null);
              }
            }}/>
          <Tool title={t.officeApply} disabled={!validSheetName(renaming,sheets,active)}
            onClick={() => { commit(changeSheetName(sheets,active,renaming.trim())); setRenaming(null); }}>{t.officeApply}</Tool>
          <Tool title={t.studioClose} onClick={() => setRenaming(null)}>×</Tool>
        </> : <>
          <div className="flex max-w-[55%] overflow-auto">
            {sheets.map((s,i) => <button key={i} type="button" aria-pressed={active===i}
              className="shrink-0 cursor-pointer border-b-2 border-transparent px-3 py-1.5 aria-pressed:border-emerald-600 aria-pressed:bg-[var(--bg-elevated)] aria-pressed:font-semibold"
              onClick={() => changeSheet(i)} onDoubleClick={() => setRenaming(s.name)}>{s.name}</button>)}
          </div>
          <Tool title={t.officeRename} onClick={() => setRenaming(sheet.name)}>{t.officeRename}</Tool>
        </>}
        <Tool title={t.studioAddSheet} disabled={sheets.length >= 20} onClick={() => addSheet(false)}><Plus/></Tool>
        <Tool title={t.studioDuplicate} disabled={sheets.length >= 20} onClick={() => addSheet(true)}><Copy/></Tool>
        <Tool title={t.studioRemoveSheet} disabled={sheets.length < 2} onClick={() => {
          commit(changeSheetName(sheets,active)); changeSheet(Math.max(0, active-1));
        }}><Trash2/></Tool>
      </>}
      {lastPage > 0 && <select className={fieldStyle} value={offset/limit} onChange={e => setPage(Number(e.target.value))}>
        {Array.from({ length: lastPage+1 }, (_,i) => <option key={i} value={i}>{i*limit+1}–{Math.min(order.length,(i+1)*limit)}</option>)}
      </select>}
      <span className="ml-auto text-[11px] text-[var(--text-secondary)]">{multiple ?
        "Σ " + range.sum.toLocaleString(locale) + " · " + t.studioAverage + " " + (range.count ? (range.sum/range.count).toLocaleString(locale) : "—") :
        raw.startsWith("=") ? read(point.row,point.col) : t.studioRangeHint}</span>
    </ToolRow>
  </div>;
}
