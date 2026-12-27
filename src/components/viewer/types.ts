import type { HighlightColor } from "@/contracts";
export * from "@/contracts";

export const HIGHLIGHT_COLOR_SWATCHES: { key: HighlightColor; swatch: string }[] = [
  { key: "yellow", swatch: "#facc15" },
  { key: "green", swatch: "#4ade80" },
  { key: "blue", swatch: "#60a5fa" },
  { key: "pink", swatch: "#f472b6" },
  { key: "purple", swatch: "#a78bfa" },
];
