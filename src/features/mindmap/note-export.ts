import type { NoteItem, SummaryFormat } from "@/contracts";

export type MindmapSaveMode = "both" | "mindmap" | "summary";

export interface SummarySnapshotInput {
  id: string;
  scopeKey: string;
  scopeLabel: string;
  format?: SummaryFormat;
  summaryMarkdown: string;
  mermaidCode: string;
  updatedAt: number;
}

export function parseSummaryUnitIndex(scopeKey: string): number | null {
  const match = scopeKey.match(/^unit-(\d+)/);
  return match ? Number(match[1]) : null;
}

export function formatSnapshotTimestamp(timestamp: number): string {
  const d = new Date(timestamp);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${dd}/${mm} ${hh}:${min}`;
}

export function buildSummaryNoteMarkdown(
  record: Pick<SummarySnapshotInput, "summaryMarkdown" | "mermaidCode">,
  mode: MindmapSaveMode,
  locale: "vi" | "en"
): string {
  const mermaid = record.mermaidCode.trim();
  const summary = record.summaryMarkdown.trim();
  const mermaidFence = mermaid ? `\`\`\`mermaid\n${mermaid}\n\`\`\`` : "";

  if (mode === "mindmap") {
    if (!mermaidFence) return "";
    const heading =
      locale === "vi" ? "## Sơ đồ tư duy (Mindmap)" : "## Mindmap";
    return `${heading}\n\n${mermaidFence}`;
  }

  if (mode === "summary") {
    return summary;
  }

  // mode === "both": Mindmap on top, Summary below
  const sections: string[] = [];
  if (mermaidFence) {
    const heading =
      locale === "vi" ? "## Sơ đồ tư duy (Mindmap)" : "## Mindmap";
    sections.push(`${heading}\n\n${mermaidFence}`);
  }
  if (summary) {
    const heading = locale === "vi" ? "## Tóm tắt" : "## Summary";
    sections.push(`${heading}\n\n${summary}`);
  }
  return sections.join("\n\n");
}

export function buildSummaryNoteTags(
  record: Pick<SummarySnapshotInput, "summaryMarkdown" | "mermaidCode">,
  mode: MindmapSaveMode
): string[] {
  const tags: string[] = [];
  const hasMermaid = Boolean(record.mermaidCode.trim());
  const hasSummary = Boolean(record.summaryMarkdown.trim());

  if (mode !== "summary" && hasMermaid) {
    tags.push("mindmap");
  }
  if (mode !== "mindmap" && hasSummary) {
    tags.push("summary");
  }
  return tags;
}

export function buildUniqueSummaryNoteTitle(
  record: Pick<SummarySnapshotInput, "scopeLabel">,
  mode: MindmapSaveMode,
  existingTitles: string[],
  now: number = Date.now()
): string {
  const cleanLabel = record.scopeLabel.trim() || "Mindmap";
  const baseTitle =
    mode === "mindmap" ? `Mindmap · ${cleanLabel}` : cleanLabel;

  const existingSet = new Set(
    existingTitles.map((t) => t.trim().toLowerCase()).filter(Boolean)
  );

  if (!existingSet.has(baseTitle.toLowerCase())) {
    return baseTitle;
  }

  const stamped = `${baseTitle} (${formatSnapshotTimestamp(now)})`;
  if (!existingSet.has(stamped.toLowerCase())) {
    return stamped;
  }

  let seq = 2;
  while (existingSet.has(`${stamped} #${seq}`.toLowerCase())) {
    seq += 1;
  }
  return `${stamped} #${seq}`;
}

export function buildAppendedNoteContent(
  existingContent: string,
  record: Pick<
    SummarySnapshotInput,
    "scopeLabel" | "summaryMarkdown" | "mermaidCode"
  >,
  mode: MindmapSaveMode,
  locale: "vi" | "en",
  now: number = Date.now()
): string {
  const body =
    mode === "mindmap"
      ? record.mermaidCode.trim()
        ? `\`\`\`mermaid\n${record.mermaidCode.trim()}\n\`\`\``
        : ""
      : buildSummaryNoteMarkdown(record, mode, locale);
  if (!body) return existingContent;

  const stamp = formatSnapshotTimestamp(now);
  const headingLabel =
    mode === "mindmap"
      ? `Mindmap · ${record.scopeLabel}`
      : record.scopeLabel;
  const section = `### ${headingLabel} (${stamp})\n\n${body}`;

  const trimmedExisting = existingContent.trimEnd();
  if (!trimmedExisting) {
    return section;
  }
  return `${trimmedExisting}\n\n---\n\n${section}`;
}

export function buildSummaryNoteProperties(
  record: Pick<SummarySnapshotInput, "id" | "updatedAt">,
  mode: MindmapSaveMode
): Record<string, string> {
  return {
    summaryId: record.id,
    summaryUpdatedAt: String(record.updatedAt),
    summarySaveMode: mode,
  };
}

export function findSavedNoteForSummary(
  notes: NoteItem[],
  summary: Pick<SummarySnapshotInput, "id" | "updatedAt">
): NoteItem | null {
  const expectedUpdatedAt = String(summary.updatedAt);
  let best: NoteItem | null = null;
  for (const note of notes) {
    if (
      note.properties?.summaryId === summary.id &&
      note.properties?.summaryUpdatedAt === expectedUpdatedAt
    ) {
      if (!best || note.updatedAt > best.updatedAt) {
        best = note;
      }
    }
  }
  return best;
}
