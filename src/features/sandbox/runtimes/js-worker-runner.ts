"use client";

export interface BrowserJsExecutionResult {
  outcome: "ok" | "error" | "timeout";
  stdout: string;
  stderr: string;
  returnValue?: string;
  writtenFiles: Array<{ relativePath: string; content: string }>;
  durationMs: number;
}

/**
 * Lightweight TypeScript syntax stripper for browser Worker execution without
 * pulling a full compiler into the client bundle. Handles interfaces, type
 * aliases, `as Type`, parameter/return annotations, and `export`/`import` from
 * local workspace modules.
 */
export function transpileLightweightTs(source: string): string {
  let code = source;
  // Remove `import type ...`
  code = code.replace(/^\s*import\s+type\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, "");
  // Remove multiline `interface Name { ... }` blocks (non-nested)
  code = code.replace(/^\s*(?:export\s+)?interface\s+[A-Za-z_$][\w$]*(?:<[^>]+>)?(?:\s+extends\s+[^{]+)?\s*\{[^}]*\}\s*$/gm, "");
  // Remove `type Name = ...;`
  code = code.replace(/^\s*(?:export\s+)?type\s+[A-Za-z_$][\w$]*(?:<[^>]+>)?\s*=\s*[^;\n]+;?\s*$/gm, "");
  // Strip `as SomeType` assertions
  code = code.replace(/\s+as\s+(?:const|[A-Z][\w$<>\[\]| &]*|string|number|boolean|unknown|any|never)\b/g, "");
  // Strip typed variable annotations `const x: Type =`
  code = code.replace(
    /\b(const|let|var)\s+([A-Za-z_$][\w$]*)\s*:\s*[^=;\n]+(?==)/g,
    "$1 $2 "
  );
  // Strip function parameter types `(a: string, b?: number)`
  code = code.replace(
    /(\(|,\s*)([A-Za-z_$][\w$]*)\??\s*:\s*[A-Za-z_$][\w$.<>|\[\]\s&?{}]+(?=[,)=])/g,
    "$1$2"
  );
  // Strip function return types `): ReturnType {`
  code = code.replace(/\)\s*:\s*[A-Za-z_$][\w$.<>|\[\]\s&?{}]+(?=\s*\{)/g, ")");
  return code;
}

/**
 * Resolves relative ES imports against the in-memory workspace map by inlining
 * imported workspace modules before the entry code.
 */
export function bundleWorkspaceJsModules(
  entryCode: string,
  workspaceTextFiles: Record<string, string>,
  entryPath = "main.ts"
): string {
  const visited = new Set<string>();
  const chunks: string[] = [];

  const resolveRel = (fromPath: string, spec: string): string | null => {
    const baseDir = fromPath.includes("/")
      ? fromPath.slice(0, fromPath.lastIndexOf("/"))
      : "";
    const parts = `${baseDir ? `${baseDir}/` : ""}${spec}`.split("/");
    const resolved: string[] = [];
    for (const p of parts) {
      if (!p || p === ".") continue;
      if (p === "..") resolved.pop();
      else resolved.push(p);
    }
    const target = resolved.join("/");
    const candidates = [
      target,
      `${target}.ts`,
      `${target}.js`,
      `${target}.mjs`,
      `${target}/index.ts`,
      `${target}/index.js`,
    ];
    for (const c of candidates) {
      if (Object.prototype.hasOwnProperty.call(workspaceTextFiles, c)) return c;
    }
    return null;
  };

  const processSource = (src: string, currentPath: string): string => {
    const cleaned = transpileLightweightTs(src);
    const rewritten = cleaned.replace(
      /^\s*import\s+([^;\n]+?)\s+from\s+["'](\.[^"']+)["'];?\s*$/gm,
      (_m, _clause: string, spec: string) => {
        const dep = resolveRel(currentPath, spec);
        if (dep && !visited.has(dep)) {
          visited.add(dep);
          const depProcessed = processSource(workspaceTextFiles[dep] ?? "", dep);
          chunks.push(`// --- module: ${dep} ---\n${depProcessed}`);
        }
        return "";
      }
    );
    return rewritten
      .replace(/^\s*export\s+default\s+/gm, "const __pw_default_export__ = ")
      .replace(/^\s*export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/gm, "");
  };

  // Traversal appends dependencies. Keep the final read after traversal even
  // when a production minifier inlines the entry expression.
  visited.add(entryPath);
  chunks.push(processSource(entryCode, entryPath));
  return chunks.join("\n\n");
}

const JS_WORKER_SCRIPT = `
const stateScope = {};

function fmt(v) {
  if (typeof v === "string") return v;
  if (v === undefined) return "undefined";
  if (v === null) return "null";
  if (typeof v === "number" || typeof v === "boolean" || typeof v === "bigint") return String(v);
  try { return JSON.stringify(v, null, 2); } catch { return String(v); }
}

function parseCsv(raw, sep = ",") {
  const rows = [];
  let row = [], cell = "", inQ = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (inQ) {
      if (ch === '"' && raw[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') inQ = false;
      else cell += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\\r") { if (raw[i + 1] === "\\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else if (ch === "\\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell.length > 0 || row.length > 0) { row.push(cell); rows.push(row); }
  return rows;
}

self.onmessage = async (event) => {
  const { id, code, files } = event.data || {};
  const startedAt = Date.now();
  const stdoutLines = [];
  const stderrLines = [];
  const writtenFiles = [];
  const fileMap = Object.assign({}, files || {});

  const consoleProxy = {
    log: (...a) => stdoutLines.push(a.map(fmt).join(" ")),
    info: (...a) => stdoutLines.push(a.map(fmt).join(" ")),
    debug: (...a) => stdoutLines.push(a.map(fmt).join(" ")),
    table: (data) => stdoutLines.push(fmt(data)),
    warn: (...a) => stderrLines.push(a.map(fmt).join(" ")),
    error: (...a) => stderrLines.push(a.map(fmt).join(" ")),
  };

  const workspace = {
    list: () => Object.keys(fileMap).sort(),
    readText: (p) => {
      const norm = String(p || "").replace(/^\\/+/, "");
      if (!(norm in fileMap)) throw new Error("Workspace file not found: " + norm);
      return fileMap[norm];
    },
    readJson: (p) => JSON.parse(workspace.readText(p)),
    readCsv: (p, sep = ",") => parseCsv(workspace.readText(p), sep),
    writeFile: (p, content) => {
      const norm = String(p || "").replace(/^\\/+/, "");
      if (!norm || norm.includes("..")) throw new Error("Invalid file path: " + p);
      const text = String(content ?? "");
      fileMap[norm] = text;
      writtenFiles.push({ relativePath: norm, content: text });
      return { relativePath: norm, size: text.length };
    },
    writeOutput: (name, content) => workspace.writeFile("output/" + String(name || "output.txt").split("/").pop(), content),
  };

  try {
    const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
    const fn = new AsyncFunction("console", "workspace", "state", code);
    const ret = await fn(consoleProxy, workspace, stateScope);
    const returnValue = ret !== undefined ? fmt(ret) : undefined;
    const stdout = stdoutLines.join("\\n").slice(0, 60000);
    const stderr = stderrLines.join("\\n").slice(0, 60000);
    self.postMessage({
      id,
      result: {
        outcome: "ok",
        stdout: stdout || (returnValue ?? ""),
        stderr,
        returnValue,
        writtenFiles,
        durationMs: Date.now() - startedAt,
      },
    });
  } catch (err) {
    const msg = err && err.stack ? String(err.stack) : String(err);
    stderrLines.push(msg);
    self.postMessage({
      id,
      result: {
        outcome: "error",
        stdout: stdoutLines.join("\\n").slice(0, 60000),
        stderr: stderrLines.join("\\n").slice(0, 60000),
        writtenFiles,
        durationMs: Date.now() - startedAt,
      },
    });
  }
};
`;

let jsWorker: Worker | null = null;
let jsWorkerUrl: string | null = null;
let jsReqCounter = 0;
let workerSession: string | null = null;
const pending = new Set<() => void>();

export function resetJsKernel(): void {
  for (const cancel of pending) cancel();
  pending.clear();
  workerSession = null;
  if (jsWorker) {
    jsWorker.terminate();
    jsWorker = null;
  }
  if (jsWorkerUrl) {
    URL.revokeObjectURL(jsWorkerUrl);
    jsWorkerUrl = null;
  }
}

function getJsWorker(sessionId: string | null): Worker {
  if (workerSession !== sessionId) resetJsKernel();
  workerSession = sessionId;
  if (!jsWorker) {
    const blob = new Blob([JS_WORKER_SCRIPT], { type: "application/javascript" });
    jsWorkerUrl = URL.createObjectURL(blob);
    jsWorker = new Worker(jsWorkerUrl);
  }
  return jsWorker;
}

export async function runBrowserJsWorker(args: {
  sessionId?: string;
  code: string;
  entryPath?: string;
  workspaceTextFiles?: Record<string, string>;
  timeoutMs?: number;
}): Promise<BrowserJsExecutionResult> {
  if (typeof window === "undefined" || typeof Worker === "undefined") {
    return {
      outcome: "error",
      stdout: "",
      stderr: "Browser JS Worker is only available in a browser environment.",
      writtenFiles: [],
      durationMs: 0,
    };
  }

  const bundled = bundleWorkspaceJsModules(
    args.code,
    args.workspaceTextFiles ?? {},
    args.entryPath ?? "main.ts"
  );
  const worker = getJsWorker(args.sessionId ?? null);
  const id = ++jsReqCounter;
  const timeoutMs = Math.max(1_000, Math.min(30_000, args.timeoutMs ?? 8_000));

  return new Promise<BrowserJsExecutionResult>((resolve) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resetJsKernel();
      resolve({
        outcome: "timeout",
        stdout: "",
        stderr: `JS/TS execution timed out after ${Math.round(timeoutMs / 1000)}s.`,
        writtenFiles: [],
        durationMs: timeoutMs,
      });
    }, timeoutMs);

    const onMessage = (ev: MessageEvent<{ id: number; result?: BrowserJsExecutionResult }>) => {
      if (ev.data?.id !== id || settled) return;
      settled = true;
      cleanup();
      resolve(
        ev.data.result ?? {
          outcome: "error",
          stdout: "",
          stderr: "Empty response from JS worker.",
          writtenFiles: [],
          durationMs: 0,
        }
      );
    };

    const onError = (err: ErrorEvent) => {
      if (settled) return;
      settled = true;
      cleanup();
      resetJsKernel();
      resolve({
        outcome: "error",
        stdout: "",
        stderr: err.message || "JS Worker crashed.",
        writtenFiles: [],
        durationMs: 0,
      });
    };

    const cleanup = () => {
      pending.delete(cancel);
      clearTimeout(timer);
      worker.removeEventListener("message", onMessage);
      worker.removeEventListener("error", onError);
    };
    const cancel = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ outcome: "error", stdout: "", stderr: "Execution interrupted.", writtenFiles: [], durationMs: 0 });
    };
    pending.add(cancel);
    worker.addEventListener("message", onMessage);
    worker.addEventListener("error", onError);
    worker.postMessage({
      id,
      code: bundled,
      files: args.workspaceTextFiles ?? {},
    });
  });
}
