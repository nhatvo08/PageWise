import { tool, type ToolSet } from "ai";
import { z } from "zod";
import {
  applySettingsProfile,
  listProviders,
  listSettingsProfiles,
  resolveSetting,
} from "@/features/settings/server";
import {
  createScheduledWorkflow,
  deleteScheduledWorkflow,
  listScheduledWorkflows,
  updateScheduledWorkflow,
} from "@/features/chat-extensions/server";

export interface SettingsAutomationToolsOptions {
  locale: "vi" | "en";
  allowWrites?: boolean;
}

const INSPECTABLE_SETTING_KEYS = [
  "sandboxDefaultRuntime",
  "sandboxStrictOffline",
  "sandboxEnableLocalRuntime",
  "sandboxLocalTimeoutSec",
  "sandboxLocalAllowNetwork",
  "chatAutoApproveSafeWrites",
  "chatAutoOpenArtifacts",
  "chatUseLearnerProfile",
  "fsrsDesiredRetention",
  "fsrsDailyNewLimit",
  "fsrsDailyReviewLimit",
] as const;

function buildSettingsReadTools(isVi: boolean): ToolSet {
  return {
    inspect_workspace_settings: tool({
      description: isVi
        ? "Xem các thiết lập workspace không bí mật đang áp dụng (Sandbox, Chat AI, FSRS...) theo phạm vi toàn cục, khóa học hoặc tài liệu."
        : "Inspect active non-secret workspace settings (Sandbox, Chat AI, FSRS, etc.) across global, course, or document scopes.",
      inputSchema: z.object({
        keys: z.array(z.string().min(1).max(80)).max(25).optional(),
        courseId: z.string().max(160).optional(),
        documentId: z.string().max(160).optional(),
      }),
      execute: async ({ keys, courseId, documentId }) => {
        const list =
          keys && keys.length > 0
            ? keys.filter((k) => !/key|secret|token|password|header/i.test(k))
            : [...INSPECTABLE_SETTING_KEYS];
        const values = Object.fromEntries(
          list.map((k) => {
            const resolved = resolveSetting(k, { courseId, documentId });
            return [k, { value: resolved.value, source: resolved.source }];
          })
        );
        return {
          ok: true,
          settings: values,
          summary: isVi
            ? `Đã đọc ${list.length} thiết lập workspace`
            : `Inspected ${list.length} workspace setting(s)`,
        };
      },
    }),

    list_ai_providers_summary: tool({
      description: isVi
        ? "Liệt kê các AI Provider đã cấu hình trong PageWise (chỉ tên, loại, model, mặc định — tuyệt đối không bao giờ trả API key)."
        : "List configured AI Providers in PageWise (name, type, model, default flags only — never exposes API keys).",
      inputSchema: z.object({}),
      execute: async () => {
        const providers = listProviders();
        return {
          ok: true,
          summary: isVi
            ? `${providers.length} AI Provider đã cấu hình`
            : `${providers.length} AI provider(s) configured`,
          providers: providers.map((p) => ({
            id: p.id,
            name: p.name,
            providerType: p.providerType,
            model: p.model,
            isDefaultChat: p.isDefaultChat,
            isDefaultFast: p.isDefaultFast,
            isDefaultEmbedding: p.isDefaultEmbedding,
          })),
        };
      },
    }),

    list_settings_profiles: tool({
      description: isVi
        ? "Liệt kê các hồ sơ cấu hình (Settings Profiles) có sẵn để chuyển nhanh bộ thiết lập học tập/làm việc."
        : "List saved Settings Profiles available for switching workspace configurations.",
      inputSchema: z.object({}),
      execute: async () => {
        const profiles = listSettingsProfiles();
        return {
          ok: true,
          summary: isVi
            ? `${profiles.length} Settings Profile`
            : `${profiles.length} settings profile(s)`,
          profiles: profiles.map((p) => ({
            id: p.id,
            name: p.name,
            description: p.description,
            isBuiltin: p.isBuiltin,
          })),
        };
      },
    }),

    list_scheduled_workflows: tool({
      description: isVi
        ? "Liệt kê các lịch tự động / briefing định kỳ đã cấu hình trong PageWise."
        : "List configured scheduled workflows and recurring briefings.",
      inputSchema: z.object({}),
      execute: async () => {
        const items = listScheduledWorkflows();
        return {
          ok: true,
          summary: isVi
            ? `${items.length} lịch tự động hóa`
            : `${items.length} scheduled workflow(s)`,
          schedules: items,
        };
      },
    }),
  };
}

function buildSettingsWriteTools(locale: "vi" | "en", isVi: boolean): ToolSet {
  return {
    create_scheduled_workflow: tool({
      description: isVi
        ? "Tạo mới một lịch tự động hóa / briefing định kỳ (ví dụ daily@08:00, weekly@mon:09:00, interval@24h)."
        : "Create a recurring scheduled workflow/briefing (e.g. daily@08:00, weekly@mon:09:00, interval@24h).",
      inputSchema: z.object({
        name: z.string().trim().min(1).max(120),
        kind: z
          .enum(["daily_briefing", "weekly_review", "custom_workflow"])
          .optional()
          .default("daily_briefing"),
        scheduleExpr: z.string().trim().min(4).max(40).default("daily@08:00"),
        customPrompt: z.string().max(2000).optional().default(""),
        enabled: z.boolean().optional().default(true),
      }),
      execute: async (input) => {
        const created = createScheduledWorkflow({
          ...input,
          locale,
        });
        return {
          ok: true,
          schedule: created,
          summary: isVi
            ? `Đã tạo lịch "${created.name}" (${created.scheduleExpr})`
            : `Created schedule "${created.name}" (${created.scheduleExpr})`,
        };
      },
    }),

    toggle_scheduled_workflow: tool({
      description: isVi
        ? "Bật hoặc tắt một lịch tự động hóa / briefing theo ID."
        : "Enable or disable a scheduled workflow by ID.",
      inputSchema: z.object({
        id: z.string().min(1).max(160),
        enabled: z.boolean(),
      }),
      execute: async ({ id, enabled }) => {
        const updated = updateScheduledWorkflow({ id, enabled });
        return {
          ok: true,
          schedule: updated,
          summary: isVi
            ? `Đã ${enabled ? "bật" : "tắt"} lịch "${updated.name}"`
            : `${enabled ? "Enabled" : "Disabled"} schedule "${updated.name}"`,
        };
      },
    }),

    delete_scheduled_workflow: tool({
      description: isVi
        ? "Xóa một lịch tự động hóa định kỳ (yêu cầu người dùng phê duyệt)."
        : "Delete a scheduled workflow (requires user approval).",
      inputSchema: z.object({
        id: z.string().min(1).max(160),
      }),
      execute: async ({ id }) => {
        const res = deleteScheduledWorkflow(id);
        return res.deleted
          ? { ok: true, summary: isVi ? "Đã xóa lịch tự động" : "Deleted schedule" }
          : { ok: false, error: "Schedule not found." };
      },
    }),

    apply_settings_profile: tool({
      description: isVi
        ? "Áp dụng một Settings Profile vào cấu hình toàn cục (yêu cầu người dùng phê duyệt)."
        : "Apply a saved Settings Profile globally (requires explicit user approval).",
      inputSchema: z.object({
        profileId: z.string().min(1).max(160),
      }),
      execute: async ({ profileId }) => {
        const res = applySettingsProfile(profileId);
        return {
          ok: true,
          ...res,
          summary: isVi
            ? `Đã áp dụng Settings Profile (${profileId})`
            : `Applied Settings Profile (${profileId})`,
        };
      },
    }),
  };
}

export function buildSettingsAutomationDomainTools(
  opts: SettingsAutomationToolsOptions
): ToolSet {
  const isVi = opts.locale === "vi";
  const allowWrites = opts.allowWrites !== false;
  const readTools = buildSettingsReadTools(isVi);
  if (!allowWrites) return readTools;
  return {
    ...readTools,
    ...buildSettingsWriteTools(opts.locale, isVi),
  };
}
