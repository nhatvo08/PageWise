import { colIndexToLetter, parseCellRef } from "./formula";
import type { SpreadsheetCellValue, SpreadsheetSheetData as Sheet } from "./structured-types";

type Axis="row"|"col";
type Delta=1|-1;

function moveIndex(v:number, at:number, delta:Delta) {
  return v<at ? v : v===at && delta===-1 ? -1 : v+delta;
}

// A structural edit moves absolute references too. A range shrinks only when
// the removed row/column intersects it and it still has surviving cells.
function adjust(ref:string, axis:Axis, at:number, delta:Delta) {
  const parts=ref.split(":");
  const cells=parts.map(p=>parseCellRef(p)!);
  if (cells.some(c=>!c)) return "#REF!";
  const values=cells.map(c=>c[axis]);
  const shifted=values.map((v,i)=>{
    const next=moveIndex(v,at,delta);
    if (next!==-1 || values.length===1 || values[0]===values[1]) return next;
    return values[1-i]>at ? at : at-1;
  });
  if (shifted.includes(-1)) return "#REF!";
  return parts.map((part,i)=>{
    const cell={...cells[i],[axis]:shifted[i]};
    return (part.startsWith("$") ? "$" : "")+colIndexToLetter(cell.col)+
      (/\$\d+$/.test(part) ? "$" : "")+(cell.row+1);
  }).join(":");
}

const refs=/"(?:[^"]|"")*"|(?<![\p{L}\p{N}_.])(?:(('(?:[^']|'')*'|[\p{L}_][\p{L}\p{N}_.]*)!))?(\$?[a-z]{1,3}\$?[1-9]\d*(?::\$?[a-z]{1,3}\$?[1-9]\d*)?)(?![\p{L}\p{N}_.!(])/giu;

export function editSheetStructure(sheets:Sheet[], index:number, axis:Axis, at:number, delta:Delta):Sheet[] {
  const target=sheets[index].name.toLowerCase();
  return sheets.map((sheet,i)=>{
    function rewrite(value:SpreadsheetCellValue) {
      if (typeof value!=="string" || !value.startsWith("=")) return value;
      return value.replace(refs,(full,prefix,name,ref)=>{
        if (!ref) return full;
        const owner=name ? name.replace(/^'|'$/g,"").replaceAll("''","'").toLowerCase() : sheet.name.toLowerCase();
        if (target!==owner) return full;
        const next=adjust(ref,axis,at,delta);
        return next==="#REF!" ? next : (prefix ?? "")+next;
      });
    }
    const rows=sheet.rows.map(row=>row.map(rewrite));
    if (i!==index) return {...sheet,rows};
    if (axis==="row") {
      if (delta===1) {
        while (rows.length<at) rows.push([]);
        rows.splice(at,0,[]);
      } else rows.splice(at,1);
    } else {
      for (const row of rows) {
        if (delta===1) {
          while (row.length<at) row.push("");
          row.splice(at,0,"");
        } else row.splice(at,1);
      }
    }
    const styles:NonNullable<Sheet["styles"]>={};
    for (const [key,style] of Object.entries(sheet.styles ?? {})) {
      const next=adjust(key,axis,at,delta);
      const ref=parseCellRef(next);
      if (ref && ref.row<10000 && ref.col<100) styles[next]=style;
    }
    const widths:NonNullable<Sheet["widths"]>={};
    for (const [key,width] of Object.entries(sheet.widths ?? {})) {
      const next=axis==="row" ? +key : moveIndex(+key,at,delta);
      if (next>=0 && next<100) widths[next]=width;
    }
    const graphics=sheet.graphics?.map(box=>{
      const k=axis==="row" ? "y" : "x";
      const position=Math.max(0,moveIndex(box[k],at,delta));
      const g=box.graphic;
      if (g.kind==="image" || !g.range) return {...box,[k]:position};
      const range=adjust(g.range,axis,at,delta);
      return {...box,[k]:position,graphic:{...g,range:range==="#REF!" ? undefined : range}};
    });
    return {...sheet,graphics,rows:rows.length ? rows : [[]],styles,widths};
  });
}
