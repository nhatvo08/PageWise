import type { viConcepts } from "../vi/concepts";

export const enConcepts = {
  navStudySession: "Study",
  navMastery: "Mastery",
  masteryPageTitle: "Concept Mastery & Diagnostics",
  masteryPageSubtitle:
    "Track each concept by unassisted retrieval evidence, calibration κ, and active misconceptions.",
  masteryFilterAllDocs: "All documents",
  masteryFilterAllCourses: "All courses",
  masteryFilterAllTiers: "All tiers",
  masteryTierVerified: "Verified",
  masteryTierCramReady: "Exam Ready",
  masteryTierPracticing: "Practicing",
  masteryTierFragile: "Fragile",
  masteryTierUnseen: "Unseen",
  masterySeedTocBtn: "Seed from TOC (Offline)",
  masteryExtractAiBtn: "AI Extract Unit 1",
  masteryAddManualBtn: "Add concept",
  masteryEmptyTitle: "No concepts in your learner model yet",
  masteryEmptyDesc:
    "Select a document to seed concepts from its table of contents (0 tokens, offline) or extract via AI.",
  masteryMisconceptionsTitle: "Active Misconceptions",
  masteryResolveMisconception: "Mark resolved",
  masteryCalibrationAvg: "Average calibration κ",
  masteryIllusionAlert: "Illusion of fluency alert",
  masteryPrereqGap: "Prerequisite gap",
  masteryScaffoldLabel: "Scaffold",
  masteryOpenSource: "Open source",
  masteryCreateTitle: "Add concept manually",
  masteryConceptTitlePlaceholder: "Concept title (e.g. Stack LIFO invariant)",
  masteryConceptDefPlaceholder: "Short definition or core rule (optional)",
  masteryUnitLabel: "Unit #",
} as const satisfies Record<keyof typeof viConcepts, string>;
