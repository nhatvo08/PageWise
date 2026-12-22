/**
 * Shared catalog metadata types and categorization rules for PageWise Shape Library.
 * Client-safe: zero Node/DB imports.
 */

export type ShapeLibraryGroup =
  | "cloud_devops"
  | "network_hardware"
  | "ui_icons"
  | "diagrams_process"
  | "emoji_flags"
  | "general"
  | "custom";

export interface ShapeLibraryGroupMeta {
  id: ShapeLibraryGroup;
  labelVi: string;
  labelEn: string;
  order: number;
}

export const SHAPE_LIBRARY_GROUPS: readonly ShapeLibraryGroupMeta[] = [
  { id: "cloud_devops", labelVi: "Cloud & DevOps", labelEn: "Cloud & DevOps", order: 10 },
  { id: "network_hardware", labelVi: "Mạng & Phần cứng", labelEn: "Network & Hardware", order: 20 },
  { id: "ui_icons", labelVi: "Biểu tượng UI / App", labelEn: "UI & App Icons", order: 30 },
  { id: "diagrams_process", labelVi: "Quy trình & Biểu đồ", labelEn: "Diagrams & Process", order: 40 },
  { id: "emoji_flags", labelVi: "Emoji, Cờ & Thời tiết", labelEn: "Emoji, Flags & Weather", order: 50 },
  { id: "general", labelVi: "Tổng hợp & Bản đồ", labelEn: "General & Maps", order: 60 },
  { id: "custom", labelVi: "Thư viện riêng", labelEn: "Custom Packs", order: 70 },
];

export interface ShapeLibraryCatalogEntry {
  id: string;
  sourcePath: string;
  name: string;
  labelVi: string;
  labelEn: string;
  group: ShapeLibraryGroup;
  shapeCount: number;
  gzipBytes: number;
  colorMode: "preserve" | "tintable" | "mixed";
  license?: string;
  tags: string[];
  previewSvg?: {
    viewBox: string;
    svgBody?: string;
    colorMode?: "preserve" | "tintable";
  };
}

export interface ShapeLibraryCatalog {
  version: number;
  generatedAt: string;
  totalPacks: number;
  totalShapes: number;
  packs: ShapeLibraryCatalogEntry[];
}

function titleCase(raw: string): string {
  return raw
    .replace(/\.xml$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function classifyLibsPath(relPath: string): {
  id: string;
  group: ShapeLibraryGroup;
  labelVi: string;
  labelEn: string;
  tags: string[];
} {
  const norm = relPath.replace(/\\/g, "/").replace(/^\/+/, "");
  const parts = norm.split("/");
  const folder = parts.length > 1 ? parts[0].toLowerCase() : "";
  const fileBase = parts[parts.length - 1].replace(/\.xml$/i, "").toLowerCase();
  const idBase = norm
    .replace(/\.xml$/i, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const id = `pwlib-${idBase}`;

  const prettyFolder = folder ? titleCase(folder) : "";
  const prettyFile = titleCase(fileBase);
  const labelEn =
    prettyFolder && !prettyFile.toLowerCase().startsWith(prettyFolder.toLowerCase())
      ? `${prettyFolder} — ${prettyFile}`
      : prettyFile;

  // Group classification
  let group: ShapeLibraryGroup = "general";
  const tags: string[] = [];
  if (folder) tags.push(folder);
  tags.push(...fileBase.split(/[-_]+/).filter((t) => t.length >= 2));

  if (
    folder === "integration" ||
    folder === "oci" ||
    folder === "github" ||
    folder === "gitlab" ||
    fileBase.includes("kubernetes") ||
    fileBase.includes("digitalocean") ||
    fileBase.includes("osa-icons")
  ) {
    group = "cloud_devops";
  } else if (
    folder === "arista" ||
    folder === "fortinet" ||
    folder === "commvault" ||
    folder === "rubrik" ||
    fileBase.includes("arista") ||
    fileBase.includes("tp-link")
  ) {
    group = "network_hardware";
  } else if (
    folder === "carbon" ||
    folder === "fluent" ||
    folder === "phosphor" ||
    folder === "tabler" ||
    fileBase.includes("hero-icons") ||
    fileBase.includes("font-awesome") ||
    fileBase.includes("material-") ||
    fileBase.includes("windows-10") ||
    fileBase.includes("gnome-icons") ||
    fileBase.includes("gesture-icons")
  ) {
    group = "ui_icons";
  } else if (
    fileBase.includes("chart-icons") ||
    fileBase.includes("delivery-icons") ||
    fileBase.includes("templates")
  ) {
    group = "diagrams_process";
  } else if (
    folder === "flags" ||
    folder === "fluent-emoji" ||
    folder === "meteocons"
  ) {
    group = "emoji_flags";
  }

  return {
    id,
    group,
    labelVi: labelEn,
    labelEn,
    tags: Array.from(new Set(tags)).slice(0, 12),
  };
}
