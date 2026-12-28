import { resolveAiTaskRuntime } from "@/features/settings/server";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import {
  createLanguageModelFromConfig,
  } from "@/lib/ai/provider-factory";
import { generateStructuredJson } from "@/lib/ai/structured";
import { formatTocOutline } from "@/lib/ai/retrieval";
import { buildDocumentMasteryPromptContext } from "@/lib/ai/mastery-context";
import { withApiHandler } from "@/shared/api/route-handler";

const followupsSchema = z.object({
  documentId: z.string().min(1).optional(),
  courseId: z.string().min(1).optional(),
  surface: z.enum(["reader", "standalone", "course"]).optional().default("reader"),
  userMessage: z.string().min(1).max(20_000),
  assistantMessage: z.string().min(1).max(50_000),
  tutorMode: z
    .enum(["general", "standard", "socratic", "intuitive", "exam"])
    .optional()
    .default("standard"),
  locale: z.enum(["vi", "en"]).optional().default("vi"),
  providerId: z.string().optional(),
});

const outSchema = z.object({
  suggestions: z.array(z.string().min(4).max(160)).min(1).max(3),
});

export const POST = withApiHandler(async (req: Request) => {
  const body = await req.json();
  const parsed = followupsSchema.parse(body);

  const aiTask = resolveAiTaskRuntime("chatFollowups", {
    documentId: parsed.documentId,
    courseId: parsed.courseId,
    locale: parsed.locale,
  });
  const providerCfg = aiTask.config;
  if (!providerCfg || !aiTask.taskParams.enableFollowups) {
    return NextResponse.json({ suggestions: [] });
  }

  const db = getDb();
  const doc = parsed.documentId
    ? db
        .select({ title: schema.documents.title, tocJson: schema.documents.tocJson })
        .from(schema.documents)
        .where(eq(schema.documents.id, parsed.documentId))
        .get()
    : null;
  const course =
    !doc && parsed.courseId
      ? db
          .select({ title: schema.courses.title })
          .from(schema.courses)
          .where(eq(schema.courses.id, parsed.courseId))
          .get()
      : null;

  try {
    const lang = parsed.locale === "vi" ? "Vietnamese (Tiếng Việt)" : "English";
    const model = createLanguageModelFromConfig(providerCfg);
    const masteryHint = parsed.documentId
      ? buildDocumentMasteryPromptContext(parsed.documentId, parsed.locale)
      : "";
    const tocSnippet = doc?.tocJson
      ? formatTocOutline(doc.tocJson, 10, parsed.locale)
      : "";
    const contextLabel = doc?.title || course?.title || "this conversation";

    const modeGuidance =
      parsed.tutorMode === "socratic"
        ? `IMPORTANT — SOCRATIC MODE: The tutor is guiding the learner via Socratic questioning. Do NOT suggest unrelated new questions that let the learner dodge the tutor's question. Instead suggest 3 short, helpful LEARNER RESPONSE ACTIONS in ${lang} (e.g., asking for a smaller hint, asking to check a specific reasoning angle, asking for a concrete counter-example, or requesting to review the prerequisite concept).`
        : parsed.tutorMode === "exam"
          ? `EXAM MODE: Suggest 3 sharp exam-prep follow-ups in ${lang} (e.g., compare/contrast trap, edge case, or mini practice question).`
          : `Suggest 3 short, high-value follow-up questions in ${lang} that help the learner think deeper (counter-example, practical application, contrast with a related chapter, or addressing a weak spot).`;

    const { data } = await generateStructuredJson({
      model,
      providerConfig: providerCfg,
      schema: outSchema,
      expectedType: "object",
      temperature: 0.4,
      maxOutputTokens: 320,
      abortSignal: req.signal,
      timeoutMs: 25_000,
      prompt: `Based on the study exchange below about "${contextLabel}":
${modeGuidance}
Each suggestion must be concise (< 95 chars).
Return ONLY valid JSON: {"suggestions": ["...", "...", "..."]}
${tocSnippet ? `\nDOCUMENT OUTLINE:\n${tocSnippet}` : ""}${masteryHint}

USER SAID:
${parsed.userMessage.slice(0, 600)}

TUTOR RESPONDED:
${parsed.assistantMessage.slice(0, 1800)}`,
    });

    return NextResponse.json({ suggestions: data.suggestions.slice(0, 3) });
  } catch {
    return NextResponse.json({ suggestions: [] });
  }
});
