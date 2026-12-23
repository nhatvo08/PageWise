import { auxiliaryModel } from "../task-model";
import {
  generateText,
  stepCountIs,
  tool,
  type LanguageModel,
  type ToolSet,
} from "ai";
import { z } from "zod";
import { resolveToolRiskLevel, type SubAgentProgressEvent } from "@/core";
import { createId } from "@/lib/utils";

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
 * `delegate_subagent` itself to prevent recursive sub-agent spawning.
 */
export function filterSafeSubAgentTools(tools: ToolSet): ToolSet {
  const safe: ToolSet = {};
  for (const [name, def] of Object.entries(tools)) {
    if (name === "delegate_subagent" || name === "read_tool_output") continue;
    // Dynamic extensions and MCP connections need the parent turn's hooks and permission checks.
    if (!/^(?:read_|search_|get_|list_|inspect_|fetch_|web_search$|google_search$|url_context$|load_skill$)/.test(name)) continue;
    if (resolveToolRiskLevel(name) === "safe") {
      safe[name] = def;
    }
  }
  return safe;
}

/**
 * Builds the `delegate_subagent` tool for heavy research / multi-document
 * synthesis without polluting the main conversation context window.
 */
export function buildSubAgentTool(opts: BuildSubAgentToolOptions) {
  const safeTools = filterSafeSubAgentTools(opts.availableTools);
  const hasSafeTools = Object.keys(safeTools).length > 0;
  const maxSteps = Math.max(2, Math.min(6, opts.maxSteps ?? 4));

  return {
    delegate_subagent: tool({
      description:
        opts.locale === "vi"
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
        const subagentId = createId("sub");
        opts.onProgress?.({
          subagentId,
          role,
          status: "running",
          summary: task.slice(0, 140),
        });

        const system =
          opts.locale === "vi"
            ? `Bạn là Sub-agent chuyên trách (${role}) trong hệ thống PageWise. Hãy thực hiện nhiệm vụ ngắn gọn, chính xác bằng các công cụ tra cứu an toàn được cấp, rồi trả về bản tổng hợp súc tích có trích dẫn nguồn/trang rõ ràng.`
            : `You are a focused sub-agent (${role}) inside PageWise. Use the provided read-only tools to complete the task accurately and return a concise, well-cited synthesis.`;

        try {
          const res = await generateText({
            maxRetries: 0,
            model: auxiliaryModel("chatSubagent",opts.model),
            system,
            prompt: task,
            ...(hasSafeTools
              ? {
                  tools: safeTools,
                  stopWhen: stepCountIs(maxSteps),
                  prepareStep: ({ stepNumber }) => stepNumber >= maxSteps - 1 ? { activeTools: [] } : undefined,
                }
              : {}),
            maxOutputTokens: 2048,
            abortSignal: opts.abortSignal,
          });
          const synthesis = res.text.trim();
          if (!synthesis) throw new Error(opts.locale === "vi" ? "Tác vụ phụ không trả về kết quả." : "Sub-agent returned no answer.");
          opts.onProgress?.({
            subagentId,
            role,
            status: "done",
            summary: synthesis.slice(0, 180) || "Completed",
          });
          return {
            ok: true,
            subagentId,
            role,
            summary: synthesis.slice(0, 180),
            result: synthesis,
            __pwSubAgent: {
              id: subagentId,
              role,
              status: "done",
              summary: synthesis.slice(0, 180),
            },
          };
        } catch (err) {
          const errMsg =
            err instanceof Error ? err.message.slice(0, 240) : "Sub-agent failed";
          opts.onProgress?.({
            subagentId,
            role,
            status: "error",
            summary: errMsg,
          });
          return {
            ok: false,
            subagentId,
            role,
            error: errMsg,
            __pwSubAgent: {
              id: subagentId,
              role,
              status: "error",
              summary: errMsg,
            },
          };
        }
      },
    }),
  };
}
