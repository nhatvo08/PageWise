import type { viMindmap } from "../vi/mindmap";

export const enMindmap = {
  generateSummary: "Generate Summary & Mindmap",
  scopeCurrentUnit: "Current Page / Section",
  scopeWholeBook: "Whole Document",
  summarySection: "Structured Summary",
  mindmapSection: "Interactive Mindmap",
  downloadSvg: "Download SVG",
  copyMermaid: "Copy Mermaid Code",
} as const satisfies Record<keyof typeof viMindmap, string>;
