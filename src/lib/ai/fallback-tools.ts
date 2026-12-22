import vm from "node:vm";
import { tool } from "ai";
import { z } from "zod";
import { parseHTML } from "linkedom";
import { fetchExternalFollowingSafeRedirects } from "@/lib/security/safe-fetch";

export interface WebSearchHit {
  title: string;
  url: string;
  snippet: string;
}

const MAX_SANDBOX_OUTPUT_CHARS = 32_000;
const DEFAULT_SANDBOX_TIMEOUT_MS = 5_000;

function decodeDuckDuckGoHref(rawHref: string): string | null {
  const trimmed = rawHref.trim();
  if (!trimmed) return null;

  try {
    const normalized = trimmed.startsWith("//")
      ? `https:${trimmed}`
      : trimmed.startsWith("/")
        ? `https://duckduckgo.com${trimmed}`
        : trimmed;
    const parsed = new URL(normalized);
    if (
      parsed.hostname.endsWith("duckduckgo.com") &&
      parsed.pathname.startsWith("/l/")
    ) {
      const target = parsed.searchParams.get("uddg");
      if (target && /^https?:\/\//i.test(target)) {
        return target;
      }
      return null;
    }
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export function parseDuckDuckGoHtml(html: string, limit = 6): WebSearchHit[] {
  const { document } = parseHTML(html);
  const results: WebSearchHit[] = [];
  const seenUrls = new Set<string>();

  const nodes = document.querySelectorAll(".result");
  for (const node of nodes) {
    if (results.length >= limit) break;
    const link =
      node.querySelector("a.result__a") ??
      node.querySelector(".result__title a");
    if (!link) continue;

    const rawHref = link.getAttribute("href") || "";
    const url = decodeDuckDuckGoHref(rawHref);
    if (!url || seenUrls.has(url)) continue;

    const title = (link.textContent || "").replace(/\s+/g, " ").trim();
    const snippetEl = node.querySelector(".result__snippet");
    const snippet = (snippetEl?.textContent || "").replace(/\s+/g, " ").trim();

    if (!title) continue;
    seenUrls.add(url);
    results.push({
      title: title.slice(0, 200),
      url,
      snippet: snippet.slice(0, 400),
    });
  }

  return results;
}

async function searchWikipediaFallback(
  query: string,
  limit: number,
  locale: "vi" | "en"
): Promise<WebSearchHit[]> {
  const wikiHost = locale === "vi" ? "vi.wikipedia.org" : "en.wikipedia.org";
  const apiUrl = `https://${wikiHost}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=${limit}&utf8=1&format=json`;
  const { response } = await fetchExternalFollowingSafeRedirects(apiUrl, {
    headers: {
      "User-Agent": "PageWise-Search/1.0 (+https://pagewise.local)",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(10_000),
    maxResponseBytes: 1024 * 1024,
  });
  if (!response.ok) return [];
  const json = (await response.json()) as {
    query?: {
      search?: Array<{ title?: string; snippet?: string }>;
    };
  };
  const items = json.query?.search ?? [];
  return items
    .filter((item) => typeof item.title === "string" && item.title.trim())
    .slice(0, limit)
    .map((item) => {
      const title = item.title!.trim();
      const snippet = String(item.snippet || "")
        .replace(/<[^>]+>/g, "")
        .replace(/\s+/g, " ")
        .trim();
      return {
        title,
        url: `https://${wikiHost}/wiki/${encodeURIComponent(title.replace(/\s+/g, "_"))}`,
        snippet: snippet.slice(0, 400),
      };
    });
}

export async function searchWebFallback(
  query: string,
  maxResults: number,
  locale: "vi" | "en"
): Promise<WebSearchHit[]> {
  const limit = Math.max(1, Math.min(10, Math.round(maxResults || 5)));

  try {
    const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`;
    const { response } = await fetchExternalFollowingSafeRedirects(ddgUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        "Accept-Language": locale === "vi" ? "vi-VN,vi;q=0.9,en;q=0.8" : "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(12_000),
      maxResponseBytes: 2 * 1024 * 1024,
    });
    if (response.ok) {
      const html = await response.text();
      const hits = parseDuckDuckGoHtml(html, limit);
      if (hits.length > 0) return hits;
    }
  } catch {
    // Fall through to Wikipedia fallback
  }

  try {
    return await searchWikipediaFallback(query, limit, locale);
  } catch {
    return [];
  }
}

/**
 * Safe server-side Web Search fallback tool for providers that do not expose
 * native Web Search grounding (e.g. OpenAI-compatible gateways, Ollama, etc.).
 */
export function createSafeWebSearchTool(locale: "vi" | "en") {
  return tool({
    description:
      locale === "vi"
        ? "Tìm kiếm thông tin mới nhất trên Internet công khai và trả về danh sách tiêu đề, đường dẫn URL và đoạn trích ngắn."
        : "Search the public web for up-to-date information and return relevant titles, URLs, and snippets.",
    inputSchema: z.object({
      query: z
        .string()
        .min(1)
        .max(400)
        .describe("The search query to look up on the web."),
      maxResults: z
        .number()
        .int()
        .min(1)
        .max(10)
        .optional()
        .describe("Maximum number of search results to return (default 5)."),
    }),
    execute: async ({ query, maxResults }) => {
      try {
        const results = await searchWebFallback(query, maxResults ?? 5, locale);
        return {
          ok: true,
          query,
          results,
          summary:
            locale === "vi"
              ? `Tìm thấy ${results.length} kết quả web`
              : `Found ${results.length} web result(s)`,
        };
      } catch (err) {
        return {
          ok: false,
          query,
          results: [],
          error:
            err instanceof Error ? err.message : "Failed to perform web search",
        };
      }
    },
  });
}

function formatSandboxValue(value: unknown): string {
  if (typeof value === "string") return value;
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
    return String(value);
  }
  try {
    return JSON.stringify(value, null, 2) ?? String(value);
  } catch {
    return String(value);
  }
}

export interface SandboxWorkspaceBridge {
  list: () => string[];
  readText: (filePath: string) => string;
  writeOutput: (fileName: string, content: string) => {
    fileName: string;
    url: string;
    size: number;
  };
}

export interface SandboxedExecutionResult {
  ok: boolean;
  language: "javascript";
  code: string;
  stdout: string;
  stderr: string;
  returnValue?: string;
  error?: string;
}

/**
 * Executes JavaScript with a time limit covering microtasks and result formatting.
 * Keep host functions out of the script's global objects.
 */
export function executeSandboxedJavaScript(
  code: string,
  timeoutMs = DEFAULT_SANDBOX_TIMEOUT_MS,
  workspaceBridge?: SandboxWorkspaceBridge
): SandboxedExecutionResult {
  if (process.env.PAGEWISE_PUBLIC === "1") {
    return { ok: false, language: "javascript", code, stdout: "", stderr: "", error: "Server-side JavaScript is disabled on public installations." };
  }
  const stdoutLines: string[] = [];
  const stderrLines: string[] = [];
  let stdoutChars = 0;
  let stderrChars = 0;

  const appendOut = (line: string) => {
    if (stdoutChars >= MAX_SANDBOX_OUTPUT_CHARS) return;
    const remaining = MAX_SANDBOX_OUTPUT_CHARS - stdoutChars;
    stdoutLines.push(line.slice(0, remaining));
    stdoutChars += line.length + 1;
  };

  const appendErr = (line: string) => {
    if (stderrChars >= MAX_SANDBOX_OUTPUT_CHARS) return;
    const remaining = MAX_SANDBOX_OUTPUT_CHARS - stderrChars;
    stderrLines.push(line.slice(0, remaining));
    stderrChars += line.length + 1;
  };

  const sandbox = Object.create(null) as Record<string, unknown>;
  const context = vm.createContext(sandbox, {
    name: "pagewise-code-sandbox",
    microtaskMode: "afterEvaluate",
    codeGeneration: {
      strings: false,
      wasm: false,
    },
  });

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

  if (workspaceBridge) {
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
       return Object.freeze({ list, readText, readJson, readCsv, writeOutput });`,
      ["hostListJson", "hostReadText", "hostWriteOutputJson"],
      { parsingContext: context }
    )(
      () => bridgeResult(() => workspaceBridge.list()),
      (p: string) => bridgeResult(() => workspaceBridge.readText(p)),
      (name: string, content: string) => bridgeResult(() => workspaceBridge.writeOutput(name, content))
    );
  }

  // Host exceptions must never become objects inside the script context.
  function bridgeResult(call: () => unknown) {
    try { return JSON.stringify({ ok: true, value: call() }); }
    catch (err) { return JSON.stringify({ ok: false, error: err instanceof Error ? err.message : "Workspace error" }); }
  }

  const timeout = Math.max(100, Math.min(10_000, timeoutMs));
  const deadline = Date.now() + timeout;
  // Both toJSON and string conversion can execute code supplied by the script.
  const render = (format: () => string): string => {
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

  try {
    const script = new vm.Script(code, { filename: "sandbox.js" });
    const rawResult = script.runInContext(context, { timeout, displayErrors: false });
    const returnValue = rawResult !== undefined
      ? render(() => formatSandboxValue(rawResult)).slice(0, MAX_SANDBOX_OUTPUT_CHARS)
      : undefined;
    const stdout = stdoutLines.join("\n") || (returnValue ?? "");
    const stderr = stderrLines.join("\n");

    return {
      ok: true,
      language: "javascript",
      code,
      stdout,
      stderr,
      returnValue,
    };
  } catch (err) {
    let message = "Script execution timed out";
    try {
      message = render(() => err instanceof Error ? err.message : String(err));
    } catch {
      // Error conversion itself exceeded the deadline or failed.
    }
    message = message.slice(0, MAX_SANDBOX_OUTPUT_CHARS);
    const stderr = [stderrLines.join("\n"), message].filter(Boolean).join("\n")
      .slice(0, MAX_SANDBOX_OUTPUT_CHARS);
    return {
      ok: false,
      language: "javascript",
      code,
      stdout: stdoutLines.join("\n"),
      stderr,
      error: message,
    };
  }
}

/**
 * Safe server-side JavaScript Code Execution fallback tool for providers that
 * do not expose a native code sandbox (e.g. OpenAI-compatible gateways).
 */
export function createSafeCodeExecutionTool(locale: "vi" | "en") {
  return tool({
    description:
      locale === "vi"
        ? "Chạy mã JavaScript (ES2022) trong sandbox cách ly để tính toán, xử lý dữ liệu, thuật toán hoặc kiểm chứng kết quả. Dùng console.log(...) để in kết quả. Chỉ hỗ trợ JavaScript (không truy cập tệp/mạng)."
        : "Execute JavaScript (ES2022) code inside an isolated sandbox for math, data processing, algorithms, or verification. Use console.log(...) to print output. Only JavaScript is supported (no filesystem or network access).",
    inputSchema: z.object({
      code: z
        .string()
        .min(1)
        .max(20_000)
        .describe("The JavaScript code to execute inside the sandbox."),
      language: z
        .string()
        .optional()
        .describe("Programming language (must be 'javascript' or 'js')."),
    }),
    execute: async ({ code, language }) => {
      const lang = (language || "javascript").trim().toLowerCase();
      if (lang !== "javascript" && lang !== "js" && lang !== "ecmascript") {
        const error =
          locale === "vi"
            ? `Sandbox dự phòng chỉ hỗ trợ JavaScript (không hỗ trợ "${language}"). Hãy viết lại đoạn mã bằng JavaScript và gọi lại công cụ.`
            : `Fallback sandbox only supports JavaScript ("${language}" is not supported). Rewrite the snippet in JavaScript and call this tool again.`;
        return {
          ok: false,
          language: lang,
          code,
          stdout: "",
          stderr: error,
          error,
        };
      }
      return executeSandboxedJavaScript(code);
    },
  });
}
