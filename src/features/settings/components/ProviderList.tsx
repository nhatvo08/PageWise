"use client";

import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Pencil,
  Plug,
  Sparkles,
  Star,
  Trash2,
  Zap,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { ProviderRow, ProviderTestResult } from "../types";

interface ProviderListProps {
  providers: ProviderRow[];
  loading: boolean;
  testingId: string | null;
  testResult: ProviderTestResult | null;
  onTest: (id: string) => void;
  onSetDefaultChat: (id: string) => void;
  onSetDefaultFast: (id: string) => void;
  onEdit: (provider: ProviderRow) => void;
  onDelete: (id: string) => void;
}

export function ProviderList({
  providers,
  loading,
  testingId,
  testResult,
  onTest,
  onSetDefaultChat,
  onSetDefaultFast,
  onEdit,
  onDelete,
}: ProviderListProps) {
  const { t } = useApp();

  if (loading) {
    return (
      <div className="py-8 flex justify-center">
        <Loader2
          className="h-5 w-5 animate-spin"
          style={{ color: "var(--text-muted)" }}
        />
      </div>
    );
  }

  if (providers.length === 0) {
    return (
      <div
        className="rounded-xl border border-dashed p-8 text-center space-y-2"
        style={{ borderColor: "var(--border-strong)" }}
      >
        <Sparkles
          className="mx-auto h-7 w-7"
          style={{ color: "var(--text-muted)" }}
        />
        <p className="text-sm font-medium">{t("noProviderWarning")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {providers.map((p) => (
        <div
          key={p.id}
          className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: p.isDefaultChat
              ? "var(--accent)"
              : "var(--border-subtle)",
          }}
        >
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-sm">{p.name}</span>
              <span
                className="rounded-md px-2 py-0.5 text-[11px] font-mono"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  color: "var(--text-secondary)",
                }}
              >
                {p.providerType}
              </span>
              {p.isDefaultChat && (
                <span
                  className="rounded-md px-2 py-0.5 text-[11px] font-medium"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  Default Chat
                </span>
              )}
              {p.isDefaultFast && (
                <span
                  className="rounded-md px-2 py-0.5 text-[11px] font-medium inline-flex items-center gap-1"
                  style={{
                    backgroundColor: "rgba(234,179,8,0.16)",
                    color: "#b45309",
                  }}
                >
                  <Zap className="h-3 w-3" />
                  Fast AI
                </span>
              )}
              {p.isDefaultEmbedding && (
                <span
                  className="rounded-md px-2 py-0.5 text-[11px] font-medium"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  Vector RAG
                </span>
              )}
            </div>
            <div
              className="text-xs font-mono truncate"
              style={{ color: "var(--text-secondary)" }}
            >
              Model: {p.model}
              {p.embeddingModel ? ` · Embed: ${p.embeddingModel}` : ""}
              {p.baseUrl ? ` · ${p.baseUrl}` : ""}
              {p.apiKeyMasked ? ` · Key: ${p.apiKeyMasked}` : ""}
            </div>
            {testResult?.id === p.id && (
              <div
                className="text-xs font-medium flex items-center gap-1.5 pt-1"
                style={{
                  color: testResult.ok ? "var(--accent)" : "var(--danger)",
                }}
              >
                {testResult.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5" />
                )}
                <span>{testResult.message}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onTest(p.id)}
              disabled={testingId === p.id}
              className="flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {testingId === p.id ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plug className="h-3.5 w-3.5" />
              )}
              <span>Test</span>
            </button>
            {!p.isDefaultChat && (
              <button
                type="button"
                onClick={() => onSetDefaultChat(p.id)}
                className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
                title={t("setDefaultChat")}
              >
                <Star className="h-3.5 w-3.5" />
              </button>
            )}
            {!p.isDefaultFast && (
              <button
                type="button"
                onClick={() => onSetDefaultFast(p.id)}
                className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                }}
                title={t("setDefaultFast")}
              >
                <Zap className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onEdit(p)}
              className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(p.id)}
              className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--danger)",
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
