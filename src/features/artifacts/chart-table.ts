import { parseCsvRows } from "./parser";

// Parse the entire table before replacing anything. Blank numeric cells
// are missing data, so turning them into zero would misrepresent the source.
export function readChartTable(source:string) {
  const delimiter = source.includes("\t") ? "\t" : ",";
  const [header,...rows] = parseCsvRows(source,102,delimiter);
  if (!header || header.length<2 || header.length>9 || !rows.length || rows.length>100 ||
      header.slice(1).some(name=>!name) ||
      rows.some(row=>row.length!==header.length || !row[0] ||
        row.slice(1).some(v=>!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v) || Math.abs(Number(v))>1e15))) return null;
  return {
    labels:rows.map(row=>row[0]),
    columns:header.slice(1).map((name,j)=>({name,values:rows.map(row=>Number(row[j+1]))})),
  };
}
