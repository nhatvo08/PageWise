import { auxiliaryModel } from "../task-model";
import {
  generateText,
  stepCountIs,
  tool,
  type LanguageModel,
  type ToolSet,
} from "ai";
import { z } from "zod";
import {
  resolveToolRiskLevel,
  type SubAgentProgressEvent,
  type SubAgentToolTrace,
} from "@/core";
import { createId } from "@/lib/utils";
import { getToolLabel } from "../stream-event-helpers";

const MAX_PARALLEL_SUBAGENTS = 4;
const MAX_CONCURRENT_SUBAGENTS = 3;

export interface BuildSubAgentToolOptions {
  model: LanguageModel;
  availableTools: ToolSet;
  locale: "vi" | "en";
  abortSignal?: AbortSignal;
  maxSteps?: number;
  onProgress?: (ev: SubAgentProgressEvent) => void;
}

/**
 * Filters a ToolSet down to strictly read-only ("safe") tools and strips
 * delegation tools to prevent recursive sub-agent spawning.
 */
export function filterSafeSubAgentTools(tools: ToolSet): ToolSet {
  const safe: ToolSet = {};
  for (const [name, def] of Object.entries(tools)) {
    if (
      name === "delegate_subagent" ||
      name === "delegate_subagents" ||
      name === "read_tool_output"
    ) {
      continue;
    }
    // Dynamic extensions and MCP connections need the parent turn's hooks and permission checks.
    if (
      !/^(?:read_|search_|get_|list_|inspect_|fetch_|compare_|sandbox_list_files$|sandbox_read_file$|sandbox_run_sql$|web_search$|google_search$|url_context$|load_skill$)/.test(
        name
      )
    ) {
      continue;
    }
    if (resolveToolRiskLevel(name) === "safe") {
      safe[name] = def;
    }
  }
  return safe;
}

function instrumentSubAgentTools(
  safeTools: ToolSet,
  locale: "vi" | "en",
  onToolStateChange: (activeTool: string | undefined, toolCalls: SubAgentToolTrace[]) => void
): ToolSet {
  const toolCalls: SubAgentToolTrace[] = [];
  const wrapped: ToolSet = {};
  for (const [name, rawTool] of Object.entries(safeTools)) {
    const def = rawTool as unknown as {
      execute?: (input: unknown, options: unknown) => Promise<unknown>;
    };
    if (typeof def.execute !== "function") {
      wrapped[name] = rawTool;
      continue;
    }
    const origExecute = def.execute;
    const label = getToolLabel(name, locale);
    wrapped[name] = {
      ...rawTool,
      execute: async (input: unknown, options: unknown) => {
        const entry: SubAgentToolTrace = { toolName: name, label, status: "running" };
        toolCalls.push(entry);
        onToolStateChange(label, toolCalls.map((t) => ({ ...t })));
        try {
          const out = await origExecute(input, options);
          const failed = Boolean(
            out && typeof out === "object" && "ok" in out && (out as { ok?: unknown }).ok === false
          );
          entry.status = failed ? "error" : "done";
          onToolStateChange(undefined, toolCalls.map((t) => ({ ...t })));
          return out;
        } catch (err) {
          entry.status = "error";
          onToolStateChange(undefined, toolCalls.map((t) => ({ ...t })));
          throw err;
        }
      },
    } as ToolSet[string];
  }
  return wrapped;
}

interface SingleSubAgentResult {
  ok: boolean;
  subagentId: string;
  batchId?: string;
  role: string;
  summary: string;
  durationMs: number;
  result?: string;
  error?: string;
  toolCalls: SubAgentToolTrace[];
}

async function runSingleSubAgent(args: {
  role: string;
  task: string;
  batchId?: string;
  safeTools: ToolSet;
  opts: BuildSubAgentToolOptions;
  maxSteps: number;
}): Promise<SingleSubAgentResult> {
  const { role, task, batchId, safeTools, opts, maxSteps } = args;
  const subagentId = createId("sub");
  const startedAt = Date.now();
  let latestToolCalls: SubAgentToolTrace[] = [];

  opts.onProgress?.({
    subagentId,
    batchId,
    role,
    status: "running",
    summary: task.slice(0, 140),
    toolCalls: [],
  });

  const instrumentedTools = instrumentSubAgentTools(
    safeTools,
    opts.locale,
    (activeTool, toolCalls) => {
      latestToolCalls = toolCalls;
      opts.onProgress?.({
        subagentId,
        batchId,
        role,
        status: "running",
        summary: task.slice(0, 140),
        activeTool,
        toolCalls,
        durationMs: Date.now() - startedAt,
      });
    }
  );
  const hasSafeTools = Object.keys(instrumentedTools).length > 0;

  const system =
    opts.locale === "vi"
      ? `Bạn là Sub-agent chuyên trách (${role}) trong hệ thống PageWise. Hãy thực hiện nhiệm vụ ngắn gọn, chính xác bằng các công cụ tra cứu an toàn được cấp, rồi trả về bản tổng hợp súc tích có trích dẫn nguồn/trang rõ ràng.`
      : `You are a focused sub-agent (${role}) inside PageWise. Use the provided read-only tools to complete the task accurately and return a concise, well-cited synthesis.`;

  try {
    const res = await generateText({
      maxRetries: 0,
      model: auxiliaryModel("chatSubagent", opts.model),
      system,
      prompt: task,
      ...(hasSafeTools
        ? {
            tools: instrumentedTools,
            stopWhen: stepCountIs(maxSteps),
            prepareStep: ({ stepNumber }) =>
              stepNumber >= maxSteps - 1 ? { activeTools: [] } : undefined,
          }
        : {}),
      maxOutputTokens: 2048,
      abortSignal: opts.abortSignal,
    });
    const synthesis = res.text.trim();
    const durationMs = Date.now() - startedAt;
    if (!synthesis) {
      throw new Error(
        opts.locale === "vi"
          ? "Tác vụ phụ không trả về kết quả."
          : "Sub-agent returned no answer."
      );
    }
    opts.onProgress?.({
      subagentId,
      batchId,
      role,
      status: "done",
      summary: synthesis.slice(0, 180) || "Completed",
      toolCalls: latestToolCalls,
      durationMs,
    });
    return {
      ok: true,
      subagentId,
      batchId,
      role,
      summary: synthesis.slice(0, 180),
      durationMs,
      result: synthesis,
      toolCalls: latestToolCalls,
    };
  } catch (err) {
    const errMsg =
      err instanceof Error ? err.message.slice(0, 240) : "Sub-agent failed";
    const durationMs = Date.now() - startedAt;
    opts.onProgress?.({
      subagentId,
      batchId,
      role,
      status: "error",
      summary: errMsg,
      toolCalls: latestToolCalls,
      durationMs,
    });
    return {
      ok: false,
      subagentId,
      batchId,
      role,
      summary: errMsg,
      durationMs,
      error: errMsg,
      toolCalls: latestToolCalls,
    };
  }
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const runWorker = async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx], idx);
    }
  };
  const poolSize = Math.max(1, Math.min(limit, items.length));
  await Promise.all(Array.from({ length: poolSize }, () => runWorker()));
  return results;
}

/**
 * Builds both `delegate_subagent` (single focused research task) and
 * `delegate_subagents` (parallel fan-out up to 4 read-only sub-agents with
 * concurrency cap = 3 and live progress tracing).
 */
export function buildSubAgentTool(opts: BuildSubAgentToolOptions) {
  const safeTools = filterSafeSubAgentTools(opts.availableTools);
  const maxSteps = Math.max(2, Math.min(8, opts.maxSteps ?? 6));
  const isVi = opts.locale === "vi";

  return {
    delegate_subagent: tool({
      description: isVi
        ? "Giao một tác vụ nghiên cứu, tra cứu sâu hoặc tổng hợp nhiều nguồn cho Sub-agent chạy độc lập (chỉ dùng công cụ đọc an toàn) để không làm phình ngữ cảnh chính."
        : "Delegate a heavy research, deep search, or multi-source synthesis subtask to an isolated read-only sub-agent so the main context stays clean.",
      inputSchema: z.object({
        role: z
          .string()
          .min(2)
          .max(60)
          .describe("Short role name (e.g. 'Document Researcher', 'Library Analyst')."),
        task: z
          .string()
          .min(8)
          .max(2000)
          .describe("Clear, self-contained instructions and what facts/citations to return."),
      }),
      execute: async ({ role, task }) => {
        const res = await runSingleSubAgent({
          role,
          task,
          safeTools,
          opts,
          maxSteps,
        });
        return {
          ...res,
          __pwSubAgent: {
            id: res.subagentId,
            role: res.role,
            status: res.ok ? "done" : "error",
            summary: res.summary,
            toolCalls: res.toolCalls,
            durationMs: res.durationMs,
          },
        };
      },
    }),

    delegate_subagents: tool({
      description: isVi
        ? "Chạy song song từ 1 đến 4 Sub-agent nghiên cứu độc lập cùng lúc (chỉ dùng công cụ đọc an toàn, tối đa 3 chạy đồng thời) để đối chiếu nhiều tài liệu, góc nhìn hoặc kết hợp tài liệu + web nhanh hơn mà không làm phình ngữ cảnh chính."
        : "Run 1 to 4 independent read-only research sub-agents in parallel (max concurrency 3) to cross-check multiple documents, angles, or web + library sources concurrently.",
      inputSchema: z.object({
        tasks: z
          .array(
            z.object({
              role: z
                .string()
                .min(2)
                .max(60)
                .describe("Distinct role label (e.g. 'Doc A Analyst', 'Web Verifier')."),
              task: z
                .string()
                .min(8)
                .max(2000)
                .describe("Self-contained research goal and citations to return."),
            })
          )
          .min(1)
          .max(MAX_PARALLEL_SUBAGENTS),
      }),
      execute: async ({ tasks }) => {
        const batchId = createId("sbatch");
        const results = await runWithConcurrency(
          tasks.slice(0, MAX_PARALLEL_SUBAGENTS),
          MAX_CONCURRENT_SUBAGENTS,
          (item) =>
            runSingleSubAgent({
              role: item.role,
              task: item.task,
              batchId,
              safeTools,
              opts,
              maxSteps,
            })
        );
        const completedCount = results.filter((r) => r.ok).length;
        const failedCount = results.length - completedCount;
        return {
          ok: completedCount > 0,
          batchId,
          completedCount,
          failedCount,
          summary: isVi
            ? `Hoàn tất ${completedCount}/${results.length} Sub-agent song song`
            : `Completed ${completedCount}/${results.length} parallel sub-agent(s)`,
          results: results.map((r) => ({
            subagentId: r.subagentId,
            role: r.role,
            ok: r.ok,
            durationMs: r.durationMs,
            result: r.result,
            error: r.error,
          })),
        };
      },
    }),
  };
}
