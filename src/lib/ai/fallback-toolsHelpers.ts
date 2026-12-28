import vm from "node:vm";

export interface SandboxWorkspaceBridge {
  list: () => string[];
  readText: (filePath: string) => string;
  writeOutput: (fileName: string, content: string) => {
    fileName: string;
    url: string;
    size: number;
  };
  writeFile?: (relativePath: string, content: string) => {
    relativePath: string;
    url: string;
    size: number;
  };
}

export function formatSandboxValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (
    typeof value === "number" ||
    typeof value === "boolean" ||
    typeof value === "bigint"
  ) {
    return String(value);
  }
  try {
    return JSON.stringify(value, null, 2) ?? String(value);
  } catch {
    return String(value);
  }
}

export function createSandboxOutputAppender(maxChars: number) {
  const lines: string[] = [];
  let chars = 0;
  const append = (line: string) => {
    if (chars >= maxChars) return;
    const remaining = maxChars - chars;
    lines.push(line.slice(0, remaining));
    chars += line.length + 1;
  };
  return { lines, append };
}

export function installSandboxConsole(
  sandbox: Record<string, unknown>,
  context: vm.Context,
  appendOut: (line: string) => void,
  appendErr: (line: string) => void
): void {
  // Format console arguments strictly inside the VM context so malicious
  // toJSON()/toString() hooks stay subject to the active VM timeout and
  // can never freeze the host event loop.
  sandbox.console = vm.compileFunction(
    `const fmt = (v) => {
       if (typeof v === "string") return v;
       if (v === undefined) return "undefined";
       if (v === null) return "null";
       if (typeof v === "number" || typeof v === "boolean" || typeof v === "bigint") return String(v);
       try {
         const j = JSON.stringify(v, null, 2);
         return j !== undefined ? j : String(v);
       } catch {
         try { return String(v); } catch { return "[Unprintable]"; }
       }
     };
     const join = (args) => {
       const parts = [];
       for (let i = 0; i < args.length; i++) parts.push(fmt(args[i]));
       return parts.join(" ");
     };
     const log = (...args) => out(join(args));
     const warn = (...args) => err(join(args));
     return Object.freeze({ log, info: log, debug: log, warn, error: warn });`,
    ["out", "err"],
    { parsingContext: context }
  )(appendOut, appendErr);
}

// Host exceptions must never become objects inside the script context.
function bridgeResult(call: () => unknown): string {
  try {
    return JSON.stringify({ ok: true, value: call() });
  } catch (err) {
    return JSON.stringify({
      ok: false,
      error: err instanceof Error ? err.message : "Workspace error",
    });
  }
}

export function installSandboxWorkspace(
  sandbox: Record<string, unknown>,
  context: vm.Context,
  workspaceBridge: SandboxWorkspaceBridge
): void {
  sandbox.workspace = vm.compileFunction(
    `const unpack = (json) => {
       const response = JSON.parse(json);
       if (!response.ok) throw new Error(response.error);
       return response.value;
     };
     const list = () => unpack(hostListJson());
     const readText = (p) => unpack(hostReadText(String(p)));
     const readJson = (p) => JSON.parse(readText(p));
     const readCsv = (p, sep = ",") => {
       const raw = readText(p);
       const rows = [];
       let row = [], cell = "", inQ = false;
       for (let i = 0; i < raw.length; i++) {
         const ch = raw[i];
         if (inQ) {
           if (ch === '"') {
             if (raw[i + 1] === '"') { cell += '"'; i++; }
             else inQ = false;
           } else cell += ch;
         } else if (ch === '"') inQ = true;
         else if (ch === sep) { row.push(cell); cell = ""; }
         else if (ch === "\\r") { if (raw[i + 1] === "\\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
         else if (ch === "\\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
         else cell += ch;
       }
       if (cell.length > 0 || row.length > 0) { row.push(cell); rows.push(row); }
       return rows;
     };
     const writeOutput = (name, content) => unpack(hostWriteOutputJson(String(name), String(content)));
     const writeFile = (relPath, content) => unpack(hostWriteFileJson(String(relPath), String(content)));
     return Object.freeze({ list, readText, readJson, readCsv, writeOutput, writeFile });`,
    ["hostListJson", "hostReadText", "hostWriteOutputJson", "hostWriteFileJson"],
    { parsingContext: context }
  )(
    () => bridgeResult(() => workspaceBridge.list()),
    (p: string) => bridgeResult(() => workspaceBridge.readText(p)),
    (name: string, content: string) =>
      bridgeResult(() => workspaceBridge.writeOutput(name, content)),
    (relPath: string, content: string) =>
      bridgeResult(() =>
        workspaceBridge.writeFile
          ? workspaceBridge.writeFile(relPath, content)
          : workspaceBridge.writeOutput(relPath, content)
      )
  );
}

export function createSandboxRenderer(
  sandbox: Record<string, unknown>,
  context: vm.Context,
  deadline: number
): (format: () => string) => string {
  // Both toJSON and string conversion can execute code supplied by the script.
  return (format: () => string): string => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error("Script execution timed out");
    Object.defineProperty(sandbox, "__pagewiseRender", {
      configurable: true,
      value: vm.compileFunction("return () => format()", ["format"], {
        parsingContext: context,
      })(format),
    });
    const text = vm.runInContext("__pagewiseRender()", context, {
      timeout: remaining,
      displayErrors: false,
    });
    if (typeof text !== "string") throw new Error("Invalid sandbox output");
    return text;
  };
}
