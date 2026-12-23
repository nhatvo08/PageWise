import type { useApp } from "@/components/providers/AppProvider";
type Translate = ReturnType<typeof useApp>["t"];
export function studioLabel(kind: string, t: Translate) {
  const kinds = [
    "note",
    "study_guide",
    "briefing",
    "faq",
    "comparison",
    "mindmap",
    "audio",
    "slide_deck",
    "data_table",
    "infographic",
    "timeline",
    "interactive_report",
    "slide_overview",
    "knowledge_graph",
    "study_plan",
  ];
  return t("nbStudioNames").split("|")[kinds.indexOf(kind)] || kind;
}
export function roleLabel(role: string, t: Translate) {
  return t("nbRoleOptions").split("|")[["core", "slides", "paper", "reference"].indexOf(role)] || role;
}
