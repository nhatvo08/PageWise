import type { viEpistemic } from "../vi/epistemic";

export const enEpistemic = {
  epiTabLabel: "Independent Thinking",
  epiPageTitle: "Epistemic Partner & Cognitive Augmentation",
  epiPageSubtitle:
    "Strengthen independent reasoning: draft your argument first (Think-First) to separate Facts / Inferences / Speculations, surface hidden assumptions, steelman counter-views, and detect contradictions against your Personal Memory.",
  epiModeCritique: "Critique Argument",
  epiModeAssumptions: "Hidden Assumptions",
  epiModeSteelman: "Steelman Counter-View",
  epiModeContradictions: "Memory Contradictions",
  epiModeSelfExplain: "Self-Explanation Probe",
  epiArgumentLabel: "Your own argument / reasoning draft (Think-First)",
  epiArgumentPlaceholder:
    "Write your thesis, reasoning, or decision draft before requesting critique...",
  epiPreferAiLabel: "Use structured AI when available (enforces Local-Only guard & 0-AI fallback)",
  epiRunBtn: "Run Epistemic Critique",
  epiIndepIndexLabel: "Cognitive Independence Index (14d)",
  epiIndepThinkFirst: "Independent Reasoning Turns",
  epiIndepOffload: "AI Offload / Escape Turns",
  epiIndepAvgDraft: "Avg User Draft Length",
  epiBadgeFact: "Grounded Facts",
  epiBadgeInference: "Logical Inferences",
  epiBadgeSpeculation: "Unverified Speculations",
  epiBadgeLimit: "Limits of Knowledge",
  epiContradictionsTitle: "Contradictions with Personal Intellectual Memory",
  epiSelfExplainBoxTitle: "Self-Explanation Challenge (Anti-Offloading)",
  epiRecentTitle: "Recent Epistemic Critiques",
  epiEmptyItem: "None identified in this layer.",
} as const satisfies Record<keyof typeof viEpistemic, string>;
