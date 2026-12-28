import { tool, type ToolSet } from "ai";
import { z } from "zod";
import {
  createBookmark,
  deleteBookmark,
  listBookmarksByDocument,
} from "@/features/bookmarks/server";
import {
  getDocumentDetailById,
  importLibraryUrl,
  listLibraryDocumentsWithStats,
  refreshWebDocument,
  runBulkDocumentAction,
} from "@/features/library/server";
import { redetectDocumentToc } from "@/features/toc/server";
import { ocrPdfPageWithVision } from "@/features/vision/server";

export interface LibraryIngestionToolsOptions {
  locale: "vi" | "en";
  documentId?: string;
  providerId?: string;
  allowWrites?: boolean;
}

export function buildLibraryIngestionDomainTools(
  opts: LibraryIngestionToolsOptions
): ToolSet {
  const isVi = opts.locale === "vi";
  const allowWrites = opts.allowWrites !== false;

  const readTools: ToolSet = {
    list_library_documents_overview: tool({
      description: isVi
        ? "Liệt kê tài liệu trong Thư viện PageWise kèm thư mục, thẻ (tags), tiến độ đọc, loại tệp và số thẻ Flashcard/Ghi chú."
        : "List documents in the PageWise Library with folders, tags, reading progress, file types, and flashcard/note stats.",
      inputSchema: z.object({
        query: z.string().max(160).optional(),
        folder: z.string().max(120).optional(),
        tag: z.string().max(80).optional(),
        limit: z.number().int().min(1).max(40).optional().default(20),
      }),
      execute: async ({ query, folder, tag, limit }) => {
        const { documents: allDocs, stats } = listLibraryDocumentsWithStats();
        let docs = allDocs;
        if (query?.trim()) {
          const q = query.trim().toLowerCase();
          docs = docs.filter(
            (d) =>
              d.title.toLowerCase().includes(q) ||
              (d.author ?? "").toLowerCase().includes(q)
          );
        }
        if (folder?.trim()) {
          const f = folder.trim().toLowerCase();
          docs = docs.filter((d) => (d.folder ?? "").toLowerCase() === f);
        }
        if (tag?.trim()) {
          const t = tag.trim().toLowerCase();
          docs = docs.filter((d) =>
            (d.tags ?? []).some((x) => x.toLowerCase() === t)
          );
        }
        const sliced = docs.slice(0, limit ?? 20);
        return {
          ok: true,
          totalMatched: docs.length,
          stats,
          summary: isVi
            ? `${sliced.length}/${docs.length} tài liệu trong Thư viện`
            : `${sliced.length}/${docs.length} document(s) in Library`,
          documents: sliced.map((d) => ({
            id: d.id,
            title: d.title,
            author: d.author,
            fileType: d.fileType,
            folder: d.folder,
            tags: d.tags,
            totalUnits: d.totalUnits,
            currentUnit: d.currentUnit,
            flashcardCount: d.flashcardCount,
            highlightCount: d.highlightCount,
          })),
        };
      },
    }),

    list_document_bookmarks: tool({
      description: isVi
        ? "Liệt kê tất cả dấu trang (Bookmarks) của một tài liệu."
        : "List all saved bookmarks for a document.",
      inputSchema: z.object({
        documentId: z.string().min(1).max(160).optional(),
      }),
      execute: async ({ documentId }) => {
        const target = documentId ?? opts.documentId;
        if (!target) return { ok: false, error: "documentId is required." };
        const bookmarks = listBookmarksByDocument(target);
        return {
          ok: true,
          summary: isVi ? `${bookmarks.length} dấu trang` : `${bookmarks.length} bookmark(s)`,
          bookmarks,
        };
      },
    }),

    inspect_document_toc: tool({
      description: isVi
        ? "Đọc mục lục (TOC) và thông tin cấu trúc của bất kỳ tài liệu nào trong thư viện theo documentId."
        : "Inspect the Table of Contents (TOC) and metadata of any document in the library by documentId.",
      inputSchema: z.object({
        documentId: z.string().min(1).max(160).optional(),
      }),
      execute: async ({ documentId }) => {
        const target = documentId ?? opts.documentId;
        if (!target) return { ok: false, error: "documentId is required." };
        const detail = getDocumentDetailById(target);
        if (!detail) return { ok: false, error: `Document not found: ${target}` };
        return {
          ok: true,
          documentId: detail.id,
          title: detail.title,
          totalUnits: detail.totalUnits,
          toc: detail.toc,
          summary: `${detail.title} (${detail.toc.length} TOC entries)`,
        };
      },
    }),
  };

  if (!allowWrites) return readTools;

  return {
    ...readTools,
    import_library_url: tool({
      description: isVi
        ? "Nhập một bài viết web, tài liệu hoặc video YouTube (URL công khai an toàn) trực tiếp vào Thư viện PageWise (qua bộ lọc chống SSRF)."
        : "Import a public web article, forum thread, or YouTube video URL directly into the PageWise Library (SSRF-protected).",
      inputSchema: z.object({
        url: z.string().url().max(2000),
        folder: z.string().max(120).optional(),
        tags: z.array(z.string().max(40)).max(12).optional(),
      }),
      execute: async ({ url, folder, tags }) => {
        const imported = await importLibraryUrl({
          url,
          folder: folder ?? "",
          tags: tags ?? [],
          renderMode: "auto",
          duplicateAction: "check",
        });
        if (imported.duplicate && imported.existing) {
          return {
            ok: true,
            duplicate: true,
            documentId: imported.existing.id,
            title: imported.existing.title,
            readerUrl: `/reader/${imported.existing.id}`,
            summary: isVi
              ? `Tài liệu "${imported.existing.title}" đã tồn tại trong Thư viện`
              : `Document "${imported.existing.title}" already exists in Library`,
          };
        }
        return {
          ok: true,
          documentId: imported.id,
          title: imported.title,
          fileType: imported.fileType,
          totalUnits: imported.totalUnits,
          chunkCount: imported.chunkCount,
          readerUrl: `/reader/${imported.id}`,
          summary: isVi
            ? `Đã nhập "${imported.title}" vào Thư viện`
            : `Imported "${imported.title}" into Library`,
        };
      },
    }),

    refresh_web_document: tool({
      description: isVi
        ? "Cập nhật lại nội dung mới nhất cho một tài liệu web đã nhập trong Thư viện."
        : "Refresh a previously imported web document with the latest page content.",
      inputSchema: z.object({
        documentId: z.string().min(1).max(160),
      }),
      execute: async ({ documentId }) => {
        const refreshed = await refreshWebDocument(documentId, opts.locale);
        return {
          ok: true,
          document: refreshed,
          summary: isVi ? "Đã làm mới tài liệu web" : "Refreshed web document",
        };
      },
    }),

    bulk_organize_documents: tool({
      description: isVi
        ? "Tổ chức hàng loạt nhiều tài liệu trong Thư viện: gán thư mục hoặc thêm/xóa thẻ (tags) (không xóa tệp)."
        : "Bulk-organize multiple Library documents: move to a folder or add/remove tags (non-destructive).",
      inputSchema: z.object({
        ids: z.array(z.string().min(1).max(160)).min(1).max(50),
        action: z.enum(["move_folder", "add_tags", "remove_tags"]),
        folder: z.string().max(120).optional(),
        tags: z.array(z.string().max(60)).max(20).optional(),
      }),
      execute: async ({ ids, action, folder, tags }) => {
        const res = runBulkDocumentAction({ ids, action, folder, tags });
        return {
          ok: true,
          ...res,
          summary: isVi
            ? `Đã cập nhật ${res.affected} tài liệu (${action})`
            : `Updated ${res.affected} document(s) (${action})`,
        };
      },
    }),

    create_document_bookmark: tool({
      description: isVi
        ? "Tạo trực tiếp một dấu trang (Bookmark) tại một trang/mục cụ thể của tài liệu."
        : "Directly create a bookmark on a specific document unit.",
      inputSchema: z.object({
        documentId: z.string().min(1).max(160).optional(),
        unitIndex: z.number().int().min(1),
        title: z.string().trim().min(1).max(180),
        note: z.string().max(800).optional(),
      }),
      execute: async ({ documentId, unitIndex, title, note }) => {
        const target = documentId ?? opts.documentId;
        if (!target) return { ok: false, error: "documentId is required." };
        const bm = createBookmark({
          documentId: target,
          unitIndex,
          unitLabel: isVi ? `Trang/Mục ${unitIndex}` : `Unit ${unitIndex}`,
          title,
          note: note ?? "",
        });
        return {
          ok: true,
          bookmark: bm,
          summary: isVi ? `Đã tạo dấu trang "${bm.title}"` : `Created bookmark "${bm.title}"`,
        };
      },
    }),

    delete_document_bookmark: tool({
      description: isVi
        ? "Xóa một dấu trang (Bookmark) theo ID (yêu cầu người dùng phê duyệt)."
        : "Delete a bookmark by ID (requires user approval).",
      inputSchema: z.object({
        bookmarkId: z.string().min(1).max(160),
      }),
      execute: async ({ bookmarkId }) => {
        const ok = deleteBookmark(bookmarkId);
        return ok
          ? { ok: true, summary: isVi ? "Đã xóa dấu trang" : "Deleted bookmark" }
          : { ok: false, error: "Bookmark not found." };
      },
    }),

    redetect_document_toc: tool({
      description: isVi
        ? "Tự động phân tích và nhận diện lại mục lục (TOC) cho một tài liệu."
        : "Re-detect the Table of Contents (TOC) structure for a document.",
      inputSchema: z.object({
        documentId: z.string().min(1).max(160).optional(),
        useAi: z.boolean().optional().default(false),
      }),
      execute: async ({ documentId, useAi }) => {
        const target = documentId ?? opts.documentId;
        if (!target) return { ok: false, error: "documentId is required." };
        const res = await redetectDocumentToc({
          documentId: target,
          mode: useAi ? "ai" : "algorithm",
          locale: opts.locale,
        });
        return {
          ok: true,
          tocCount: res.toc.length,
          summary: isVi
            ? `Đã nhận diện lại ${res.toc.length} mục lục`
            : `Re-detected ${res.toc.length} TOC entries`,
          toc: res.toc.slice(0, 40),
        };
      },
    }),

    ocr_document_page: tool({
      description: isVi
        ? "Chạy Vision OCR cho một trang PDF bị scan (dùng ảnh trang dạng dataUrl) và lưu kết quả text vào tài liệu."
        : "Run Vision OCR on a scanned PDF page (using a page image dataUrl) and persist the extracted text.",
      inputSchema: z.object({
        documentId: z.string().min(1).max(160).optional(),
        pageIndex: z.number().int().min(1),
        imageDataUrl: z.string().min(20),
      }),
      execute: async ({ documentId, pageIndex, imageDataUrl }) => {
        const target = documentId ?? opts.documentId;
        if (!target) return { ok: false, error: "documentId is required." };
        const res = await ocrPdfPageWithVision(target, {
          unitIndex: pageIndex,
          unitLabel: isVi ? `Trang ${pageIndex}` : `Page ${pageIndex}`,
          imageDataUrl,
          locale: opts.locale,
          providerId: opts.providerId,
        });
        return {
          ok: true,
          pageIndex,
          extractedChars: res.extractedChars,
          chunksCreated: res.chunksCreated,
          ocrStatus: res.ocrStatus,
          remainingScannedPages: res.remainingScannedPages,
          summary: isVi
            ? `Đã OCR trang ${pageIndex} (${res.extractedChars} ký tự, ${res.chunksCreated} đoạn)`
            : `OCR completed for page ${pageIndex} (${res.extractedChars} chars, ${res.chunksCreated} chunks)`,
        };
      },
    }),
  };
}
