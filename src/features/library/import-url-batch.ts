import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { ApiError } from "@/shared/api/route-handler";
import { importLibraryUrl, type ImportUrlResult } from "./import-url";
import type { BatchImportUrlInput } from "./schemas";

export async function refreshWebDocument(
  docId: string,
  locale: "vi" | "en",
  signal?: AbortSignal
): Promise<ImportUrlResult> {
  const db = getDb();
  const doc = db
    .select({
      id: schema.documents.id,
      sourceUrl: schema.documents.sourceUrl,
      folder: schema.documents.folder,
      tagsJson: schema.documents.tagsJson,
    })
    .from(schema.documents)
    .where(eq(schema.documents.id, docId))
    .get();
  if (!doc) throw new ApiError(404, "Document not found");
  if (!doc.sourceUrl) {
    throw new ApiError(
      400,
      locale === "vi"
        ? "Tài liệu không có liên kết gốc để cập nhật."
        : "Document has no source URL to refresh."
    );
  }
  const result = await importLibraryUrl(
    {
      url: doc.sourceUrl,
      renderMode: "auto",
      folder: doc.folder,
      tags: [],
      duplicateAction: "update",
      existingDocId: doc.id,
    },
    locale,
    signal
  );
  if ("duplicate" in result && result.duplicate) {
    throw new ApiError(500, "Unexpected duplicate response during refresh");
  }
  return result as ImportUrlResult;
}

export interface BatchImportItemResult {
  url: string;
  status: "created" | "updated" | "duplicate" | "failed";
  id?: string;
  title?: string;
  error?: string;
}

export async function batchImportUrls(
  input: BatchImportUrlInput,
  locale: "vi" | "en",
  signal?: AbortSignal
): Promise<{ items: BatchImportItemResult[] }> {
  const results: BatchImportItemResult[] = [];
  const deduped = Array.from(new Set(input.urls.map((u) => u.trim()).filter(Boolean))).slice(0, 20);

  for (const rawUrl of deduped) {
    if (signal?.aborted) break;
    try {
      const action =
        input.duplicateAction === "skip"
          ? "check"
          : input.duplicateAction === "update"
            ? "update"
            : "create";
      const res = await importLibraryUrl(
        {
          url: rawUrl,
          renderMode: input.renderMode,
          folder: input.folder,
          tags: input.tags,
          duplicateAction: action,
          maxComments: input.maxComments,
          maxForumPages: input.maxForumPages,
          archiveImages: input.archiveImages,
          autoClassify: input.autoClassify,
        },
        locale,
        signal
      );
      if (res.duplicate && res.existing) {
        results.push({
          url: rawUrl,
          status: "duplicate",
          id: res.existing.id,
          title: res.existing.title,
        });
      } else {
        results.push({
          url: rawUrl,
          status: res.updated ? "updated" : "created",
          id: res.id,
          title: res.title,
        });
      }
    } catch (err) {
      results.push({
        url: rawUrl,
        status: "failed",
        error: err instanceof Error ? err.message : "Failed to import",
      });
    }
  }
  return { items: results };
}
