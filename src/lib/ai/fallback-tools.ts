import vm from "node:vm";
import { tool } from "ai";
import { z } from "zod";
import {
  parseDuckDuckGoHtmlResults,
  runEnhancedWebSearch,
} from "./web-search";
import {
  createSandboxOutputAppender,
  createSandboxRenderer,
  formatSandboxValue,
  installSandboxConsole,
  installSandboxWorkspace,
  type SandboxWorkspaceBridge,
} from "./fallback-toolsHelpers";

export type { SandboxWorkspaceBridge };

export interface WebSearchHit {
  title: string;
  url: string;
  snippet: string;
}

const MAX_SANDBOX_OUTPUT_CHARS = 32_000;
const DEFAULT_SANDBOX_TIMEOUT_MS = 5_000;

export function parseDuckDuckGoHtml(html: string, limit = 6): WebSearchHit[] {
  return parseDuckDuckGoHtmlResults(html, limit).map((hit) => ({
    title: hit.title,
    url: hit.url,
    snippet: hit.snippet,
  }));
}

/**
 * High-accuracy multi-source Web Search tool with automatic quality ranking,
 * domain trust tiering, academic/news verticals, and parallel deep page reading.
 */
export function createSafeWebSearchTool(locale: "vi" | "en") {
  return tool({
    description:
      locale === "vi"
        ? "Tìm kiếm thông tin chính xác trên Internet đa nguồn, chấm điểm độ uy tín nguồn và TỰ ĐỘNG đọc sâu nội dung các trang chất lượng cao nhất. Hỗ trợ chạy 1–4 truy vấn song song (mảng queries), lọc theo chủ đề (general/news/academic/docs), khung thời gian (day/week/month/year) và tên miền."
        : "Search the public web across multiple engines, rank by source authority and relevance, and AUTOMATICALLY read full content from the highest-quality pages. Supports 1–4 parallel queries, topic verticals (general/news/academic/docs), recency filtering (day/week/month/year), and domain filtering.",
    inputSchema: z.object({
      query: z
        .string()
        .min(1)
        .max(400)
        .optional()
        .describe("Primary search query (use `queries` to run up to 4 complementary queries in parallel)."),
      queries: z
        .array(z.string().min(1).max(400))
        .min(1)
        .max(4)
        .optional()
        .describe("1 to 4 complementary search queries to run in parallel for thorough verification."),
      topic: z
        .enum(["general", "news", "academic", "docs"])
        .optional()
        .describe("Search vertical: general web, recent news, academic/scientific papers, or official docs."),
      timeRange: z
        .enum(["any", "day", "week", "month", "year"])
        .optional()
        .describe("Recency filter for time-sensitive queries."),
      depth: z
        .enum(["fast", "balanced", "deep"])
        .optional()
        .describe("How many top sources to read in full (defaults to user setting)."),
      maxResults: z
        .number()
        .int()
        .min(1)
        .max(12)
        .optional()
        .describe("Maximum number of ranked sources to return (default 6-10 by depth)."),
      includeDomains: z
        .array(z.string().min(2).max(160))
        .max(10)
        .optional()
        .describe("Restrict search results to specific authoritative domains."),
      excludeDomains: z
        .array(z.string().min(2).max(160))
        .max(10)
        .optional()
        .describe("Exclude specific domains from search results."),
    }),
    execute: async ({
      query,
      queries,
      topic,
      timeRange,
      depth,
      maxResults,
      includeDomains,
      excludeDomains,
    }) => {
      const mergedQueries = [
        ...(queries ?? []),
        ...(query ? [query] : []),
      ]
        .map((q) => q.trim())
        .filter(Boolean);

      try {
        return await runEnhancedWebSearch({
          queries: mergedQueries,
          topic,
          timeRange,
          depth,
          maxResults,
          includeDomains,
          excludeDomains,
          locale,
        });
      } catch (err) {
        return {
          ok: false,
          query: mergedQueries[0] ?? "",
          queries: mergedQueries,
          results: [],
          error:
            err instanceof Error ? err.message : "Failed to perform web search",
        };
      }
    },
  });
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
    return {
      ok: false,
      language: "javascript",
      code,
      stdout: "",
      stderr: "",
      error: "Server-side JavaScript is disabled on public installations.",
    };
  }
  const stdoutBuf = createSandboxOutputAppender(MAX_SANDBOX_OUTPUT_CHARS);
  const stderrBuf = createSandboxOutputAppender(MAX_SANDBOX_OUTPUT_CHARS);

  const sandbox = Object.create(null) as Record<string, unknown>;
  const context = vm.createContext(sandbox, {
    name: "pagewise-code-sandbox",
    microtaskMode: "afterEvaluate",
    codeGeneration: {
      strings: false,
      wasm: false,
    },
  });

  installSandboxConsole(sandbox, context, stdoutBuf.append, stderrBuf.append);
  if (workspaceBridge) {
    installSandboxWorkspace(sandbox, context, workspaceBridge);
  }

  const timeout = Math.max(100, Math.min(10_000, timeoutMs));
  const deadline = Date.now() + timeout;
  const render = createSandboxRenderer(sandbox, context, deadline);

  try {
    const script = new vm.Script(code, { filename: "sandbox.js" });
    const rawResult = script.runInContext(context, { timeout, displayErrors: false });
    const returnValue = rawResult !== undefined
      ? render(() => formatSandboxValue(rawResult)).slice(0, MAX_SANDBOX_OUTPUT_CHARS)
      : undefined;
    const stdout = stdoutBuf.lines.join("\n") || (returnValue ?? "");
    const stderr = stderrBuf.lines.join("\n");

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
      message = render(() => (err instanceof Error ? err.message : String(err)));
    } catch {
      // Error conversion itself exceeded the deadline or failed.
    }
    message = message.slice(0, MAX_SANDBOX_OUTPUT_CHARS);
    const stderr = [stderrBuf.lines.join("\n"), message]
      .filter(Boolean)
      .join("\n")
      .slice(0, MAX_SANDBOX_OUTPUT_CHARS);
    return {
      ok: false,
      language: "javascript",
      code,
      stdout: stdoutBuf.lines.join("\n"),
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
