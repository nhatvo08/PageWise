import {
  generateText,
  stepCountIs,
  tool,
  type LanguageModel,
  type ModelMessage,
  type ToolSet,
} from "ai";
import { z } from "zod";
import {
  BUILTIN_SUBAGENT_ROLES,
  type BuiltInSubagentType,
  type SubAgentProgressEvent,
  type SubagentRunRecord,
  type SubagentTranscriptMessage,
  type SubAgentToolTrace,
} from "@/core";
import { createId } from "@/lib/utils";
import { auxiliaryModel } from "../task-model";
import { getToolLabel } from "../stream-event-helpers";
import { filterSafeSubAgentTools } from "./subagent-runner";
import {
  abortBackgroundSubagent,
  createSubagentRun,
  getCustomSubagentBySlug,
  getSubagentRun,
  listSubagentRunsForSession,
  registerBackgroundSubagent,
  unregisterBackgroundSubagent,
  updateSubagentRun,
} from "./subagent-store";
import {
  applySubagentDiffsToSession,
  buildIsolatedSandboxCoderTools,
  cloneSessionSandboxForSubagent,
  computeSubagentSandboxDiffs,
} from "./subagent-sandbox-isolation";

export interface StatefulSubagentOrchestratorOptions {
  model: LanguageModel;
  availableTools: ToolSet;
  locale: "vi" | "en";
  sessionId: string;
  projectId?: string | null;
  parentRunId?: string;
  abortSignal?: AbortSignal;
  onProgress?: (ev: SubAgentProgressEvent) => void;
}

function resolveRolePrompt(
  agentType: string,
  role: string,
  locale: "vi" | "en",
  customPrompt?: string
): string {
  const isVi = locale === "vi";
  if (customPrompt?.trim()) return customPrompt.trim();
  switch (agentType) {
    case "coder":
      return isVi
        ? `Bạn là Sub-agent Lập trình Sandbox Cô lập (${role}). Bạn đang làm việc trên bản sao sandbox riêng (không làm hỏng bản chính). Hãy dùng subagent_sandbox_list/read/write/delete để xây dựng, chỉnh sửa mã nguồn gọn sạch rồi tóm tắt ngắn gọn các tệp đã tạo/sửa.`
        : `You are an Isolated Sandbox Coder sub-agent (${role}). You operate on an isolated sandbox clone (parent files stay untouched). Use subagent_sandbox_list/read/write/delete to implement clean code and return a crisp summary of changed files.`;
    case "verifier":
      return isVi
        ? `Bạn là Sub-agent Kiểm chứng & Phản biện (${role}). Hãy kiểm tra nghiêm ngặt bằng công cụ đọc, đối chiếu với tiêu chí hoàn thành và trả về kết luận rõ ràng: VERDICT: PASS hoặc VERDICT: FAIL kèm danh sách lỗi cụ thể (nếu có).`
        : `You are a Verifier / Critic sub-agent (${role}). Strictly audit the work with read-only tools against acceptance criteria and return a clear VERDICT: PASS or VERDICT: FAIL with exact findings.`;
    case "planner":
      return isVi
        ? `Bạn là Sub-agent Lập kế hoạch (${role}). Khảo sát ngữ cảnh bằng công cụ đọc và trả về kế hoạch từng bước rõ ràng, có thứ tự phụ thuộc và rủi ro cần lưu ý.`
        : `You are a Planner sub-agent (${role}). Inspect context with read-only tools and return an ordered, dependency-aware step-by-step plan with key risks.`;
    default:
      return isVi
        ? `Bạn là Sub-agent Nghiên cứu chuyên trách (${role}). Hãy tra cứu sâu bằng công cụ đọc an toàn và trả về tổng hợp súc tích có trích dẫn nguồn rõ ràng.`
        : `You are a focused Research sub-agent (${role}). Use read-only tools to investigate thoroughly and return a concise, well-cited synthesis.`;
  }
}

function instrumentTools(
  tools: ToolSet,
  locale: "vi" | "en",
  existingTrace: SubAgentToolTrace[],
  onChange: (activeTool: string | undefined, trace: SubAgentToolTrace[]) => void
): ToolSet {
  const trace = [...existingTrace];
  const wrapped: ToolSet = {};
  for (const [name, raw] of Object.entries(tools)) {
    const def = raw as { execute?: (input: unknown, opts: unknown) => Promise<unknown> };
    if (typeof def.execute !== "function") {
      wrapped[name] = raw;
      continue;
    }
    const orig = def.execute;
    const label = getToolLabel(name, locale);
    wrapped[name] = {
      ...raw,
      execute: async (input: unknown, opts: unknown) => {
        const entry: SubAgentToolTrace = { toolName: name, label, status: "running" };
        trace.push(entry);
        onChange(label, trace.map((t) => ({ ...t })));
        try {
          const out = await orig(input, opts);
          const failed = Boolean(
            out && typeof out === "object" && "ok" in out && (out as { ok?: unknown }).ok === false
          );
          entry.status = failed ? "error" : "done";
          onChange(undefined, trace.map((t) => ({ ...t })));
          return out;
        } catch (err) {
          entry.status = "error";
          onChange(undefined, trace.map((t) => ({ ...t })));
          throw err;
        }
      },
    } as ToolSet[string];
  }
  return wrapped;
}

async function executeSubagentTurn(args: {
  run: SubagentRunRecord;
  opts: StatefulSubagentOrchestratorOptions;
  system: string;
  tools: ToolSet;
  maxSteps: number;
  signal?: AbortSignal;
}): Promise<SubagentRunRecord> {
  const { run, opts, system, tools, maxSteps, signal } = args;
  const startedAt = Date.now();
  let latestTrace = [...run.toolCalls];

  opts.onProgress?.({
    subagentId: run.id,
    role: run.role,
    status: "running",
    summary: run.summary,
    toolCalls: latestTrace,
  });

  const wrappedTools = instrumentTools(tools, opts.locale, latestTrace, (activeTool, trace) => {
    latestTrace = trace;
    updateSubagentRun(run.id, { toolCalls: trace, durationMs: run.durationMs + (Date.now() - startedAt) });
    opts.onProgress?.({
      subagentId: run.id,
      role: run.role,
      status: "running",
      summary: run.summary,
      activeTool,
      toolCalls: trace,
      durationMs: run.durationMs + (Date.now() - startedAt),
    });
  });

  const modelMessages: ModelMessage[] = run.messages.map((m) => ({
    role: m.role,
    content: m.text,
  }));

  try {
    const res = await generateText({
      maxRetries: 0,
      model: auxiliaryModel("chatSubagent", opts.model),
      system,
      messages: modelMessages,
      ...(Object.keys(wrappedTools).length > 0
        ? {
            tools: wrappedTools,
            stopWhen: stepCountIs(maxSteps),
            prepareStep: ({ stepNumber }) =>
              stepNumber >= maxSteps - 1 ? { activeTools: [] } : undefined,
          }
        : {}),
      maxOutputTokens: 2560,
      abortSignal: signal,
    });

    const answer = res.text.trim() || (opts.locale === "vi" ? "(Đã hoàn tất bước công cụ)" : "(Completed tool steps)");
    const durationMs = run.durationMs + (Date.now() - startedAt);
    const updatedMessages: SubagentTranscriptMessage[] = [
      ...run.messages,
      { role: "assistant", text: answer, createdAt: Date.now() },
    ];

    const diffs = run.sandboxBranchId
      ? computeSubagentSandboxDiffs({
          scope: { sessionId: opts.sessionId, projectId: opts.projectId ?? null },
          branchId: run.sandboxBranchId,
        })
      : [];

    const usage = res.usage as { inputTokens?: number; outputTokens?: number } | undefined;
    const saved =
      updateSubagentRun(run.id, {
        status: "done",
        summary: answer.slice(0, 200),
        messages: updatedMessages,
        toolCalls: latestTrace,
        proposedDiffs: diffs,
        diffStatus: diffs.length > 0 ? "pending" : run.diffStatus,
        durationMs,
        inputTokens: run.inputTokens + (usage?.inputTokens ?? 0),
        outputTokens: run.outputTokens + (usage?.outputTokens ?? 0),
        error: null,
      }) ?? run;

    opts.onProgress?.({
      subagentId: run.id,
      role: run.role,
      status: "done",
      summary: saved.summary,
      toolCalls: latestTrace,
      durationMs,
    });
    return saved;
  } catch (err) {
    const errMsg = err instanceof Error ? err.message.slice(0, 260) : "Subagent failed";
    const aborted = Boolean(signal?.aborted);
    const durationMs = run.durationMs + (Date.now() - startedAt);
    const saved =
      updateSubagentRun(run.id, {
        status: aborted ? "aborted" : "error",
        summary: errMsg,
        toolCalls: latestTrace,
        durationMs,
        error: errMsg,
      }) ?? run;

    opts.onProgress?.({
      subagentId: run.id,
      role: run.role,
      status: "error",
      summary: errMsg,
      toolCalls: latestTrace,
      durationMs,
    });
    return saved;
  }
}

export function buildStatefulSubagentTools(opts: StatefulSubagentOrchestratorOptions) {
  const safeReadTools = filterSafeSubAgentTools(opts.availableTools);
  const isVi = opts.locale === "vi";

  const resolveToolSetForAgent = (agentType: string, branchId: string | null): ToolSet => {
    if (branchId) {
      return {
        ...safeReadTools,
        ...buildIsolatedSandboxCoderTools({ branchId, locale: opts.locale }),
      };
    }
    return safeReadTools;
  };

  return {
    invoke_subagent: tool({
      description: isVi
        ? "Khởi chạy Sub-agent chuyên biệt có lưu trạng thái & transcript (`researcher`, `coder` trong bản sao sandbox cô lập, `verifier`, `planner`, hoặc slug tùy chỉnh). Hỗ trợ chạy đồng bộ hoặc nền (`background: true`)."
        : "Launch a stateful specialized sub-agent (`researcher`, isolated-sandbox `coder`, `verifier`, `planner`, or custom slug) with persisted transcript. Supports sync or non-blocking `background: true` mode.",
      inputSchema: z.object({
        agentType: z.string().min(2).max(40).default("researcher"),
        role: z.string().min(2).max(60),
        task: z.string().min(8).max(3000),
        background: z.boolean().optional().default(false),
        maxSteps: z.number().int().min(2).max(14).optional(),
      }),
      execute: async ({ agentType, role, task, background, maxSteps }) => {
        const cleanType = agentType.trim().toLowerCase();
        const builtin = BUILTIN_SUBAGENT_ROLES.find((r) => r.type === (cleanType as BuiltInSubagentType));
        const custom = builtin ? null : getCustomSubagentBySlug(cleanType);
        const allowWrite = builtin?.allowIsolatedSandboxWrite ?? custom?.allowSandboxWrite ?? false;
        const stepCap = maxSteps ?? builtin?.defaultMaxSteps ?? custom?.maxSteps ?? 8;

        const subagentId = createId("sub");
        let sandboxBranchId: string | null = null;
        if (allowWrite) {
          const cloned = cloneSessionSandboxForSubagent({
            scope: { sessionId: opts.sessionId, projectId: opts.projectId ?? null },
            branchId: subagentId,
          });
          sandboxBranchId = cloned.branchId;
        }

        const run = createSubagentRun({
          id: subagentId,
          parentSessionId: opts.sessionId,
          parentRunId: opts.parentRunId ?? null,
          agentType: cleanType,
          role,
          mode: background ? "background" : "sync",
          initialTask: task,
          sandboxBranchId,
        });

        const system = resolveRolePrompt(cleanType, role, opts.locale, custom?.systemPrompt);
        const tools = resolveToolSetForAgent(cleanType, sandboxBranchId);

        if (background) {
          const bgCtrl = new AbortController();
          registerBackgroundSubagent(subagentId, bgCtrl);
          void executeSubagentTurn({
            run,
            opts,
            system,
            tools,
            maxSteps: stepCap,
            signal: bgCtrl.signal,
          }).finally(() => unregisterBackgroundSubagent(subagentId));

          return {
            ok: true,
            subagentId,
            status: "running",
            mode: "background",
            role,
            message: isVi
              ? `Sub-agent "${role}" (${subagentId}) đang chạy nền. Dùng list_subagents hoặc message_subagent để kiểm tra/nhắn tiếp.`
              : `Sub-agent "${role}" (${subagentId}) started in background. Use list_subagents or message_subagent to inspect or follow up.`,
          };
        }

        const finished = await executeSubagentTurn({
          run,
          opts,
          system,
          tools,
          maxSteps: stepCap,
          signal: opts.abortSignal,
        });

        const lastReply = finished.messages[finished.messages.length - 1]?.text ?? "";
        return {
          ok: finished.status === "done",
          subagentId: finished.id,
          agentType: finished.agentType,
          role: finished.role,
          status: finished.status,
          durationMs: finished.durationMs,
          result: lastReply,
          proposedDiffCount: finished.proposedDiffs.length,
          proposedDiffPaths: finished.proposedDiffs.map((d) => `${d.status}:${d.relativePath}`),
          error: finished.error ?? undefined,
        };
      },
    }),

    message_subagent: tool({
      description: isVi
        ? "Gửi tin nhắn tiếp nối vào một Sub-agent đã tồn tại để giữ nguyên lịch sử và bản sao sandbox của nó mà không phải chạy lại từ đầu."
        : "Send a follow-up message to an existing sub-agent, resuming its persisted conversation and isolated sandbox branch without starting over.",
      inputSchema: z.object({
        subagentId: z.string().min(3).max(80),
        message: z.string().min(2).max(3000),
      }),
      execute: async ({ subagentId, message }) => {
        const existing = getSubagentRun(subagentId);
        if (!existing || existing.parentSessionId !== opts.sessionId) {
          return { ok: false, error: `Sub-agent "${subagentId}" not found in this session.` };
        }
        if (existing.status === "running") {
          return { ok: false, error: `Sub-agent "${subagentId}" is still running.` };
        }

        const nextMessages: SubagentTranscriptMessage[] = [
          ...existing.messages,
          { role: "user", text: message, createdAt: Date.now() },
        ];
        const updated =
          updateSubagentRun(existing.id, { status: "running", messages: nextMessages }) ??
          existing;

        const custom = getCustomSubagentBySlug(existing.agentType);
        const system = resolveRolePrompt(
          existing.agentType,
          existing.role,
          opts.locale,
          custom?.systemPrompt
        );
        const tools = resolveToolSetForAgent(existing.agentType, existing.sandboxBranchId ?? null);

        const finished = await executeSubagentTurn({
          run: updated,
          opts,
          system,
          tools,
          maxSteps: 8,
          signal: opts.abortSignal,
        });

        const lastReply = finished.messages[finished.messages.length - 1]?.text ?? "";
        return {
          ok: finished.status === "done",
          subagentId: finished.id,
          role: finished.role,
          status: finished.status,
          result: lastReply,
          proposedDiffCount: finished.proposedDiffs.length,
          proposedDiffPaths: finished.proposedDiffs.map((d) => `${d.status}:${d.relativePath}`),
        };
      },
    }),

    list_subagents: tool({
      description: isVi
        ? "Xem danh sách các Sub-agent đã và đang chạy trong phiên này (trạng thái, tóm tắt, số tệp diff đề xuất)."
        : "List running and completed sub-agents in this session along with status, summary, and proposed diff count.",
      inputSchema: z.object({}),
      execute: async () => {
        const runs = listSubagentRunsForSession(opts.sessionId, 20);
        return {
          ok: true,
          subagents: runs.map((r) => ({
            subagentId: r.id,
            agentType: r.agentType,
            role: r.role,
            mode: r.mode,
            status: r.status,
            summary: r.summary,
            proposedDiffCount: r.proposedDiffs.length,
            diffStatus: r.diffStatus,
            durationMs: r.durationMs,
          })),
        };
      },
    }),

    apply_subagent_diff: tool({
      description: isVi
        ? "Áp dụng các thay đổi tệp (diff) từ bản sao sandbox cô lập của Sub-agent `coder` vào sandbox chính của phiên (tự tạo snapshot an toàn trước khi gộp)."
        : "Merge proposed sandbox file diffs from an isolated `coder` sub-agent into the session's main sandbox (captures a safety snapshot first).",
      inputSchema: z.object({
        subagentId: z.string().min(3).max(80),
        paths: z.array(z.string().min(1).max(240)).max(40).optional(),
      }),
      execute: async ({ subagentId, paths }) =>
        applySubagentDiffsToSession({
          subagentId,
          sessionId: opts.sessionId,
          projectId: opts.projectId ?? null,
          paths,
        }),
    }),
  };
}

export { abortBackgroundSubagent };
