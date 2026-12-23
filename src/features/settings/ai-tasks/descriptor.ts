import { defineAiTask, type AiTaskKind, type AiTaskCoreRole, type AiTaskParamDescriptor } from "@/core";
import { templates } from "./templates";

export function count(
  key: string,
  labelVi: string,
  labelEn: string,
  defaultValue: number,
  min: number,
  max: number,
): AiTaskParamDescriptor {
  return {
    key,
    labelVi,
    labelEn,
    descVi: labelVi,
    descEn: labelEn,
    type: "number",
    tier: "advanced",
    defaultValue,
    min,
    max,
    step: 1,
  };
}
export function flag(key: string, labelVi: string, labelEn: string, defaultValue: boolean): AiTaskParamDescriptor {
  return { key, labelVi, labelEn, descVi: labelVi, descEn: labelEn, type: "boolean", tier: "basic", defaultValue };
}
export const steps = count("maxSteps", "Giới hạn bước công cụ", "Tool step limit", 12, 1, 64);
export const strict = {
  ...flag("strictSchemaMode", "Bắt buộc đầu ra theo schema", "Require native schema", false),
  tier: "expert" as const,
};

export function task<const T extends string>(
  id: T,
  group: string,
  order: number,
  defaultRole: AiTaskCoreRole,
  kind: AiTaskKind,
  labelVi: string,
  labelEn: string,
  descVi: string,
  descEn: string,
  taskParams: AiTaskParamDescriptor[],
) {
  const structured = kind === "structured";
  const promptTemplate = templates[id];
  return defineAiTask({
    id,
    group,
    order,
    version: 1,
    defaultRole,
    kind,
    labelVi,
    labelEn,
    descVi,
    descEn,
    keywords: [id, labelEn, promptTemplate ? "prompt template" : "", structured ? "JSON" : ""].join(" "),
    scopes: ["global", "course", "document"],
    capabilities: {
      supportsStreaming: kind === "stream",
      supportsStructuredOutput: structured,
      supportsFallback: true,
      supportsReasoning: kind !== "embedding",
      supportsVision: kind === "vision" || id.endsWith("Chat"),
      supportsTools: id.endsWith("Chat") || id === "chatSubagent",
      supportsRepairModel:
        (structured && id !== "rerank") ||
        ["noteAi", "quickAi", "summary", "courseOverview", "crossDocSynthesis"].includes(id),
      supportsPromptTemplate: !!promptTemplate,
    },
    recommendedDefaults:
      kind === "embedding"
        ? { timeoutMs: 60000 }
        : {
            temperature: structured ? 0.2 : defaultRole === "vision" ? 0.1 : 0.4,
            reasoningEffort: defaultRole === "fast" ? "none" : "auto",
          },
    taskParams,
    promptTemplate,
  });
}
