import fs from "fs";
import path from "path";
import Database from "better-sqlite3";
import * as XLSX from "@e965/xlsx";
import type { SandboxSqlSchemaTable, SandboxSqlTableResult } from "./schemas";
import {
  listSandboxFiles,
  resolveSandboxFileRecord,
  writeSandboxFileText,
  type SandboxScope,
} from "./workspace-fs-service";

const MAX_SQL_DATA_FILE_BYTES = 5 * 1024 * 1024;
const MAX_SQL_ROWS_IMPORTED = 20_000;
const MAX_SQL_ROWS_RETURNED = 500;
const MAX_SQL_STATEMENTS = 12;

function sanitizeIdentifier(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[^a-zA-Z0-9_]/g, "_")
    .replace(/^_+/, "")
    .replace(/_+/g, "_")
    .slice(0, 60);
  if (!cleaned) return fallback;
  return /^[0-9]/.test(cleaned) ? `t_${cleaned}` : cleaned;
}

function uniqueTableName(base: string, used: Set<string>): string {
  let candidate = base.toLowerCase();
  let idx = 2;
  while (used.has(candidate)) {
    candidate = `${base.toLowerCase()}_${idx++}`;
  }
  used.add(candidate);
  return candidate;
}

function parseDelimitedText(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" && text[i + 1] === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n" || ch === "\r") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

function coerceSqlCell(val: unknown): string | number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === "number") return Number.isFinite(val) ? val : null;
  if (typeof val === "boolean") return val ? 1 : 0;
  if (typeof val === "object") return JSON.stringify(val);
  const str = String(val).trim();
  if (!str) return null;
  if (/^-?\d+(?:\.\d+)?$/.test(str) && str.length <= 18) {
    const n = Number(str);
    if (Number.isFinite(n)) return n;
  }
  return str;
}

function inferColumnType(values: Array<string | number | null>): string {
  let hasReal = false;
  let hasInt = false;
  for (const v of values) {
    if (v === null) continue;
    if (typeof v === "string") return "TEXT";
    if (Number.isInteger(v)) hasInt = true;
    else hasReal = true;
  }
  if (hasReal) return "REAL";
  if (hasInt) return "INTEGER";
  return "TEXT";
}

function createTableFromMatrix(
  sqlite: Database.Database,
  tableName: string,
  headersRaw: string[],
  dataRows: Array<Array<unknown>>,
  sourceFile: string
): SandboxSqlSchemaTable {
  const usedCols = new Set<string>();
  const columns = headersRaw.map((h, i) => {
    let col = sanitizeIdentifier(h, `col_${i + 1}`);
    let k = 2;
    while (usedCols.has(col.toLowerCase())) {
      col = `${col}_${k++}`;
    }
    usedCols.add(col.toLowerCase());
    return col;
  });

  const limited = dataRows.slice(0, MAX_SQL_ROWS_IMPORTED);
  const coercedRows = limited.map((row) =>
    columns.map((_, idx) => coerceSqlCell(row[idx]))
  );
  const colDefs = columns.map((name, idx) => {
    const sample = coercedRows.slice(0, 200).map((r) => r[idx]);
    return { name, type: inferColumnType(sample) };
  });

  const ddlCols = colDefs.map((c) => `"${c.name}" ${c.type}`).join(", ");
  sqlite.exec(`CREATE TABLE "${tableName}" (${ddlCols});`);

  const placeholders = columns.map(() => "?").join(", ");
  const insert = sqlite.prepare(
    `INSERT INTO "${tableName}" (${columns.map((c) => `"${c}"`).join(", ")}) VALUES (${placeholders})`
  );
  const insertMany = sqlite.transaction((rows: Array<Array<string | number | null>>) => {
    for (const r of rows) insert.run(...r);
  });
  insertMany(coercedRows);

  return {
    name: tableName,
    sourceFile,
    rowCount: coercedRows.length,
    columns: colDefs,
  };
}

function loadSqliteFileTables(
  targetDb: Database.Database,
  filePath: string,
  sourceFile: string,
  usedNames: Set<string>,
  loaded: SandboxSqlSchemaTable[]
): void {
  const extDb = new Database(filePath, { readonly: true, fileMustExist: true });
  try {
    const tables = extDb
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
      )
      .all() as Array<{ name: string }>;
    for (const t of tables.slice(0, 12)) {
      const safeName = uniqueTableName(sanitizeIdentifier(t.name, "table"), usedNames);
      const rows = extDb
        .prepare(`SELECT * FROM "${t.name.replace(/"/g, '""')}" LIMIT ${MAX_SQL_ROWS_IMPORTED}`)
        .all() as Array<Record<string, unknown>>;
      if (rows.length === 0) continue;
      const headers = Object.keys(rows[0]);
      const matrix = rows.map((r) => headers.map((h) => r[h]));
      loaded.push(createTableFromMatrix(targetDb, safeName, headers, matrix, sourceFile));
    }
  } finally {
    extDb.close();
  }
}

function hydrateWorkspaceSqlDb(scope: SandboxScope): {
  sqlite: Database.Database;
  schema: SandboxSqlSchemaTable[];
} {
  const sqlite = new Database(":memory:");
  const files = listSandboxFiles(scope);
  const usedNames = new Set<string>();
  const schema: SandboxSqlSchemaTable[] = [];

  for (const f of files) {
    const ext = path.posix.extname(f.relativePath).toLowerCase().slice(1);
    if (!["csv", "tsv", "json", "xlsx", "sqlite", "db"].includes(ext)) continue;
    const resolved = resolveSandboxFileRecord(scope, f.relativePath);
    if (!resolved) continue;
    const stat = fs.statSync(resolved.fullPath);
    if (stat.size > MAX_SQL_DATA_FILE_BYTES) continue;

    const baseName = sanitizeIdentifier(
      path.posix.basename(f.relativePath, path.posix.extname(f.relativePath)),
      "data"
    );

    try {
      if (ext === "csv" || ext === "tsv") {
        const text = fs.readFileSync(resolved.fullPath, "utf8");
        const parsed = parseDelimitedText(text, ext === "tsv" ? "\t" : ",");
        if (parsed.length >= 2) {
          const tblName = uniqueTableName(baseName, usedNames);
          schema.push(
            createTableFromMatrix(sqlite, tblName, parsed[0], parsed.slice(1), f.relativePath)
          );
        }
      } else if (ext === "json") {
        const raw = JSON.parse(fs.readFileSync(resolved.fullPath, "utf8")) as unknown;
        const arr = Array.isArray(raw)
          ? raw
          : raw && typeof raw === "object"
            ? Object.values(raw).find((v) => Array.isArray(v))
            : null;
        if (Array.isArray(arr) && arr.length > 0 && typeof arr[0] === "object" && arr[0] !== null) {
          const keySet = new Set<string>();
          for (const item of arr.slice(0, 200)) {
            if (item && typeof item === "object" && !Array.isArray(item)) {
              for (const k of Object.keys(item)) keySet.add(k);
            }
          }
          const headers = Array.from(keySet);
          if (headers.length > 0) {
            const matrix = arr.map((item) =>
              headers.map((h) =>
                item && typeof item === "object" && !Array.isArray(item)
                  ? (item as Record<string, unknown>)[h]
                  : null
              )
            );
            const tblName = uniqueTableName(baseName, usedNames);
            schema.push(
              createTableFromMatrix(sqlite, tblName, headers, matrix, f.relativePath)
            );
          }
        }
      } else if (ext === "xlsx") {
        const wb = XLSX.readFile(resolved.fullPath, { dense: false });
        for (const sheetName of wb.SheetNames.slice(0, 6)) {
          const sheet = wb.Sheets[sheetName];
          const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
          if (matrix.length < 2) continue;
          const headers = (matrix[0] ?? []).map((h, i) => String(h ?? `col_${i + 1}`));
          const suffix = wb.SheetNames.length > 1 ? `_${sanitizeIdentifier(sheetName, "sheet")}` : "";
          const tblName = uniqueTableName(`${baseName}${suffix}`, usedNames);
          schema.push(
            createTableFromMatrix(
              sqlite,
              tblName,
              headers,
              matrix.slice(1) as Array<Array<unknown>>,
              `${f.relativePath}#${sheetName}`
            )
          );
        }
      } else if (ext === "sqlite" || ext === "db") {
        loadSqliteFileTables(sqlite, resolved.fullPath, f.relativePath, usedNames, schema);
      }
    } catch {
      // Skip malformed data files cleanly
    }
  }

  return { sqlite, schema };
}

function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = "";
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      current += ch;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      current += ch;
    } else if (ch === ";" && !inSingle && !inDouble) {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = "";
    } else {
      current += ch;
    }
  }
  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements.slice(0, MAX_SQL_STATEMENTS);
}

function toCsvString(table: SandboxSqlTableResult): string {
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [
    table.columns.map(esc).join(","),
    ...table.rows.map((r) => r.map(esc).join(",")),
  ].join("\n");
}

export function inspectSandboxSqlSchema(scope: SandboxScope): SandboxSqlSchemaTable[] {
  const { sqlite, schema } = hydrateWorkspaceSqlDb(scope);
  sqlite.close();
  return schema;
}

export function executeSandboxSql(args: {
  scope: SandboxScope;
  sql: string;
  exportCsvPath?: string;
}): {
  ok: boolean;
  tables: SandboxSqlTableResult[];
  schema: SandboxSqlSchemaTable[];
  durationMs: number;
  exportedPath?: string;
  error?: string;
} {
  const startedAt = Date.now();
  const { sqlite, schema } = hydrateWorkspaceSqlDb(args.scope);
  const tables: SandboxSqlTableResult[] = [];

  try {
    // Disallow ATTACH DATABASE to prevent accessing host filesystem sqlite files
    if (/\bATTACH\s+DATABASE\b/i.test(args.sql)) {
      throw new Error("ATTACH DATABASE is disabled in the SQL sandbox.");
    }
    const statements = splitSqlStatements(args.sql);
    if (statements.length === 0) {
      throw new Error("SQL query is empty.");
    }

    for (const stmtText of statements) {
      const stmt = sqlite.prepare(stmtText);
      if (stmt.reader) {
        const columns = stmt.columns().map((c) => c.name);
        const allRows: Array<Array<string | number | boolean | null>> = [];
        let truncated = false;
        for (const row of stmt.raw().iterate()) {
          if (allRows.length >= MAX_SQL_ROWS_RETURNED) {
            truncated = true;
            break;
          }
          allRows.push(
            (row as unknown[]).map((cell) =>
              cell === null ||
              typeof cell === "string" ||
              typeof cell === "number" ||
              typeof cell === "boolean"
                ? cell
                : String(cell)
            )
          );
        }
        tables.push({
          statement: stmtText,
          columns,
          rows: allRows,
          rowCount: allRows.length,
          truncated,
        });
      } else {
        const info = stmt.run();
        tables.push({
          statement: stmtText,
          columns: ["changes", "lastInsertRowid"],
          rows: [[info.changes, Number(info.lastInsertRowid)]],
          rowCount: 1,
          truncated: false,
          changes: info.changes,
        });
      }
    }

    let exportedPath: string | undefined;
    if (args.exportCsvPath && tables.length > 0) {
      const lastResult = tables[tables.length - 1];
      const csv = toCsvString(lastResult);
      const written = writeSandboxFileText({
        scope: args.scope,
        relativePath: args.exportCsvPath,
        content: csv,
      });
      exportedPath = written.relativePath;
    }

    return {
      ok: true,
      tables,
      schema,
      durationMs: Date.now() - startedAt,
      ...(exportedPath ? { exportedPath } : {}),
    };
  } catch (err) {
    return {
      ok: false,
      tables,
      schema,
      durationMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : String(err),
    };
  } finally {
    sqlite.close();
  }
}
