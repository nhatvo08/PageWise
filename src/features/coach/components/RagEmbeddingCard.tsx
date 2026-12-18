"use client";

import Link from "next/link";
import { AlertCircle, CheckCircle2, Database, Loader2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { EmbeddingStats } from "@/lib/ai/retrieval";

interface RagEmbeddingCardProps {
  embeddings: EmbeddingStats;
  reindexing: boolean;
  reindexMsg: { ok: boolean; text: string } | null;
  onReindex: (missingOnly: boolean) => void;
}

export function RagEmbeddingCard({
  embeddings,
  reindexing,
  reindexMsg,
  onReindex,
}: RagEmbeddingCardProps) {
  const { t } = useApp();
  const pct =
    embeddings.totalChunks > 0
      ? Math.round((embeddings.embeddedChunks / embeddings.totalChunks) * 100)
      : 0;
  const needsUpdate =
    embeddings.embeddedChunks < embeddings.totalChunks ||
    embeddings.staleChunks > 0;

  return (
    <div
      className="rounded-xl border p-3.5 space-y-2.5"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold">
          <Database className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>{t("coachRagTitle")}</span>
          {embeddings.vectorBackend && (
            <span
              className="rounded px-1.5 py-0.5 text-[9px] font-mono font-semibold"
              style={{
                backgroundColor:
                  embeddings.vectorBackend === "sqlite-vec"
                    ? "var(--accent-soft)"
                    : "var(--bg-secondary)",
                color:
                  embeddings.vectorBackend === "sqlite-vec"
                    ? "var(--accent)"
                    : "var(--text-muted)",
              }}
              title={
                embeddings.sqliteVecVersion
                  ? `sqlite-vec ${embeddings.sqliteVecVersion}`
                  : "Float32 BLOB fallback"
              }
            >
              {embeddings.vectorBackend}
            </span>
          )}
        </div>
        <span
          className="text-[11px] font-semibold"
          style={{ color: "var(--text-secondary)" }}
        >
          {embeddings.embeddedChunks}/{embeddings.totalChunks} ({pct}%)
        </span>
      </div>

      <div
        className="h-1.5 w-full rounded-full overflow-hidden"
        style={{ backgroundColor: "var(--bg-secondary)" }}
      >
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${pct}%`, backgroundColor: "var(--accent)" }}
        />
      </div>

      {embeddings.staleChunks > 0 && (
        <p
          className="text-[11px] font-medium"
          style={{ color: "#d97706" }}
        >
          {embeddings.staleChunks} chunks {t("coachRagStale")}
        </p>
      )}

      {!embeddings.hasEmbeddingProvider ? (
        <div className="space-y-1.5 text-[11px]" style={{ color: "var(--text-secondary)" }}>
          <p>{t("coachRagNoProvider")}</p>
          <Link
            href="/settings"
            className="inline-block font-semibold underline"
            style={{ color: "var(--accent)" }}
          >
            {t("coachRagOpenSettings")} →
          </Link>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className="text-[10px] font-mono truncate"
            style={{ color: "var(--text-muted)" }}
          >
            {embeddings.providerName} · {embeddings.embeddingModel}
          </span>
          <div className="flex items-center gap-1.5">
            {needsUpdate && (
              <button
                type="button"
                disabled={reindexing}
                onClick={() => onReindex(true)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {reindexing && <Loader2 className="h-3 w-3 animate-spin" />}
                <span>
                  {reindexing ? t("coachRagIndexing") : t("coachRagEmbedMissing")}
                </span>
              </button>
            )}
            <button
              type="button"
              disabled={reindexing}
              onClick={() => onReindex(false)}
              className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <span>{t("coachRagReindexAll")}</span>
            </button>
          </div>
        </div>
      )}

      {reindexMsg && (
        <div
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px]"
          style={{
            backgroundColor: reindexMsg.ok
              ? "var(--accent-soft)"
              : "var(--danger-soft)",
            color: reindexMsg.ok ? "var(--accent)" : "var(--danger)",
          }}
        >
          {reindexMsg.ok ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>{reindexMsg.text}</span>
        </div>
      )}
    </div>
  );
}
