/**
 * Pure client-safe utilities for categorizing, ranking, searching, and flattening
 * slash commands & skills into a single visual-order list shared across
 * Standalone, Reader, and Course chat composers.
 */

export type SlashPaletteGroupId =
  | "skills"
  | "learning"
  | "workflow"
  | "tools"
  | "custom";

export interface SlashPaletteItemLike {
  id: string;
  command: string;
  labelVi: string;
  labelEn: string;
  descVi?: string;
  descEn?: string;
  category?: string;
  isSkill?: boolean;
  skillSlug?: string;
  isCustomized?: boolean;
}

export interface SlashPaletteGroup<T extends SlashPaletteItemLike> {
  id: SlashPaletteGroupId;
  labelVi: string;
  labelEn: string;
  items: T[];
}

export const SLASH_PALETTE_GROUP_ORDER: readonly SlashPaletteGroupId[] = [
  "skills",
  "workflow",
  "learning",
  "tools",
  "custom",
];

export const SLASH_PALETTE_GROUP_LABELS: Record<
  SlashPaletteGroupId,
  { vi: string; en: string }
> = {
  skills: { vi: "Kỹ năng (Skills)", en: "Skills" },
  workflow: { vi: "Quy trình & Phỏng vấn", en: "Workflow & Verification" },
  learning: { vi: "Học tập & Ôn thi", en: "Learning & Study" },
  tools: { vi: "Tệp & Công cụ", en: "Files & Tools" },
  custom: { vi: "Tùy chỉnh & Plugin", en: "Custom & Plugins" },
};

const LEARNING_SLUGS = new Set([
  "review-mistakes",
  "explain-diagram",
  "explain-page",
  "flashcards",
  "quiz",
  "confusions",
  "exam-focus",
  "deepen",
  "contradictions",
  "timeline",
  "explain-eli5",
]);

const WORKFLOW_SLUGS = new Set([
  "verify",
  "plan",
  "research",
  "deep-research",
  "tldr",
  "summarize",
  "compare",
  "translate",
  "goal",
  "code",
]);

const TOOLS_SLUGS = new Set([
  "web",
  "artifact",
  "diagram",
  "analyze",
  "export",
  "note",
  "library",
  "memory",
  "compact",
  "skill",
  "new",
]);

export function classifySlashPaletteGroup(
  item: SlashPaletteItemLike
): SlashPaletteGroupId {
  const slug = item.command.replace(/^\/+/, "").toLowerCase();

  if (item.isSkill || item.skillSlug || slug === "grill-me") {
    return "skills";
  }

  if (
    item.category === "custom" ||
    item.id.startsWith("plugin:") ||
    item.id.startsWith("custom:") ||
    item.id.startsWith("custom-")
  ) {
    return "custom";
  }

  if (LEARNING_SLUGS.has(slug)) return "learning";
  if (WORKFLOW_SLUGS.has(slug)) return "workflow";
  if (TOOLS_SLUGS.has(slug)) return "tools";

  if (item.category === "skill") return "skills";
  if (item.category === "workflow" || item.category === "content") return "workflow";
  if (item.category === "file" || item.category === "system") return "tools";
  return "custom";
}

/**
 * Filters commands excluding already-attached pills, matches across slug, labels,
 * descriptions, and category, and ranks exact / prefix slug matches first.
 */
export function filterAndRankSlashCommands<T extends SlashPaletteItemLike>(args: {
  commands: readonly T[];
  query: string;
  attachedCommands: readonly string[];
}): T[] {
  const q = args.query.trim().toLowerCase();
  const attachedSet = new Set(args.attachedCommands.map((c) => c.toLowerCase()));

  const scored: Array<{ item: T; rank: number; order: number }> = [];

  for (let i = 0; i < args.commands.length; i++) {
    const item = args.commands[i];
    const cmdLower = item.command.toLowerCase();
    if (attachedSet.has(cmdLower)) continue;

    if (!q) {
      scored.push({ item, rank: 0, order: i });
      continue;
    }

    const slug = cmdLower.startsWith("/") ? cmdLower.slice(1) : cmdLower;
    const labelVi = item.labelVi.toLowerCase();
    const labelEn = item.labelEn.toLowerCase();
    const descVi = (item.descVi ?? "").toLowerCase();
    const descEn = (item.descEn ?? "").toLowerCase();
    const category = (item.category ?? "").toLowerCase();
    const groupId = classifySlashPaletteGroup(item);

    let rank = -1;
    if (slug === q) rank = 0;
    else if (slug.startsWith(q)) rank = 1;
    else if (slug.includes(q)) rank = 2;
    else if (labelVi.includes(q) || labelEn.includes(q)) rank = 3;
    else if (
      descVi.includes(q) ||
      descEn.includes(q) ||
      category.includes(q) ||
      groupId.includes(q)
    ) {
      rank = 4;
    }

    if (rank >= 0) {
      scored.push({ item, rank, order: i });
    }
  }

  if (!q) {
    return scored.map((entry) => entry.item);
  }

  scored.sort((a, b) => a.rank - b.rank || a.order - b.order);
  return scored.map((entry) => entry.item);
}

/**
 * Groups slash items into the canonical 5-group visual order, omitting empty groups.
 */
export function groupSlashPaletteItems<T extends SlashPaletteItemLike>(
  items: readonly T[]
): SlashPaletteGroup<T>[] {
  const buckets = new Map<SlashPaletteGroupId, T[]>();
  for (const id of SLASH_PALETTE_GROUP_ORDER) {
    buckets.set(id, []);
  }
  for (const item of items) {
    const groupId = classifySlashPaletteGroup(item);
    buckets.get(groupId)!.push(item);
  }

  const out: SlashPaletteGroup<T>[] = [];
  for (const id of SLASH_PALETTE_GROUP_ORDER) {
    const list = buckets.get(id)!;
    if (list.length === 0) continue;
    out.push({
      id,
      labelVi: SLASH_PALETTE_GROUP_LABELS[id].vi,
      labelEn: SLASH_PALETTE_GROUP_LABELS[id].en,
      items: list,
    });
  }
  return out;
}

/**
 * Flattens grouped palette items into the exact 1-to-1 DOM visual order so
 * ArrowUp / ArrowDown / Home / End / Enter / Tab always reference the highlighted item.
 */
export function flattenGroupedPalette<T extends SlashPaletteItemLike>(
  groups: readonly SlashPaletteGroup<T>[]
): T[] {
  const flat: T[] = [];
  for (const group of groups) {
    for (const item of group.items) {
      flat.push(item);
    }
  }
  return flat;
}
