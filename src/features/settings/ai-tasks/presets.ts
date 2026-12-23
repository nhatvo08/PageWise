import type { AiTaskConfigOverride, AiTaskDescriptor } from "@/core";

export interface AiTaskBehaviorPreset {
  readonly id: string;
  readonly labelVi: string;
  readonly labelEn: string;
  readonly descVi: string;
  readonly descEn: string;
  readonly patch: Partial<AiTaskConfigOverride>;
  readonly incompatibleKinds?: readonly AiTaskDescriptor["kind"][];
}

export const AI_TASK_PRESETS: readonly AiTaskBehaviorPreset[] = [
  {
    id: "academic",
    labelVi: "Học thuật",
    labelEn: "Academic",
    descVi: "Ưu tiên cách diễn đạt nhất quán, phù hợp khi ôn tập và làm đề.",
    descEn: "Favor consistent phrasing for revision and practice tests.",
    incompatibleKinds: ["embedding"],
    patch: {
      presetId: "academic",
      temperature: 0.15,
      topP: 0.9,
      reasoningEffort: "medium",
    },
  },
  {
    id: "balanced",
    labelVi: "Cân bằng",
    labelEn: "Balanced",
    descVi: "Phù hợp cho hỏi đáp và giải thích hằng ngày.",
    descEn: "A general setting for everyday questions and explanations.",
    incompatibleKinds: ["embedding"],
    patch: {
      presetId: "balanced",
      temperature: 0.4,
      topP: undefined,
      reasoningEffort: "auto",
    },
  },
  {
    id: "creative",
    labelVi: "Sáng tạo",
    labelEn: "Creative",
    descVi: "Khuyến khích cách diễn đạt đa dạng khi tìm ý tưởng và ví dụ.",
    descEn: "Encourage varied phrasing for brainstorming and examples.",
    incompatibleKinds: ["embedding", "vision"],
    patch: {
      presetId: "creative",
      temperature: 0.85,
      topP: 0.95,
      presencePenalty: 0.25,
      reasoningEffort: "auto",
    },
  },
  {
    id: "fast-eco",
    labelVi: "Nhanh & Tiết kiệm",
    labelEn: "Fast & Eco",
    descVi: "Giảm thời gian suy luận và lượng token dùng cho câu hỏi đơn giản.",
    descEn: "Reduce reasoning time and token use for simple questions.",
    incompatibleKinds: ["embedding"],
    patch: {
      presetId: "fast-eco",
      temperature: 0.2,
      reasoningEffort: "none",
      thinkingBudget: 0,
      includeThoughts: false,
    },
  },
  {
    id: "deep-thinking",
    labelVi: "Suy luận sâu",
    labelEn: "Deep Thinking",
    descVi: "Dành cho bài toán phức tạp hoặc nội dung cần tổng hợp từ nhiều nguồn.",
    descEn: "High reasoning effort for complex synthesis, math, and exams.",
    incompatibleKinds: ["embedding"],
    patch: {
      presetId: "deep-thinking",
      reasoningEffort: "high",
      includeThoughts: true,
    },
  },
];

export const presets: readonly (readonly [string, string, string])[] = [
  ["inherit", "Kế thừa", "Inherit"],
  ...AI_TASK_PRESETS.map((p) => [p.id, p.labelVi, p.labelEn] as const),
];

const presetKeys = ["presetId", "temperature", "topP", "presencePenalty", "reasoningEffort", "thinkingBudget", "includeThoughts"] as const;

export function hasPresetSettings(value: AiTaskConfigOverride) {
  return presetKeys.some((key) => value[key] !== undefined);
}

export function applyPreset(
  current: AiTaskConfigOverride,
  presetId: string,
  task?: AiTaskDescriptor
): AiTaskConfigOverride {
  const patch = presetId === "inherit" ? {} : task
    ? getPresetPatchForTask(presetId, task)
    : AI_TASK_PRESETS.find((p) => p.id === presetId)?.patch;
  if (!patch) return current;
  const next = { ...current };
  // Switching presets must also release fields set only by the previous preset.
  if (presetId === "inherit" || current.presetId) {
    for (const key of presetKeys) delete next[key];
  }
  return { ...next, ...patch };
}

export function recommendedSettings(task: AiTaskDescriptor): AiTaskConfigOverride {
  const { timeoutSec, ...defaults } = task.recommendedDefaults ?? {};
  if (timeoutSec !== undefined) defaults.timeoutMs ??= timeoutSec * 1000;
  return defaults;
}

export function getPresetPatchForTask(
  presetId: string,
  task: AiTaskDescriptor
): Partial<AiTaskConfigOverride> | null {
  const preset = AI_TASK_PRESETS.find((p) => p.id === presetId);
  if (!preset) return null;
  if (preset.incompatibleKinds?.includes(task.kind)) return null;
  const patch: Partial<AiTaskConfigOverride> = { ...preset.patch };
  if (!task.capabilities.supportsReasoning) {
    delete patch.reasoningEffort;
    delete patch.thinkingBudget;
    delete patch.includeThoughts;
    if (Object.keys(patch).every((key) => key === "presetId")) return null;
  }
  return patch;
}
