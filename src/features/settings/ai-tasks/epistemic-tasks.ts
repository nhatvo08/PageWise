import { defineAiTask, type AiTaskDescriptor } from "@/core";
import { strict } from "./descriptor";

export const EPISTEMIC_AI_TASKS: readonly AiTaskDescriptor[] = [
  defineAiTask({
    id: "epistemicPartner",
    group: "study",
    order: 85,
    version: 1,
    labelVi: "Đối tác Phản biện Tư duy Độc lập",
    labelEn: "Epistemic Thinking Partner",
    descVi:
      "Phản biện lập luận, vạch giả định ngầm, dựng góc nhìn đối lập (Steelman), phát hiện mâu thuẫn và tách bạch Dữ kiện / Suy luận / Suy đoán.",
    descEn:
      "Critique arguments, surface hidden assumptions, build Steelman counter-views, detect contradictions, and separate Facts from Speculation.",
    keywords: "critique assumptions steelman contradictions epistemic critical thinking",
    defaultRole: "chat",
    kind: "structured",
    scopes: ["global", "course", "document"],
    capabilities: {
      supportsStructuredOutput: true,
      supportsReasoning: true,
      supportsFallback: true,
      supportsRepairModel: true,
      supportsPromptTemplate: true,
    },
    recommendedDefaults: {
      temperature: 0.3,
      maxTokens: 2048,
      reasoningEffort: "medium",
      timeoutSec: 60,
    },
    taskParams: [strict],
  }),
];
