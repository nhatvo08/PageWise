import fs from "fs";
import path from "path";
import { eq, inArray } from "drizzle-orm";
import { generateText } from "ai";
import { z } from "zod";
import { extractWebMeta, type WebDocumentMeta } from "@/core";
import { getDb, getSqlite, getUploadsDir, resolveUploadFilePath, schema } from "@/db";
import { deleteVecChunksForDocument } from "@/db/vec";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { generateStructuredJson } from "@/lib/ai/structured";
import { normalizeCanonicalUrl } from "@/lib/adapters/web";
import type { RenderedSection } from "@/lib/adapters/types";
import { safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import type { BulkDocumentActionInput } from "./schemas";

export interface DuplicateDocumentMatch {
  id: string;
  title: string;
  sourceUrl: string;
  totalUnits: number;
  lastOpenedAt: number;
}

export function findDocumentBySourceUrl(rawUrl: string): DuplicateDocumentMatch | null {
  const target = normalizeCanonicalUrl(rawUrl);
  if (!target) return null;
  const db = getDb();
  const rows = db
    .select({
      id: schema.documents.id,
      title: schema.documents.title,
      sourceUrl: schema.documents.sourceUrl,
      totalUnits: schema.documents.totalUnits,
      lastOpenedAt: schema.documents.lastOpenedAt,
    })
    .from(schema.documents)
    .all();

  for (const row of rows) {
    if (!row.sourceUrl) continue;
    if (normalizeCanonicalUrl(row.sourceUrl) === target) {
      return {
        id: row.id,
        title: row.title,
        sourceUrl: row.sourceUrl,
        totalUnits: row.totalUnits,
        lastOpenedAt: row.lastOpenedAt,
      };
    }
  }
  return null;
}

const classifySchema = z.object({
  folder: z.string().max(80).optional().default(""),
  tags: z.array(z.string().max(40)).max(5).optional().default([]),
});

export async function classifyWebDocumentWithAi(params: {
  title: string;
  excerpt: string;
  domain: string;
  locale: "vi" | "en";
}): Promise<{ folder: string; tags: string[] }> {
  try {
    const runtime = resolveAiTaskRuntime("webAutoClassify", { locale: params.locale });
    if (!runtime.config) return { folder: "", tags: [] };
    const db = getDb();
    const existingFolders = Array.from(
      new Set(
        db
          .select({ folder: schema.documents.folder })
          .from(schema.documents)
          .all()
          .map((r) => r.folder.trim())
          .filter(Boolean)
      )
    ).slice(0, 25);

    const model = createLanguageModelFromConfig(runtime.config);
    const { data } = await generateStructuredJson({
      model,
      providerType: runtime.config.providerType,
      providerConfig: runtime.config,
      schema: classifySchema,
      temperature: 0.15,
      maxOutputTokens: 256,
      maxRetries: 0,
      timeoutMs: 20_000,
      system:
        params.locale === "vi"
          ? "Phân loại tài liệu web vào thư mục ngắn gọn và 2-4 thẻ chủ đề. Ưu tiên dùng tên thư mục đã tồn tại nếu phù hợp. Chỉ trả JSON."
          : "Classify a web document into a concise folder and 2-4 lowercase topic tags. Reuse an existing folder if it fits. Return JSON only.",
      prompt: `Title: ${params.title}\nDomain: ${params.domain}\nExcerpt: ${params.excerpt.slice(0, 600)}\nExisting folders: ${existingFolders.join(", ") || "(none)"}`,
    });
    return {
      folder: data.folder.trim(),
      tags: data.tags
        .map((t) => t.trim().toLowerCase().replace(/^#+/, ""))
        .filter((t) => t.length >= 2 && t.length <= 40),
    };
  } catch {
    return { folder: "", tags: [] };
  }
}

export function runBulkDocumentAction(input: BulkDocumentActionInput) {
  const db = getDb();
  const sqlite = getSqlite();
  const ids = Array.from(new Set(input.ids));
  const docs = db
    .select({
      id: schema.documents.id,
      filePath: schema.documents.filePath,
      tagsJson: schema.documents.tagsJson,
    })
    .from(schema.documents)
    .where(inArray(schema.documents.id, ids))
    .all();

  if (docs.length === 0) return { affected: 0 };

  if (input.action === "delete") {
    const deleteTx = sqlite.transaction(() => {
      for (const doc of docs) {
        db.update(schema.notes)
          .set({ unitIndex: null, unitLabel: "" })
          .where(eq(schema.notes.documentId, doc.id))
          .run();
        db.delete(schema.documents).where(eq(schema.documents.id, doc.id)).run();
        deleteVecChunksForDocument(sqlite, doc.id);
      }
    });
    deleteTx();

    for (const doc of docs) {
      const resolvedPath = resolveUploadFilePath(doc.filePath);
      if (resolvedPath) {
        try {
          fs.unlinkSync(resolvedPath);
        } catch {
          // ignore cleanup
        }
      }
      try {
        const mediaDir = path.join(getUploadsDir(), `${doc.id}_media`);
        if (fs.existsSync(mediaDir)) {
          fs.rmSync(mediaDir, { recursive: true, force: true });
        }
      } catch {
        // ignore cleanup
      }
    }
    return { affected: docs.length };
  }

  if (input.action === "move_folder") {
    const folder = (input.folder || "").trim();
    db.update(schema.documents)
      .set({ folder })
      .where(inArray(schema.documents.id, docs.map((d) => d.id)))
      .run();
    return { affected: docs.length };
  }

  const targetTags = (input.tags || []).map((t) => t.trim()).filter(Boolean);
  if (targetTags.length === 0) return { affected: 0 };

  const tagTx = sqlite.transaction(() => {
    for (const doc of docs) {
      const current = safeJsonParse<string[]>(doc.tagsJson, []);
      const next =
        input.action === "add_tags"
          ? Array.from(new Set([...current, ...targetTags])).slice(0, 20)
          : current.filter((t) => !targetTags.includes(t));
      db.update(schema.documents)
        .set({ tagsJson: JSON.stringify(next) })
        .where(eq(schema.documents.id, doc.id))
        .run();
    }
  });
  tagTx();
  return { affected: docs.length };
}

export async function summarizeWebDiscussion(
  docId: string,
  locale: "vi" | "en",
  force = false
): Promise<{ markdown: string; generatedAt: number; cached: boolean }> {
  const db = getDb();
  const doc = db
    .select()
    .from(schema.documents)
    .where(eq(schema.documents.id, docId))
    .get();
  if (!doc) throw new ApiError(404, "Document not found");

  const mediaMeta = safeJsonParse<Record<string, unknown>>(doc.mediaMetaJson, {});
  const webMeta = extractWebMeta(mediaMeta);
  if (
    !force &&
    webMeta?.aiDiscussionSummary?.markdown &&
    webMeta.aiDiscussionSummary.locale === locale
  ) {
    return {
      markdown: webMeta.aiDiscussionSummary.markdown,
      generatedAt: webMeta.aiDiscussionSummary.generatedAt,
      cached: true,
    };
  }

  const runtime = resolveAiTaskRuntime("webDiscussionSummary", {
    documentId: docId,
    locale,
  });
  if (!runtime.config) {
    throw new ApiError(
      400,
      locale === "vi"
        ? "Chưa cấu hình nhà cung cấp AI trong Cài đặt."
        : "No AI provider configured in Settings."
    );
  }

  const sections = safeJsonParse<RenderedSection[]>(doc.renderedJson, []);
  const chunks = db
    .select({
      unitIndex: schema.documentChunks.unitIndex,
      heading: schema.documentChunks.heading,
      content: schema.documentChunks.content,
    })
    .from(schema.documentChunks)
    .where(eq(schema.documentChunks.documentId, docId))
    .all();

  // Build compact transcript with [#unitIndex] markers up to ~18,000 chars
  const byUnit = new Map<number, string>();
  for (const c of chunks) {
    const prev = byUnit.get(c.unitIndex) || "";
    byUnit.set(c.unitIndex, prev ? `${prev}\n${c.content}` : c.content);
  }
  const lines: string[] = [];
  let charBudget = 18_000;
  for (const sec of sections) {
    const raw = (byUnit.get(sec.unitIndex) || sec.content.replace(/<[^>]+>/g, " ")).trim();
    if (!raw) continue;
    const entry = `[#${sec.unitIndex}] (${sec.unitLabel} · ${sec.heading})\n${raw.slice(0, 1200)}`;
    if (entry.length > charBudget) break;
    lines.push(entry);
    charBudget -= entry.length;
  }

  const systemPrompt =
    locale === "vi"
      ? `Bạn là trợ lý phân tích thảo luận chuyên sâu. Hãy tổng hợp ngắn gọn, khách quan từ bài gốc và các bình luận bên dưới bằng tiếng Việt theo 4 mục Markdown rõ ràng:
### 1. Vấn đề / Nội dung chính
### 2. Ý kiến đồng thuận & Giải pháp nổi bật
### 3. Quan điểm trái chiều / Lưu ý cần cân nhắc
### 4. Kinh nghiệm rút ra (Key Takeaways)
Bắt buộc gắn dẫn chứng dạng [#số_mục] (ví dụ [#1], [#4]) sau mỗi ý quan trọng để người đọc bấm nhảy tới đúng bình luận. Chỉ dựa vào dữ liệu được cung cấp.`
      : `You are an analytical discussion synthesizer. Summarize the original post and comments below objectively in English using 4 crisp Markdown sections:
### 1. Core Topic / Original Post
### 2. Consensus & Top Solutions
### 3. Opposing Views & Caveats
### 4. Key Takeaways
Cite supporting posts inline as [#unitNumber] (e.g. [#1], [#4]) so readers can jump directly to the comment. Ground every claim strictly in the provided text.`;

  const model = createLanguageModelFromConfig(runtime.config);
  const { text } = await generateText({
    model,
    system: systemPrompt,
    prompt: `Title: ${doc.title}\nSource: ${doc.sourceUrl || ""}\n\n${lines.join("\n\n---\n\n")}`,
    temperature: 0.25,
    maxOutputTokens: 2048,
    maxRetries: 0,
  });

  const markdown = text.trim();
  if (!markdown) throw new ApiError(502, "Empty AI discussion summary");

  const generatedAt = Date.now();
  const nextWeb: WebDocumentMeta | undefined = webMeta
    ? {
        ...webMeta,
        aiDiscussionSummary: { generatedAt, locale, markdown },
      }
    : undefined;

  if (nextWeb) {
    db.update(schema.documents)
      .set({
        mediaMetaJson: JSON.stringify({ ...mediaMeta, web: nextWeb }),
      })
      .where(eq(schema.documents.id, docId))
      .run();
  }

  return { markdown, generatedAt, cached: false };
}
