import { tool, type ToolSet } from "ai";
import { z } from "zod";
import { buildNoteTools } from "./note-tools";
import { safeJsonParse } from "@/lib/utils";
import type { TocItem } from "@/lib/adapters/types";
import {
  getChunksForUnitRange,
  hybridRetrieve,
  searchDocumentExact,
  truncateByBudget,
} from "@/lib/ai/retrieval";
import {
  buildAnnotationsTool,
  buildDocumentProposalTools,
  buildNavigateViewerTool,
} from "./document-toolsHelpers";

export interface DiscoveredUnitCitation {
  unitIndex: number;
  unitLabel: string;
  heading?: string;
  snippet: string;
}

export interface BuildDocumentToolsOptions {
  documentId: string;
  totalUnits: number;
  tocJson: string;
  locale: "vi" | "en";
  providerId?: string;
  onDiscoveredUnits?: (units: DiscoveredUnitCitation[]) => void;
}

function buildReadUnitsTool(opts: BuildDocumentToolsOptions) {
  const { documentId, totalUnits, locale, onDiscoveredUnits } = opts;
  return tool({
    description:
      locale === "vi"
        ? `Đọc nội dung nguyên văn của 1 hoặc tối đa 3 trang/mục liên tiếp trong tài liệu (từ 1 đến ${totalUnits}). Dùng khi cần kiểm tra trang trước/sau, so sánh trang hoặc đọc đầy đủ một mục.`
        : `Read verbatim text of 1 to 3 consecutive pages/units in the document (range 1..${totalUnits}). Use to inspect specific pages, compare sections, or verify quotes.`,
    inputSchema: z.object({
      startUnit: z
        .number()
        .int()
        .min(1)
        .max(Math.max(1, totalUnits))
        .describe("Starting 1-based page/unit number."),
      endUnit: z
        .number()
        .int()
        .min(1)
        .max(Math.max(1, totalUnits))
        .optional()
        .describe("Optional ending page/unit number (at most startUnit + 2)."),
    }),
    execute: async ({ startUnit, endUnit }) => {
      const clampedStart = Math.max(1, Math.min(totalUnits, startUnit));
      const clampedEnd = Math.max(
        clampedStart,
        Math.min(totalUnits, clampedStart + 2, endUnit ?? clampedStart)
      );
      const chunks = getChunksForUnitRange(documentId, clampedStart, clampedEnd);
      const byUnit = new Map<
        number,
        { unitIndex: number; unitLabel: string; heading: string; text: string }
      >();
      for (const c of chunks) {
        const prev = byUnit.get(c.unitIndex);
        if (prev) {
          prev.text += `\n${c.content}`;
        } else {
          byUnit.set(c.unitIndex, {
            unitIndex: c.unitIndex,
            unitLabel: c.unitLabel,
            heading: c.heading || "",
            text: c.content,
          });
        }
      }
      const units = Array.from(byUnit.values()).map((u) => ({
        ...u,
        text: truncateByBudget(u.text, 3200),
      }));
      onDiscoveredUnits?.(
        units.map((u) => ({
          unitIndex: u.unitIndex,
          unitLabel: u.unitLabel,
          heading: u.heading || "",
          snippet: u.text.slice(0, 180),
        }))
      );
      return {
        ok: true,
        summary:
          locale === "vi"
            ? `Đã đọc ${clampedStart === clampedEnd ? `Trang/Mục ${clampedStart}` : `Trang/Mục ${clampedStart}–${clampedEnd}`}`
            : `Read unit ${clampedStart === clampedEnd ? clampedStart : `${clampedStart}–${clampedEnd}`}`,
        units,
      };
    },
  });
}

function buildSearchExactTool(opts: BuildDocumentToolsOptions) {
  const { documentId, locale, onDiscoveredUnits } = opts;
  return tool({
    description:
      locale === "vi"
        ? "Tìm kiếm chính xác cụm từ, thuật ngữ, tên riêng hoặc công thức trong toàn bộ tài liệu và trả về số trang cùng đoạn trích."
        : "Exact substring/term search across the entire document returning matching page numbers and snippets.",
    inputSchema: z.object({
      query: z.string().min(2).max(200),
      maxHits: z.number().int().min(1).max(12).optional().default(6),
    }),
    execute: async ({ query, maxHits }) => {
      const res = searchDocumentExact(documentId, query, maxHits ?? 6);
      const hits = res.hits.map((h) => ({
        unitIndex: h.unitIndex,
        unitLabel: h.unitLabel,
        heading: h.heading,
        occurrences: h.matchCount,
        snippet: h.snippets[0] || "",
      }));
      onDiscoveredUnits?.(
        hits.map((h) => ({
          unitIndex: h.unitIndex,
          unitLabel: h.unitLabel,
          heading: h.heading || "",
          snippet: h.snippet.slice(0, 180),
        }))
      );
      return {
        ok: true,
        summary:
          locale === "vi"
            ? `Tìm chính xác "${query}": ${res.totalMatches} khớp ở ${hits.length} trang`
            : `Exact search "${query}": ${res.totalMatches} matches across ${hits.length} units`,
        totalMatches: res.totalMatches,
        hits,
      };
    },
  });
}

function buildSearchSemanticTool(opts: BuildDocumentToolsOptions) {
  const { documentId, locale, providerId, onDiscoveredUnits } = opts;
  return tool({
    description:
      locale === "vi"
        ? "Tra cứu ngữ nghĩa (Hybrid FTS5 + Vector) trên toàn tài liệu để tìm các khái niệm liên quan ở những chương khác."
        : "Hybrid semantic + keyword retrieval across the whole document for related concepts in other chapters.",
    inputSchema: z.object({
      query: z.string().min(2).max(300),
      topK: z.number().int().min(1).max(8).optional().default(5),
    }),
    execute: async ({ query, topK }) => {
      const chunks = await hybridRetrieve(documentId, query, topK ?? 5, {
        expandNeighbors: false,
        enableRerank: false,
        providerId,
      });
      const hits = chunks.map((c) => ({
        unitIndex: c.unitIndex,
        unitLabel: c.unitLabel,
        heading: c.heading || "",
        content: c.content.slice(0, 900),
      }));
      onDiscoveredUnits?.(
        hits.map((h) => ({
          unitIndex: h.unitIndex,
          unitLabel: h.unitLabel,
          heading: h.heading || "",
          snippet: h.content.slice(0, 180),
        }))
      );
      return {
        ok: true,
        summary:
          locale === "vi"
            ? `Tra cứu ngữ nghĩa "${query}": ${hits.length} đoạn liên quan`
            : `Semantic search "${query}": ${hits.length} relevant passages`,
        hits,
      };
    },
  });
}

function buildOutlineTool(opts: BuildDocumentToolsOptions) {
  const { totalUnits, tocJson, locale } = opts;
  return tool({
    description:
      locale === "vi"
        ? "Lấy cấu trúc mục lục (TOC) đầy đủ của tài liệu kèm số trang tương ứng."
        : "Retrieve the full Table of Contents (TOC) with unit/page numbers.",
    inputSchema: z.object({}),
    execute: async () => {
      const toc = safeJsonParse<TocItem[]>(tocJson, []);
      return {
        ok: true,
        summary:
          locale === "vi"
            ? `Mục lục gồm ${toc.length} mục`
            : `Outline has ${toc.length} entries`,
        totalUnits,
        outline: toc.slice(0, 80).map((t) => ({
          title: t.title,
          unitIndex: t.unitIndex,
          level: t.level,
        })),
      };
    },
  });
}

export function buildDocumentReadTools(
  opts: BuildDocumentToolsOptions
): ToolSet {
  const { documentId, totalUnits, locale } = opts;

  return {
    read_document_units: buildReadUnitsTool(opts),
    search_document_exact: buildSearchExactTool(opts),
    search_document_semantic: buildSearchSemanticTool(opts),
    get_document_outline: buildOutlineTool(opts),
    read_user_annotations: buildAnnotationsTool(opts),
    navigate_viewer_to_passage: buildNavigateViewerTool(opts),
    ...buildNoteTools({ locale, documentId, totalUnits, read: true, write: true }),
    ...buildDocumentProposalTools(opts),
  };
}
