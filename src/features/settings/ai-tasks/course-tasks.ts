import { defineAiTask, type AiTaskDescriptor } from "@/core";

const DEFAULT_VARS = [
  "level",
  "style",
  "language",
  "preserveTerms",
  "customInstructions",
] as const;

export const COURSE_AI_TASKS: readonly AiTaskDescriptor[] = [
  defineAiTask({
    id: "studioGenerate",
    group: "courses",
    order: 10,
    version: 1,
    labelVi: "Sinh tài liệu Course Studio",
    labelEn: "Course Studio Generator",
    descVi: "Sinh bài tóm tắt học thuật, study guide, FAQ, timeline và bảng so sánh đa nguồn.",
    descEn: "Generate multi-source study guides, briefings, FAQs, timelines, and tables.",
    keywords: "course studio artifact study guide briefing faq timeline",
    defaultRole: "chat",
    kind: "structured",
    scopes: ["global", "course"],
    capabilities: {
      supportsStructuredOutput: true,
      supportsReasoning: true,
      supportsFallback: true,
      supportsRepairModel: true,
    },
    recommendedDefaults: { temperature: 0.4, maxTokens: 6144, reasoningEffort: "medium", timeoutSec: 120 },
  }),
  defineAiTask({
    id: "studioAudio",
    group: "courses",
    order: 20,
    version: 2,
    labelVi: "Kịch bản Audio Overview",
    labelEn: "Audio Overview Script",
    descVi: "Sinh kịch bản hội thoại podcast hai người dẫn dắt kiến thức cho Course Studio.",
    descEn: "Generate engaging two-host podcast scripts for Course Audio Overview.",
    keywords: "studio audio overview podcast dialogue script tts",
    defaultRole: "chat",
    kind: "structured",
    scopes: ["global", "course"],
    capabilities: {
      supportsStructuredOutput: true,
      supportsReasoning: true,
      supportsFallback: true,
      supportsRepairModel: true,
      supportsPromptTemplate: true,
    },
    recommendedDefaults: { temperature: 0.65, maxTokens: 6144, reasoningEffort: "low", timeoutSec: 120 },
    promptTemplate: {
      structuredOutput: true,
      variables: DEFAULT_VARS,
      defaultTemplateVi:
        "Viết kịch bản Audio Overview tự nhiên, dễ nghe, giàu ví dụ thực tế cho người học trình độ {{level}}, phong cách {{style}}. Ngôn ngữ: {{language}}. {{preserveTerms}} {{customInstructions}}",
      defaultTemplateEn:
        "Write an engaging, conversational Audio Overview script with relatable analogies for a {{level}} learner in a {{style}} style. Language: {{language}}. {{preserveTerms}} {{customInstructions}}",
    },
  }),
  defineAiTask({
    id: "courseOverview",
    group: "courses",
    order: 30,
    version: 1,
    labelVi: "Tổng quan môn học & Hướng dẫn nguồn",
    labelEn: "Course Overview & Source Guide",
    descVi: "Sinh nhanh bản giới thiệu môn học, chủ đề trọng tâm và tóm tắt nguồn đính kèm.",
    descEn: "Generate course executive summaries, key topics, and attached source guides.",
    keywords: "course overview source guide intro key topics",
    defaultRole: "fast",
    kind: "text",
    scopes: ["global", "course", "document"],
    capabilities: {
      supportsReasoning: false,
      supportsFallback: true,
    },
    recommendedDefaults: { temperature: 0.3, maxTokens: 2048, reasoningEffort: "none", timeoutSec: 60 },
  }),
];
