import type { JsonCanvasNode, NoteItem } from "@/contracts";
import { escXml } from "./drawio-style";

export { escXml };

const CSS_VAR_COLOR_MAP: ReadonlyArray<readonly [token: string, dark: string, light: string]> = [
  ["accent-foreground", "#0b0d11", "#ffffff"],
  ["accent-soft", "rgba(141, 180, 255, 0.13)", "rgba(37, 99, 235, 0.1)"],
  ["accent", "#8db4ff", "#2563eb"],
  ["success-soft", "rgba(52, 211, 153, 0.14)", "rgba(5, 150, 105, 0.12)"],
  ["success", "#34d399", "#059669"],
  ["danger-soft", "rgba(248, 113, 113, 0.14)", "#fef2f2"],
  ["danger", "#f87171", "#dc2626"],
  ["hl-yellow", "rgba(202, 138, 4, 0.36)", "rgba(254, 240, 138, 0.72)"],
  ["hl-green", "rgba(22, 163, 74, 0.34)", "rgba(187, 247, 208, 0.72)"],
  ["hl-blue", "rgba(59, 130, 246, 0.36)", "rgba(191, 219, 254, 0.72)"],
  ["hl-pink", "rgba(219, 39, 119, 0.34)", "rgba(251, 207, 232, 0.72)"],
  ["hl-purple", "rgba(124, 58, 237, 0.36)", "rgba(221, 214, 254, 0.72)"],
  ["bg-elevated", "#141821", "#ffffff"],
  ["border-strong", "#2b3447", "#cbd3e1"],
  ["text-primary", "#f2f4f8", "#0f172a"],
  ["text-secondary", "#98a2b3", "#475569"],
  ["text-muted", "#667085", "#64748b"],
];

export function resolveColorHex(
  raw: string | undefined,
  fallback: string,
  isDark: boolean
): string {
  if (!raw || raw.trim() === "") return fallback;
  if (!raw.startsWith("var(")) return raw;
  for (const [token, dark, light] of CSS_VAR_COLOR_MAP) {
    if (raw.includes(token)) return isDark ? dark : light;
  }
  return fallback;
}

export function wrapTextLines(text: string, maxChars: number, maxLines: number): string[] {
  const clean = text.replace(/\r/g, "").trim();
  if (!clean) return [];
  const out: string[] = [];
  for (const para of clean.split("\n")) {
    const words = para.split(/\s+/);
    let line = "";
    for (const w of words) {
      if ((line + " " + w).trim().length > maxChars) {
        if (line) out.push(line);
        line = w;
        if (out.length >= maxLines) break;
      } else {
        line = (line + " " + w).trim();
      }
    }
    if (line && out.length < maxLines) out.push(line);
    if (out.length >= maxLines) break;
  }
  return out;
}

export function getExportLabel(n: JsonCanvasNode, noteMap: Map<string, NoteItem>): string {
  if (n.type === "group") return n.label || "";
  if (n.type === "file") {
    if (n.pwNoteId) {
      const note = noteMap.get(n.pwNoteId);
      if (note) return `${note.title}\n${note.content.slice(0, 320)}`;
    }
    return n.label || n.file || "";
  }
  if (n.type === "link") return n.label || n.url || "";
  return n.text || "";
}

/**
 * Vector SVG export v2: supports all 57 shapes, detail overlays, rotation, flip,
 * freehand/line strokes (with CSS var resolution), UML/ERD arrows, waypoints,
 * table rows, proper z-ordering (groups -> edges -> nodes), and hidden layers.
 */
export function resolveFontFamilySvg(family?: "sans" | "serif" | "mono" | "hand"): string {
  switch (family) {
    case "serif":
      return "Georgia, Cambria, serif";
    case "mono":
      return "ui-monospace, SFMono-Regular, Menlo, monospace";
    case "hand":
      return "'Segoe Print', 'Comic Sans MS', cursive";
    case "sans":
    default:
      return "system-ui, -apple-system, sans-serif";
  }
}
