import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/db";
import type { ResolvedProviderConfig } from "@/lib/ai/provider-factory";
import { ApiError } from "@/shared/api/route-handler";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * Returns true ONLY when the provider is a local loopback endpoint
 * (e.g. Ollama, LM Studio, local vLLM on localhost / 127.0.0.1 / ::1).
 * Official cloud providers (`openai`, `google`, `anthropic`) and remote relays
 * always return false.
 */
export function isLocalLoopbackProvider(
  provider:
    | Pick<ResolvedProviderConfig, "providerType" | "baseUrl">
    | null
    | undefined
): boolean {
  if (!provider) return false;
  if (provider.providerType !== "openai-compatible") return false;
  const raw = (provider.baseUrl ?? "").trim();
  if (!raw) return false;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    return LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export interface PrivacyContextCheckInput {
  documentId?: string | null;
  courseId?: string | null;
  noteIds?: string[];
}

export interface PrivacyContextCheckResult {
  isLocalOnly: boolean;
  reasons: Array<{
    entityType: "document" | "course" | "note";
    id: string;
    title: string;
  }>;
}

/**
 * Checks whether any referenced document, course, course-linked document, or note
 * is marked `privacyMode === "local_only"`.
 */
export function resolveContextPrivacyScope(
  ctx: PrivacyContextCheckInput
): PrivacyContextCheckResult {
  const db = getDb();
  const reasons: PrivacyContextCheckResult["reasons"] = [];

  if (ctx.documentId) {
    const doc = db
      .select({
        id: schema.documents.id,
        title: schema.documents.title,
        privacyMode: schema.documents.privacyMode,
      })
      .from(schema.documents)
      .where(eq(schema.documents.id, ctx.documentId))
      .get();
    if (doc && doc.privacyMode === "local_only") {
      reasons.push({ entityType: "document", id: doc.id, title: doc.title });
    }
  }

  if (ctx.courseId) {
    const course = db
      .select({
        id: schema.courses.id,
        title: schema.courses.title,
        privacyMode: schema.courses.privacyMode,
      })
      .from(schema.courses)
      .where(eq(schema.courses.id, ctx.courseId))
      .get();
    if (course && course.privacyMode === "local_only") {
      reasons.push({ entityType: "course", id: course.id, title: course.title });
    } else if (course) {
      const linked = db
        .select({
          docId: schema.documents.id,
          title: schema.documents.title,
          privacyMode: schema.documents.privacyMode,
        })
        .from(schema.courseDocuments)
        .innerJoin(
          schema.documents,
          eq(schema.courseDocuments.documentId, schema.documents.id)
        )
        .where(eq(schema.courseDocuments.courseId, ctx.courseId))
        .all();
      for (const item of linked) {
        if (item.privacyMode === "local_only") {
          reasons.push({
            entityType: "document",
            id: item.docId,
            title: item.title,
          });
        }
      }
    }
  }

  const uniqueNoteIds = Array.from(new Set((ctx.noteIds ?? []).filter(Boolean)));
  if (uniqueNoteIds.length > 0) {
    const noteRows = db
      .select({
        id: schema.notes.id,
        title: schema.notes.title,
        privacyMode: schema.notes.privacyMode,
      })
      .from(schema.notes)
      .where(inArray(schema.notes.id, uniqueNoteIds))
      .all();
    for (const row of noteRows) {
      if (row.privacyMode === "local_only") {
        reasons.push({
          entityType: "note",
          id: row.id,
          title: row.title || "Untitled",
        });
      }
    }
  }

  return { isLocalOnly: reasons.length > 0, reasons };
}

/**
 * Enforces the `local_only` privacy boundary inside `resolveAiTaskRuntime`.
 * Filters out cloud fallbacks/repair configs and throws 403 if the active
 * provider would transmit `local_only` content off-machine.
 */
export function enforcePrivacyBoundaryForAiTask(opts: {
  documentId?: string | null;
  courseId?: string | null;
  noteIds?: string[];
  locale?: "vi" | "en";
  config: ResolvedProviderConfig | null;
  fallbackProviders: ResolvedProviderConfig[];
  repairConfig: ResolvedProviderConfig | null;
}): {
  isLocalOnly: boolean;
  config: ResolvedProviderConfig | null;
  fallbackProviders: ResolvedProviderConfig[];
  repairConfig: ResolvedProviderConfig | null;
} {
  const check = resolveContextPrivacyScope({
    documentId: opts.documentId,
    courseId: opts.courseId,
    noteIds: opts.noteIds,
  });

  if (!check.isLocalOnly) {
    return {
      isLocalOnly: false,
      config: opts.config,
      fallbackProviders: opts.fallbackProviders,
      repairConfig: opts.repairConfig,
    };
  }

  const localFallbacks = opts.fallbackProviders.filter((p) =>
    isLocalLoopbackProvider(p)
  );
  const localRepair = isLocalLoopbackProvider(opts.repairConfig)
    ? opts.repairConfig
    : null;

  if (opts.config && !isLocalLoopbackProvider(opts.config)) {
    const replacement = localFallbacks[0] ?? null;
    if (replacement) {
      return {
        isLocalOnly: true,
        config: replacement,
        fallbackProviders: localFallbacks.slice(1),
        repairConfig: localRepair ?? replacement,
      };
    }

    const locale = opts.locale ?? "vi";
    const message =
      locale === "en"
        ? "Blocked by Local-Only Privacy Guard: this item is marked Local-Only and cannot be sent to a cloud AI provider. Configure a local loopback provider (e.g. Ollama on http://127.0.0.1:11434) or change its privacy scope in Settings."
        : "Đã chặn bởi Ranh giới Riêng tư Local-Only: nội dung này được khóa chỉ chạy cục bộ và không được phép gửi lên Cloud AI. Hãy cấu hình provider cục bộ (VD: Ollama tại http://127.0.0.1:11434) hoặc đổi quyền riêng tư trong Cài đặt.";
    throw new ApiError(403, message, "PRIVACY_LOCAL_ONLY_BLOCKED");
  }

  return {
    isLocalOnly: true,
    config: opts.config,
    fallbackProviders: localFallbacks,
    repairConfig: localRepair,
  };
}
