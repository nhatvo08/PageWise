import { resolveAiTaskRuntime } from "@/features/settings/server";
import {generateRichArtifact} from "./studio-artifact-generators";
import { z } from "zod";
import {
  createLanguageModelFromConfig,
  getEffectiveMaxTokens,
} from "@/lib/ai/provider-factory";
import {
  getChunksForUnit,
  getStratifiedDocumentChunks,
  truncateByBudget,
} from "@/lib/ai/retrieval";
import { generateStructuredJson } from "@/lib/ai/structured";
import { ApiError } from "@/shared/api/route-handler";
import { buildStudioArtifactPrompt } from "./prompts";
import type {
  CourseStudioItem,
  CrossDocCitation,
  GenerateStudioArtifactInput,
} from "./schemas";
import { getCourseDetail } from "./service";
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

function sanitizeMermaid(raw: string): string {
  const stripped = raw
    .replace(/^```(?:mermaid)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  if (/^(?:flowchart|graph)\s+(?:LR|TD|TB|RL|BT)/i.test(stripped)) {
    return stripped;
  }
  return `flowchart LR\n${stripped}`;
}

export async function generateStudioArtifact(
  courseId: string,
  parsed: GenerateStudioArtifactInput
): Promise<CourseStudioItem> {
  const aiTask = resolveAiTaskRuntime("studioGenerate", { courseId, locale: parsed.locale, explicitProviderId: parsed.providerId });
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

  const targetDocs = course.documents.filter((d) =>
    targetDocIds.includes(d.id)
  );
  const docTitleMap = new Map(targetDocs.map((d) => [d.id, d.title]));

  const citations: CrossDocCitation[] = [];
  const citationKeyMap = new Map<string, number>();
  const numberedParts: string[] = [];

  const registerExcerpt = (
    docId: string,
    unitIndex: number,
    unitLabel: string,
    heading: string,
    content: string
  ) => {
    const key = `${docId}:${unitIndex}`;
    let idx = citationKeyMap.get(key);
    if (!idx) {
      idx = citations.length + 1;
      citationKeyMap.set(key, idx);
      citations.push({
        index: idx,
        documentId: docId,
        documentTitle: docTitleMap.get(docId) || "Document",
        unitIndex,
        unitLabel,
        heading,
        snippet: content.replace(/\s+/g, " ").trim().slice(0, 140),
      });
    }
    const title = docTitleMap.get(docId) || "Document";
    numberedParts.push(
      `--- [${idx}] Doc: "${title}" | ${unitLabel}${heading ? ` | ${heading}` : ""} ---\n${content}`
    );
  };

  // Sample weak spots first (up to 3) so study materials reinforce gaps
  for (const ws of course.mastery.weakSpots
    .filter((w) => targetDocIds.includes(w.documentId))
    .slice(0, 3)) {
    const chunks = getChunksForUnit(ws.documentId, ws.unitIndex).slice(0, 1);
    for (const c of chunks) {
      registerExcerpt(
        ws.documentId,
        c.unitIndex,
        c.unitLabel,
        c.heading,
        c.content
      );
    }
  }

  // Stratified sampling across all selected documents
  const perDoc = Math.max(1, Math.min(3, Math.ceil(10 / targetDocs.length)));
  for (const doc of targetDocs) {
    const sampled = getStratifiedDocumentChunks(doc.id, perDoc);
    for (const c of sampled) {
      registerExcerpt(doc.id, c.unitIndex, c.unitLabel, c.heading, c.content.slice(0,Math.floor(18000/targetDocs.length)));
    }
  }

  const docCatalog = targetDocs
    .map((d) => `- "${d.title}" (${d.role}, ${d.totalUnits} units)`)
    .join("\n");
  const weakSpotsSummary = course.mastery.weakSpots
    .filter((w) => targetDocIds.includes(w.documentId))
    .slice(0, 4)
    .map(
      (w) =>
        `- ${w.documentTitle} · ${w.unitLabel}${w.missedTopics.length ? ` (${w.missedTopics.slice(0, 2).join(", ")})` : ""}`
    )
    .join("\n");

  if(parsed.kind!=="mindmap"&&parsed.kind!=="comparison"&&parsed.kind!=="faq"&&parsed.kind!=="briefing"&&parsed.kind!=="study_guide"){
    return generateRichArtifact(courseId,parsed,targetDocIds,citations,truncateByBudget(numberedParts.join("\n\n"),22000),providerCfg);
  }
  const prompt = buildStudioArtifactPrompt({
    kind: parsed.kind,
    courseTitle: course.title,
    docCatalog,
    numberedContext: truncateByBudget(numberedParts.join("\n\n"), 16_000),
    weakSpotsSummary,
    customInstructions: parsed.customInstructions,
    locale: parsed.locale,
  });

  const fastCfg = aiTask.repairConfig;
  const model = createLanguageModelFromConfig(providerCfg);
  const repairModel = fastCfg ? createLanguageModelFromConfig(fastCfg) : model;

  if (parsed.kind === "mindmap") {
    const { data } = await generateStructuredJson({
      model,
      repairModel,
      providerType: providerCfg.providerType,
      providerConfig: providerCfg,
      schema: mindmapArtifactResultSchema,
      expectedType: "object",
      temperature: 0.3,
      maxOutputTokens: getEffectiveMaxTokens(providerCfg, 2200),
      prompt,
    });
    const mermaidCode = sanitizeMermaid(data.mermaidCode);
    return insertCourseStudioItem({
      courseId,
      kind: "mindmap",
      title: data.title.trim() || `${course.title} Mindmap`,
      contentMarkdown: data.summaryMarkdown.trim(),
      payload: { mermaidCode },
      sourceDocIds: targetDocIds,
      citations,
    });
  }

  const { data } = await generateStructuredJson({
    model,
    repairModel,
    providerType: providerCfg.providerType,
    providerConfig: providerCfg,
    schema: markdownArtifactResultSchema,
    expectedType: "object",
    temperature: 0.35,
    maxOutputTokens: getEffectiveMaxTokens(providerCfg, 3200),
    prompt,
  });

  return insertCourseStudioItem({
    courseId,
    kind: parsed.kind,
    title: data.title.trim(),
    contentMarkdown: data.contentMarkdown.trim(),
    sourceDocIds: targetDocIds,
    citations,
  });
}
