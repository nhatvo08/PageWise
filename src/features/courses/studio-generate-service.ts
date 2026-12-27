import { z } from "zod";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import { sanitizeMermaidDiagram } from "@/lib/ai/mermaid-repair";
import {
  buildGenerationCallParams,
  createLanguageModelFromConfig,
  getEffectiveMaxTokens,
  type ResolvedProviderConfig,
} from "@/lib/ai/provider-factory";
import { hybridRetrieveAcrossDocs, truncateByBudget } from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import { ApiError } from "@/shared/api/route-handler";
import {
  buildCourseGenerationContext,
  type CourseGenerationContext,
} from "./course-context-builder";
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

type StandardStudioKind = "mindmap" | "comparison" | "faq" | "briefing" | "study_guide";

function isStandardStudioKind(kind: GenerateStudioArtifactInput["kind"]): kind is StandardStudioKind {
  return (
    kind === "mindmap" ||
    kind === "comparison" ||
    kind === "faq" ||
    kind === "briefing" ||
    kind === "study_guide"
  );
}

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

function resolveTargetDocIds(
  allDocIds: string[],
  requestedDocIds: string[] | undefined,
  locale: GenerateStudioArtifactInput["locale"]
): string[] {
  const targetDocIds =
    requestedDocIds && requestedDocIds.length > 0
      ? requestedDocIds.filter((id) => allDocIds.includes(id))
      : allDocIds;
  if (targetDocIds.length === 0) {
    throw new ApiError(
      400,
      locale === "vi"
        ? "Vui lòng chọn ít nhất một nguồn tài liệu trong môn học."
        : "Select at least one course source first."
    );
  }
  return targetDocIds;
}

async function runOutlinePlanPass(params: {
  courseId: string;
  courseTitle: string;
  kind: GenerateStudioArtifactInput["kind"];
  locale: GenerateStudioArtifactInput["locale"];
  customInstructions?: string;
  targetDocIds: string[];
  ctx: CourseGenerationContext;
  plannerCfg: ResolvedProviderConfig;
  plannerModel: ReturnType<typeof createLanguageModelFromConfig>;
}): Promise<{ outlineGuidance: string; enrichedContext: string }> {
  let outlineGuidance = "";
  let enrichedContext = params.ctx.numberedContext;
  try {
    const planRes = await generateStructuredJson({
      model: params.plannerModel,
      providerType: params.plannerCfg.providerType,
      providerConfig: params.plannerCfg,
      schema: outlinePlanSchema,
      expectedType: "object",
      temperature: 0.2,
      maxOutputTokens: 700,
      prompt: [
        `Plan a high-craft ${params.kind} in ${params.locale} for course "${params.courseTitle}".`,
        params.customInstructions ? `Learner focus: ${params.customInstructions}` : "",
        params.ctx.tocSummary ? `COURSE TOC:\n${params.ctx.tocSummary}` : "",
        params.ctx.weakSpotsSummary ? `WEAK SPOTS:\n${params.ctx.weakSpotsSummary}` : "",
        `Return JSON {"sections":["Section 1",...],"missingQueries":["optional follow-up search query if an important topic is missing from current excerpts"]}.`,
        `EXCERPTS PREVIEW:\n${params.ctx.numberedContext.slice(0, 6000)}`,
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
      const hits = await hybridRetrieveAcrossDocs(params.targetDocIds, q, 4, {
        enableRerank: false,
        maxPerDocument: 2,
        courseId: params.courseId,
      }).catch(() => []);
      for (const h of hits) {
        const docId = h.documentId || (params.targetDocIds.length === 1 ? params.targetDocIds[0] : "");
        const cite = params.ctx.registry.register({
          documentId: docId,
          unitIndex: h.unitIndex,
          unitLabel: h.unitLabel,
          heading: h.heading,
          content: h.content,
          query: q,
        });
        if (cite) extraParts.push(params.ctx.registry.formatPassage(cite, h.content, 1800));
      }
    }
    if (extraParts.length > 0) {
      enrichedContext = truncateByBudget(
        `${params.ctx.numberedContext}\n\n${extraParts.join("\n\n")}`,
        46_000
      );
    }
  } catch {
    // Planner is an enhancement pass; fall back gracefully to direct synthesis
  }
  return { outlineGuidance, enrichedContext };
}

async function synthesizeAndInsertStandardItem(params: {
  courseId: string;
  courseTitle: string;
  kind: GenerateStudioArtifactInput["kind"];
  targetDocIds: string[];
  ctx: CourseGenerationContext;
  providerCfg: ResolvedProviderConfig;
  model: ReturnType<typeof createLanguageModelFromConfig>;
  repairModel: ReturnType<typeof createLanguageModelFromConfig>;
  prompt: string;
}): Promise<CourseStudioItem> {
  const callParams = params.providerCfg.model
    ? buildGenerationCallParams(params.providerCfg, {
        temperature: params.kind === "mindmap" ? 0.25 : 0.35,
      })
    : {};

  if (params.kind === "mindmap") {
    const { data } = await generateStructuredJson({
      model: params.model,
      repairModel: params.repairModel,
      providerType: params.providerCfg.providerType,
      providerConfig: params.providerCfg,
      schema: mindmapArtifactResultSchema,
      expectedType: "object",
      temperature: typeof callParams.temperature === "number" ? callParams.temperature : 0.25,
      maxOutputTokens: getEffectiveMaxTokens(params.providerCfg, 3600),
      prompt: params.prompt,
    });
    const mermaidCode = sanitizeMermaid(data.mermaidCode, data.title || params.courseTitle);
    return insertCourseStudioItem({
      courseId: params.courseId,
      kind: "mindmap",
      title: data.title.trim() || `${params.courseTitle} Mindmap`,
      contentMarkdown: data.summaryMarkdown.trim(),
      payload: { mermaidCode },
      sourceDocIds: params.targetDocIds,
      citations: params.ctx.registry.list(),
    });
  }

  const { data } = await generateStructuredJson({
    model: params.model,
    repairModel: params.repairModel,
    providerType: params.providerCfg.providerType,
    providerConfig: params.providerCfg,
    schema: markdownArtifactResultSchema,
    expectedType: "object",
    temperature: typeof callParams.temperature === "number" ? callParams.temperature : 0.35,
    maxOutputTokens: getEffectiveMaxTokens(params.providerCfg, 6400),
    prompt: params.prompt,
  });
  const finalCitations = params.ctx.registry.finalizeForText(data.contentMarkdown);
  return insertCourseStudioItem({
    courseId: params.courseId,
    kind: params.kind,
    title: data.title.trim(),
    contentMarkdown: data.contentMarkdown.trim(),
    sourceDocIds: params.targetDocIds,
    citations: finalCitations.length > 0 ? finalCitations : params.ctx.registry.list(),
  });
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
  const targetDocIds = resolveTargetDocIds(
    course.documents.map((d) => d.id),
    parsed.documentIds,
    parsed.locale
  );

  const ctx = await buildCourseGenerationContext({
    course,
    targetDocIds,
    providerCfg,
    focusQuery: parsed.customInstructions,
    includeWeakSpots: true,
  });

  if (!isStandardStudioKind(parsed.kind)) {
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

  const { outlineGuidance, enrichedContext } = await runOutlinePlanPass({
    courseId,
    courseTitle: course.title,
    kind: parsed.kind,
    locale: parsed.locale,
    customInstructions: parsed.customInstructions,
    targetDocIds,
    ctx,
    plannerCfg: fastCfg ?? providerCfg,
    plannerModel: repairModel,
  });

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

  return synthesizeAndInsertStandardItem({
    courseId,
    courseTitle: course.title,
    kind: parsed.kind,
    targetDocIds,
    ctx,
    providerCfg,
    model,
    repairModel,
    prompt,
  });
}
