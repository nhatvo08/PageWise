import { z } from "zod";

export const scheduledWorkflowKindSchema = z.enum([
  "daily_briefing",
  "weekly_review",
  "custom_workflow",
]);

export type ScheduledWorkflowKind = z.infer<typeof scheduledWorkflowKindSchema>;

export const scheduleExprSchema = z
  .string()
  .trim()
  .regex(
    /^(?:daily@\d{2}:\d{2}|weekly@(?:sun|mon|tue|wed|thu|fri|sat):\d{2}:\d{2}|interval@\d+[mh])$/i,
    "Invalid schedule expression (use daily@HH:MM, weekly@mon:HH:MM, or interval@6h)"
  );

export const createScheduledWorkflowSchema = z.object({
  name: z.string().trim().min(1).max(120),
  kind: scheduledWorkflowKindSchema.default("daily_briefing"),
  workflowSlug: z.string().trim().max(80).optional().default(""),
  customPrompt: z.string().trim().max(4000).optional().default(""),
  scheduleExpr: scheduleExprSchema.default("daily@08:00"),
  timezone: z.string().trim().max(64).optional().default("local"),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
  targetProjectId: z.string().trim().max(120).nullish(),
  providerId: z.string().trim().max(120).nullish(),
  enabled: z.boolean().optional().default(true),
});

export const updateScheduledWorkflowSchema = z.object({
  id: z.string().trim().min(1).max(120),
  name: z.string().trim().min(1).max(120).optional(),
  kind: scheduledWorkflowKindSchema.optional(),
  workflowSlug: z.string().trim().max(80).optional(),
  customPrompt: z.string().trim().max(4000).optional(),
  scheduleExpr: scheduleExprSchema.optional(),
  locale: z.enum(["vi", "en"]).optional(),
  targetProjectId: z.string().trim().max(120).nullish(),
  providerId: z.string().trim().max(120).nullish(),
  enabled: z.boolean().optional(),
});

export interface ScheduledWorkflowDTO {
  id: string;
  name: string;
  kind: ScheduledWorkflowKind;
  workflowSlug: string;
  customPrompt: string;
  scheduleExpr: string;
  timezone: string;
  locale: "vi" | "en";
  targetProjectId: string | null;
  providerId: string | null;
  enabled: boolean;
  lastRunAt: number | null;
  nextRunAt: number;
  lastStatus: "idle" | "ok" | "error";
  lastSessionId: string | null;
  lastError: string;
  createdAt: number;
  updatedAt: number;
}

const WEEKDAYS: Record<string, number> = {
  sun: 0,
  mon: 1,
  tue: 2,
  wed: 3,
  thu: 4,
  fri: 5,
  sat: 6,
};

/**
 * Pure deterministic next-run calculator strictly after `fromMs`.
 */
export function computeNextRunAt(scheduleExpr: string, fromMs = Date.now()): number {
  const expr = scheduleExpr.trim().toLowerCase();

  const intervalMatch = /^interval@(\d+)([mh])$/.exec(expr);
  if (intervalMatch) {
    const qty = Number(intervalMatch[1]);
    const unitMs = intervalMatch[2] === "h" ? 3_600_000 : 60_000;
    const clampedMs = Math.max(15 * 60_000, Math.min(168 * 3_600_000, qty * unitMs));
    return fromMs + clampedMs;
  }

  const dailyMatch = /^daily@(\d{2}):(\d{2})$/.exec(expr);
  if (dailyMatch) {
    const hh = Math.min(23, Math.max(0, Number(dailyMatch[1])));
    const mm = Math.min(59, Math.max(0, Number(dailyMatch[2])));
    const next = new Date(fromMs);
    next.setSeconds(0, 0);
    next.setHours(hh, mm, 0, 0);
    if (next.getTime() <= fromMs) {
      next.setDate(next.getDate() + 1);
    }
    return next.getTime();
  }

  const weeklyMatch = /^weekly@(sun|mon|tue|wed|thu|fri|sat):(\d{2}):(\d{2})$/.exec(expr);
  if (weeklyMatch) {
    const targetDay = WEEKDAYS[weeklyMatch[1]] ?? 1;
    const hh = Math.min(23, Math.max(0, Number(weeklyMatch[2])));
    const mm = Math.min(59, Math.max(0, Number(weeklyMatch[3])));
    const next = new Date(fromMs);
    next.setSeconds(0, 0);
    next.setHours(hh, mm, 0, 0);
    let diff = (targetDay - next.getDay() + 7) % 7;
    if (diff === 0 && next.getTime() <= fromMs) diff = 7;
    next.setDate(next.getDate() + diff);
    return next.getTime();
  }

  return fromMs + 86_400_000;
}
