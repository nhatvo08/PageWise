import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import type { TocItem } from "@/lib/adapters/types";
import {
  getChunksForUnit,
  getChunksForUnitRange,
  truncateByBudget,
} from "@/lib/ai/retrieval";
import type { ChatCitation, PinnedContextItem } from "./types";

function findActiveHeading(toc: TocItem[], unitIndex: number): string {
  let matched = "";
  for (const item of toc) {
    if (item.unitIndex <= unitIndex) {
      matched = item.title;
    } else {
      break;
    }
  }
  return matched;
}

export function buildActivePageContextBlock(opts: {
  documentId: string;
  currentUnit: number;
  totalUnits: number;
  tocJson: string;
  scope: "selection" | "unit" | "book";
  locale: "vi" | "en";
}): { block: string; citation: ChatCitation | null } {
  const { documentId, currentUnit, totalUnits, tocJson, scope, locale } = opts;
  const db = getDb();
  const toc = safeJsonParse<TocItem[]>(tocJson, []);
  const heading = findActiveHeading(toc, currentUnit);
  const unitChunks = getChunksForUnit(documentId, currentUnit);
  const unitLabel =
    unitChunks[0]?.unitLabel ||
    (locale === "vi" ? `Trang/Mục ${currentUnit}` : `Page/Unit ${currentUnit}`);

  const pageHighlights = db
    .select()
    .from(schema.highlights)
    .where(
      and(
        eq(schema.highlights.documentId, documentId),
        eq(schema.highlights.unitIndex, currentUnit)
      )
    )
    .orderBy(desc(schema.highlights.updatedAt))
    .all()
    .slice(0, 6);

  const pageBookmarks = db
    .select()
    .from(schema.bookmarks)
    .where(
      and(
        eq(schema.bookmarks.documentId, documentId),
        eq(schema.bookmarks.unitIndex, currentUnit)
      )
    )
    .all()
    .slice(0, 3);

  const lines: string[] = [];
  if (locale === "vi") {
    lines.push(
      `VỊ TRÍ NGƯỜI DÙNG ĐANG XEM: ${unitLabel} (${currentUnit}/${totalUnits})${heading ? ` · Mục: "${heading}"` : ""}.`
    );
  } else {
    lines.push(
      `CURRENT READER POSITION: ${unitLabel} (${currentUnit}/${totalUnits})${heading ? ` · Section: "${heading}"` : ""}.`
    );
  }

  // Always give the model a concise view of the currently visible page when scope !== "unit"
  // so questions like "explain this chart" or "what does this page mean" stay grounded.
  if (scope !== "unit" && unitChunks.length > 0) {
    const rawPageText = unitChunks.map((c) => c.content).join("\n");
    const excerpt = truncateByBudget(rawPageText, 2400);
    lines.push(
      locale === "vi"
        ? `Nội dung tóm lược của ${unitLabel} đang hiển thị trên màn hình:\n${excerpt}`
        : `Visible content of ${unitLabel} currently on screen:\n${excerpt}`
    );
  }

  if (pageHighlights.length > 0) {
    const hlText = pageHighlights
      .map(
        (h) =>
          `- "${h.selectedText.slice(0, 160)}"${h.note.trim() ? ` (Note: ${h.note.slice(0, 160)})` : ""}`
      )
      .join("\n");
    lines.push(
      locale === "vi"
        ? `Highlight của người đọc ngay trên trang này:\n${hlText}`
        : `Reader highlights on this page:\n${hlText}`
    );
  }

  if (pageBookmarks.length > 0) {
    const bmText = pageBookmarks
      .map((b) => `- ${b.title}${b.note ? `: ${b.note.slice(0, 120)}` : ""}`)
      .join("\n");
    lines.push(
      locale === "vi"
        ? `Bookmark trên trang này:\n${bmText}`
        : `Bookmarks on this page:\n${bmText}`
    );
  }

  const citation: ChatCitation | null =
    unitChunks.length > 0
      ? {
          unitIndex: currentUnit,
          unitLabel,
          heading: heading || unitChunks[0].heading || "",
          snippet: unitChunks[0].content.slice(0, 180),
        }
      : null;

  return {
    block: `\n\n${lines.join("\n")}`,
    citation,
  };
}

export function buildPinnedContextBlock(opts: {
  documentId: string;
  pinnedContexts: PinnedContextItem[];
  locale: "vi" | "en";
}): { block: string; citations: ChatCitation[] } {
  const { documentId, pinnedContexts, locale } = opts;
  if (!pinnedContexts || pinnedContexts.length === 0) {
    return { block: "", citations: [] };
  }

  const db = getDb();
  const sections: string[] = [];
  const citations: ChatCitation[] = [];
  const seenUnits = new Set<number>();

  for (const pin of pinnedContexts.slice(0, 10)) {
    if (pin.kind === "unit" || pin.kind === "toc") {
      const start = Math.max(1, pin.unitIndex ?? 1);
      const end = Math.min(start + 2, Math.max(start, pin.endUnitIndex ?? start));
      const chunks = getChunksForUnitRange(documentId, start, end);
      if (chunks.length === 0) continue;
      const body = truncateByBudget(
        chunks.map((c) => c.content).join("\n"),
        2800
      );
      sections.push(
        `### [@${pin.label}] (unitIndex=${start}${end > start ? `..${end}` : ""})\n${body}`
      );
      for (const c of chunks) {
        if (!seenUnits.has(c.unitIndex)) {
          seenUnits.add(c.unitIndex);
          citations.push({
            unitIndex: c.unitIndex,
            unitLabel: c.unitLabel,
            heading: c.heading || "",
            snippet: c.content.slice(0, 180),
          });
        }
      }
    } else if (pin.kind === "note" && pin.refId) {
      const note = db
        .select()
        .from(schema.notes)
        .where(eq(schema.notes.id, pin.refId))
        .get();
      if (note) {
        sections.push(
          `### [@Note: ${note.title || pin.label}]${note.unitLabel ? ` (${note.unitLabel})` : ""}\n${note.content.slice(0, 2200)}`
        );
      }
    } else if (pin.kind === "highlight" && pin.refId) {
      const hl = db
        .select()
        .from(schema.highlights)
        .where(
          and(
            eq(schema.highlights.id, pin.refId),
            eq(schema.highlights.documentId, documentId)
          )
        )
        .get();
      if (hl) {
        sections.push(
          `### [@Highlight: ${hl.unitLabel}]\n"${hl.selectedText.slice(0, 800)}"${hl.note ? `\nNote: ${hl.note.slice(0, 400)}` : ""}`
        );
        if (!seenUnits.has(hl.unitIndex)) {
          seenUnits.add(hl.unitIndex);
          citations.push({
            unitIndex: hl.unitIndex,
            unitLabel: hl.unitLabel,
            heading: "",
            snippet: hl.selectedText.slice(0, 180),
          });
        }
      }
    }
  }

  if (sections.length === 0) {
    return { block: "", citations: [] };
  }

  const header =
    locale === "vi"
      ? "NGỮ CẢNH NGƯỜI DÙNG GHIM TRỰC TIẾP (@mention — ưu tiên cao):"
      : "USER-PINNED CONTEXTS (@mention — high priority):";
  const body = truncateByBudget(sections.join("\n\n"), 9000);
  return {
    block: `\n\n${header}\n${body}`,
    citations,
  };
}
