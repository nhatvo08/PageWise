import { tool, type ToolSet } from "ai";
import { desc, eq, like, or } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/db";
import type { TocItem } from "@/lib/adapters/types";
import {
  getChunksForUnitRange,
  hybridRetrieve,
  searchDocumentExact,
  truncateByBudget,
} from "@/lib/ai/retrieval";
import { safeJsonParse } from "@/lib/utils";

function buildSearchLibraryTool(
  isVi: boolean,
  providerId?: string,
  currentDocumentId?: string
) {
  return tool({
    description: isVi
      ? "Tra cứu chéo toàn bộ thư viện tài liệu/sách trong PageWise (kể cả tài liệu khác ngoài tài liệu đang mở) theo từ khóa hoặc ngữ nghĩa."
      : "Search across all documents in the user's PageWise library (including other books/papers) by keyword or semantics.",
    inputSchema: z.object({
      query: z.string().min(1).max(300),
      limit: z.number().int().min(1).max(6).optional().default(4),
    }),
    execute: async ({ query, limit }) => {
      const db = getDb();
      const pattern = `%${query.trim()}%`;
      const docSelect = {
        id: schema.documents.id,
        title: schema.documents.title,
        author: schema.documents.author,
        folder: schema.documents.folder,
        tagsJson: schema.documents.tagsJson,
        totalUnits: schema.documents.totalUnits,
      };
      const matchedDocs = db
        .select(docSelect)
        .from(schema.documents)
        .where(
          or(
            like(schema.documents.title, pattern),
            like(schema.documents.author, pattern),
            like(schema.documents.folder, pattern)
          )
        )
        .orderBy(desc(schema.documents.lastOpenedAt))
        .limit(limit ?? 4)
        .all();

      const candidates =
        matchedDocs.length > 0
          ? matchedDocs
          : db
              .select(docSelect)
              .from(schema.documents)
              .orderBy(desc(schema.documents.lastOpenedAt))
              .limit(Math.min(limit ?? 4, 4))
              .all();

      const hits = [];
      for (const doc of candidates) {
        const chunks = await hybridRetrieve(doc.id, query, 2, {
          expandNeighbors: false,
          providerId,
        }).catch(() => []);
        hits.push({
          documentId: doc.id,
          title: doc.title,
          author: doc.author || "",
          folder: doc.folder || "",
          tags: safeJsonParse<string[]>(doc.tagsJson, []),
          totalUnits: doc.totalUnits,
          isCurrent: doc.id === currentDocumentId,
          snippets: chunks.map((c) => ({
            unitIndex: c.unitIndex,
            unitLabel: c.unitLabel,
            snippet: c.content.slice(0, 280),
          })),
        });
      }

      return {
        ok: true,
        summary: isVi
          ? `Tìm thấy ${hits.length} tài liệu trong thư viện`
          : `Found ${hits.length} library document(s)`,
        hits,
      };
    },
  });
}

function buildInspectDocumentTool(isVi: boolean) {
  return tool({
    description: isVi
      ? "Xem mục lục (TOC), thư mục, thẻ tag và đọc nhanh 1–3 trang liên tiếp của bất kỳ tài liệu nào theo documentId."
      : "Inspect full TOC, folder, tags, and optionally read 1–3 consecutive units of any document by documentId.",
    inputSchema: z.object({
      documentId: z.string().min(1).max(160),
      startUnit: z.number().int().min(1).optional(),
      endUnit: z.number().int().min(1).optional(),
    }),
    execute: async ({ documentId, startUnit, endUnit }) => {
      const doc = getDb()
        .select()
        .from(schema.documents)
        .where(eq(schema.documents.id, documentId))
        .get();
      if (!doc) {
        return {
          ok: false,
          error: isVi ? "Không tìm thấy tài liệu." : "Document not found.",
        };
      }
      const toc = safeJsonParse<TocItem[]>(doc.tocJson, []);
      let units: Array<{ unitIndex: number; unitLabel: string; text: string }> =
        [];
      if (startUnit) {
        const s = Math.max(1, Math.min(doc.totalUnits, startUnit));
        const e = Math.max(s, Math.min(doc.totalUnits, s + 2, endUnit ?? s));
        const chunks = getChunksForUnitRange(doc.id, s, e);
        const map = new Map<
          number,
          { unitIndex: number; unitLabel: string; text: string }
        >();
        for (const c of chunks) {
          const prev = map.get(c.unitIndex);
          if (prev) prev.text += `\n${c.content}`;
          else {
            map.set(c.unitIndex, {
              unitIndex: c.unitIndex,
              unitLabel: c.unitLabel,
              text: c.content,
            });
          }
        }
        units = Array.from(map.values()).map((u) => ({
          ...u,
          text: truncateByBudget(u.text, 2800),
        }));
      }
      return {
        ok: true,
        summary: isVi
          ? `Đã kiểm tra "${doc.title}" (${doc.totalUnits} trang)`
          : `Inspected "${doc.title}" (${doc.totalUnits} units)`,
        document: {
          id: doc.id,
          title: doc.title,
          author: doc.author || "",
          folder: doc.folder || "",
          tags: safeJsonParse<string[]>(doc.tagsJson, []),
          totalUnits: doc.totalUnits,
          currentUnit: doc.currentUnit,
          readingProgress: Math.round(doc.readingProgress * 100),
        },
        outline: toc.slice(0, 60).map((t) => ({
          title: t.title,
          unitIndex: t.unitIndex,
          level: t.level,
        })),
        units,
      };
    },
  });
}

function buildSearchOtherDocumentExactTool(isVi: boolean) {
  return tool({
    description: isVi
      ? "Tìm kiếm cụm từ chính xác trong một tài liệu bất kỳ theo documentId."
      : "Run an exact substring search inside any document by documentId.",
    inputSchema: z.object({
      documentId: z.string().min(1).max(160),
      query: z.string().min(2).max(200),
      maxHits: z.number().int().min(1).max(10).optional().default(5),
    }),
    execute: async ({ documentId, query, maxHits }) => {
      const res = searchDocumentExact(documentId, query, maxHits ?? 5);
      return {
        ok: true,
        summary: isVi
          ? `Tìm chính xác "${query}": ${res.totalMatches} khớp`
          : `Exact search "${query}": ${res.totalMatches} match(es)`,
        totalMatches: res.totalMatches,
        hits: res.hits.map((h) => ({
          unitIndex: h.unitIndex,
          unitLabel: h.unitLabel,
          snippet: h.snippets[0] || "",
        })),
      };
    },
  });
}

export function buildWorkspaceLibraryTools(opts: {
  isVi: boolean;
  providerId?: string;
  currentDocumentId?: string;
}): ToolSet {
  const { isVi, providerId, currentDocumentId } = opts;
  return {
    search_workspace_library: buildSearchLibraryTool(
      isVi,
      providerId,
      currentDocumentId
    ),
    inspect_document_details: buildInspectDocumentTool(isVi),
    search_other_document_exact: buildSearchOtherDocumentExactTool(isVi),
  };
}
