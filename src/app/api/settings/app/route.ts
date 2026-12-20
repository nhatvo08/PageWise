import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb, schema } from "@/db";
import { withApiHandler } from "@/shared/api/route-handler";

const updateAppSettingsSchema = z.object({
  theme: z.enum(["light", "dark", "sepia"]).optional(),
  locale: z.enum(["vi", "en"]).optional(),
  dailyGoalMinutes: z.coerce.number().int().min(5).max(480).optional(),
  learnerLevel: z.enum(["beginner", "intermediate", "advanced"]).optional(),
  explanationStyle: z.enum(["concise", "balanced", "academic"]).optional(),
  preserveEnglishTerms: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  customStudyInstructions: z.string().max(1200).optional(),
  fsrsDailyNewLimit: z.coerce.number().int().min(0).max(500).optional(),
  fsrsDailyReviewLimit: z.coerce.number().int().min(1).max(2000).optional(),
  fsrsLeechThreshold: z.coerce.number().int().min(2).max(30).optional(),
  fsrsBurySiblings: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatDefaultProviderId: z.string().max(120).optional(),
  chatCompareProviderId: z.string().max(120).optional(),
  chatDefaultAssistantId: z.string().max(120).optional(),
  chatGlobalSystemPrompt: z.string().max(4000).optional(),
  chatDefaultWebSearch: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatDefaultUrlContext: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatDefaultCodeExecution: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatDefaultWorkspaceTools: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatUseLearnerProfile: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatAutoTitle: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatDefaultReasoningEffort: z
    .enum(["auto", "none", "minimal", "low", "medium", "high"])
    .optional(),
  chatSendKey: z.enum(["enter", "ctrl_enter"]).optional(),
  chatAutoOpenArtifacts: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatAutoApproveSafeWrites: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatMessageDensity: z.enum(["comfortable", "compact"]).optional(),
  chatTtsRate: z.coerce.number().min(0.75).max(2.0).optional(),
  chatAutoReadReplies: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .optional(),
  chatWorkspaceToolPermissions: z.string().max(1000).optional(),
  chatCustomRules: z.string().max(48_000).optional(),
  chatMemoryItems: z.string().max(96_000).optional(),
  chatCustomSlashCommands: z.string().max(48_000).optional(),
  chatDisabledSlashCommands: z.string().max(4000).optional(),
  chatAppearance: z.string().max(4000).optional(),
});

export const GET = withApiHandler(async () => {
  const db = getDb();
  const rows = db.select().from(schema.appSettings).all();
  const settings: Record<string, string> = {
    theme: "light",
    locale: "vi",
    dailyGoalMinutes: "30",
    learnerLevel: "intermediate",
    explanationStyle: "balanced",
    preserveEnglishTerms: "true",
    customStudyInstructions: "",
    fsrsDailyNewLimit: "20",
    fsrsDailyReviewLimit: "150",
    fsrsLeechThreshold: "5",
    fsrsBurySiblings: "true",
    chatDefaultProviderId: "",
    chatCompareProviderId: "",
    chatDefaultAssistantId: "general",
    chatGlobalSystemPrompt: "",
    chatDefaultWebSearch: "false",
    chatDefaultUrlContext: "false",
    chatDefaultCodeExecution: "false",
    chatDefaultWorkspaceTools: "true",
    chatUseLearnerProfile: "true",
    chatAutoTitle: "true",
    chatDefaultReasoningEffort: "auto",
    chatSendKey: "enter",
    chatAutoOpenArtifacts: "false",
    chatAutoApproveSafeWrites: "false",
    chatMessageDensity: "comfortable",
    chatTtsRate: "1",
    chatAutoReadReplies: "false",
    chatWorkspaceToolPermissions: JSON.stringify({
      library: true,
      notes: true,
      courses: true,
      proposeWrites: true,
    }),
    chatCustomRules: "[]",
    chatMemoryItems: "[]",
    chatCustomSlashCommands: "[]",
    chatDisabledSlashCommands: "[]",
    chatAppearance: "{}",
  };
  for (const row of rows) {
    settings[row.key] = row.value;
  }
  return NextResponse.json({ settings });
});

export const PUT = withApiHandler(async (req: Request) => {
  const raw = await req.json();
  const parsed = updateAppSettingsSchema.parse(raw);
  const db = getDb();
  const now = Date.now();

  for (const [key, val] of Object.entries(parsed)) {
    if (val === undefined) continue;
    const strVal = typeof val === "boolean" ? String(val) : String(val);
    db.insert(schema.appSettings)
      .values({ key, value: strVal, updatedAt: now })
      .onConflictDoUpdate({
        target: schema.appSettings.key,
        set: { value: strVal, updatedAt: now },
      })
      .run();
  }

  return NextResponse.json({ ok: true });
});
