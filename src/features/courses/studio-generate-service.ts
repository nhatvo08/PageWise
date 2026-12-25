import { z } from "zod";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import { sanitizeMermaidDiagram } from "@/lib/ai/mermaid-repair";
import {
  buildGenerationCallParams,
  createLanguageModelFromConfig,
  getEffectiveMaxTokens,
} from "@/lib/ai/provider-factory";
import { hybridRetrieveAcrossDocs, truncateByBudget } from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import { ApiError } from "@/shared/api/route-handler";
import { buildCourseGenerationContext } from "./course-context-builder";
import { buildStudioArtifactPrompt } from "./prompts";
import type {
  CourseStudioItem,
  GenerateStudioArtifactInput,
} from "./schemas";
import { getCourseDetail } from "./service";
import { generateRichArtifact } from "./studio-artifact-generators";
import { insertCourseStudioItem } from "./studio-service";

const markdownArtifactResultSchema = z.object({
  title: z.string().min(2).max(200),
  contentMarkdown: z.string().min(20),
});

const mindmapArtifactResultSchema = z.object({
  title: z.string().min(2).max(200),
  mermaidCode: z.string().min(15),
  summaryMarkdown: z.string().optional().default(""),
});

const outlinePlanSchema = z.object({
  sections: z.array(z.string().min(2).max(160)).min(2).max(8),
  missingQueries: z.array(z.string().min(2).max(220)).max(3).optional().default([]),
});

function sanitizeMermaid(raw: string, fallbackTitle: string): string {
  const stripped = raw
    .replace(/^```(?:mermaid)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  const prefixed = /^(?:flowchart|graph)\s+(?:LR|TD|TB|RL|BT)/i.test(stripped)
    ? stripped
    : `flowchart LR\n${stripped}`;
  return sanitizeMermaidDiagram(prefixed, fallbackTitle);
}

export async function generateStudioArtifact(
  courseId: string,
  parsed: GenerateStudioArtifactInput
): Promise<CourseStudioItem> {
  const aiTask = resolveAiTaskRuntime("studioGenerate", {
    courseId,
    locale: parsed.locale,
    explicitProviderId: parsed.providerId,
  });
  const providerCfg = aiTask.config;
  if (!providerCfg) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Chưa cấu hình AI Provider. Vui lòng vào Cài đặt để thêm API Key."
        : "No AI Provider configured. Please add one in Settings."
    );
  }

  const course = getCourseDetail(courseId);
  const allDocIds = course.documents.map((d) => d.id);
  const targetDocIds =
    parsed.documentIds && parsed.documentIds.length > 0
      ? parsed.documentIds.filter((id) => allDocIds.includes(id))
      : allDocIds;

  if (targetDocIds.length === 0) {
    throw new ApiError(
      400,
      parsed.locale === "vi"
        ? "Vui lòng chọn ít nhất một nguồn tài liệu trong môn học."
        : "Select at least one course source first."
    );
  }

  const ctx = await buildCourseGenerationContext({
    course,
    targetDocIds,
    providerCfg,
    focusQuery: parsed.customInstructions,
    includeWeakSpots: true,
  });

  if (
    parsed.kind !== "mindmap" &&
    parsed.kind !== "comparison" &&
    parsed.kind !== "faq" &&
    parsed.kind !== "briefing" &&
    parsed.kind !== "study_guide"
  ) {
    return generateRichArtifact(
      courseId,
      course.color,
      parsed,
      targetDocIds,
      ctx,
      providerCfg
    );
  }

  const fastCfg = aiTask.repairConfig;
  const model = createLanguageModelFromConfig(providerCfg);
  const repairModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;
  const plannerModel = repairModel;

  // Pass 1: Outline & Gap-Fill retrieval (best-effort; never blocks generation)
  let outlineGuidance = "";
  let enrichedContext = ctx.numberedContext;
  try {
    const planRes = await generateStructuredJson({
      model: plannerModel,
      providerType: (fastCfg ?? providerCfg).providerType,
      providerConfig: fastCfg ?? providerCfg,
      schema: outlinePlanSchema,
      expectedType: "object",
      temperature: 0.2,
      maxOutputTokens: 700,
      prompt: [
        `Plan a high-craft ${parsed.kind} in ${parsed.locale} for course "${course.title}".`,
        parsed.customInstructions ? `Learner focus: ${parsed.customInstructions}` : "",
        ctx.tocSummary ? `COURSE TOC:\n${ctx.tocSummary}` : "",
        ctx.weakSpotsSummary ? `WEAK SPOTS:\n${ctx.weakSpotsSummary}` : "",
        `Return JSON {"sections":["Section 1",...],"missingQueries":["optional follow-up search query if an important topic is missing from current excerpts"]}.`,
        `EXCERPTS PREVIEW:\n${ctx.numberedContext.slice(0, 6000)}`,
      ]
        .filter(Boolean)
        .join("\n\n"),
    });
    if (planRes.data.sections.length > 0) {
      outlineGuidance = `\nPLANNED COVERAGE OUTLINE:\n${planRes.data.sections
        .map((s, i) => `${i + 1}. ${s}`)
        .join("\n")}`;
    }
    const extraParts: string[] = [];
    for (const q of (planRes.data.missingQueries ?? []).slice(0, 2)) {
      const hits = await hybridRetrieveAcrossDocs(targetDocIds, q, 4, {
        enableRerank: false,
        maxPerDocument: 2,
        courseId,
      }).catch(() => []);
      for (const h of hits) {
        const docId = h.documentId || (targetDocIds.length === 1 ? targetDocIds[0] : "");
        const cite = ctx.registry.register({
          documentId: docId,
          unitIndex: h.unitIndex,
          unitLabel: h.unitLabel,
          heading: h.heading,
          content: h.content,
          query: q,
        });
        if (cite) extraParts.push(ctx.registry.formatPassage(cite, h.content, 1800));
      }
    }
    if (extraParts.length > 0) {
      enrichedContext = truncateByBudget(
        `${ctx.numberedContext}\n\n${extraParts.join("\n\n")}`,
        46_000
      );
    }
  } catch {
    // Planner is an enhancement pass; fall back gracefully to direct synthesis
  }

  const combinedInstructions = [
    parsed.customInstructions,
    ctx.tocSummary ? `Course TOC overview:\n${ctx.tocSummary}` : "",
    outlineGuidance,
    ctx.notebookBlock,
  ]
    .filter(Boolean)
    .join("\n\n");

  const prompt = buildStudioArtifactPrompt({
    kind: parsed.kind,
    courseTitle: course.title,
    docCatalog: ctx.docCatalog,
    numberedContext: enrichedContext,
    weakSpotsSummary: ctx.weakSpotsSummary,
    customInstructions: combinedInstructions,
    locale: parsed.locale,
  });

  const callParams = providerCfg.model
    ? buildGenerationCallParams(providerCfg, {
        temperature: parsed.kind === "mindmap" ? 0.25 : 0.35,
      })
    : {};

  if (parsed.kind === "mindmap") {
    const { data } = await generateStructuredJson({
      model,
      repairModel,
      providerType: providerCfg.providerType,
      providerConfig: providerCfg,
      schema: mindmapArtifactResultSchema,
      expectedType: "object",
      temperature: typeof callParams.temperature === "number" ? callParams.temperature : 0.25,
      maxOutputTokens: getEffectiveMaxTokens(providerCfg, 3600),
      prompt,
    });
    const mermaidCode = sanitizeMermaid(data.mermaidCode, data.title || course.title);
    return insertCourseStudioItem({
      courseId,
      kind: "mindmap",
      title: data.title.trim() || `${course.title} Mindmap`,
      contentMarkdown: data.summaryMarkdown.trim(),
      payload: { mermaidCode },
      sourceDocIds: targetDocIds,
      citations: ctx.registry.list(),
    });
  }

  const { data } = await generateStructuredJson({
    model,
    repairModel,
    providerType: providerCfg.providerType,
    providerConfig: providerCfg,
    schema: markdownArtifactResultSchema,
    expectedType: "object",
    temperature: typeof callParams.temperature === "number" ? callParams.temperature : 0.35,
    maxOutputTokens: getEffectiveMaxTokens(providerCfg, 6400),
    prompt,
  });

  const finalCitations = ctx.registry.finalizeForText(data.contentMarkdown);

  return insertCourseStudioItem({
    courseId,
    kind: parsed.kind,
    title: data.title.trim(),
    contentMarkdown: data.contentMarkdown.trim(),
    sourceDocIds: targetDocIds,
    citations: finalCitations.length > 0 ? finalCitations : ctx.registry.list(),
  });
}
