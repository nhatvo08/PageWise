"use client";

import {
  AlertCircle,
  Brain,
  CheckCircle2,
  Copy,
  Database,
  Eye,
  FileText,
  Globe,
  Link2,
  Loader2,
  Mic,
  Pencil,
  Plug,
  Sparkles,
  Terminal,
  Trash2,
  Zap,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { ProviderRow, ProviderTestResult } from "../types";

interface ProviderListProps {
  providers: ProviderRow[];
  loading: boolean;
  testingKey: string | null;
  cloningId: string | null;
  testResult: ProviderTestResult | null;
  onTestChat: (id: string) => void;
  onTestEmbedding: (id: string) => void;
  onClone: (id: string) => void;
  onEdit: (provider: ProviderRow) => void;
  onDelete: (id: string) => void;
}

export function ProviderList({
  providers,
  loading,
  testingKey,
  cloningId,
  testResult,
  onTestChat,
  onTestEmbedding,
  onClone,
  onEdit,
  onDelete,
}: ProviderListProps) {
  const { t } = useApp();

  if (loading) {
    return (
      <div className="py-10 flex justify-center">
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
      {providers.map((p) => {
        const testingChat = testingKey === `${p.id}:chat`;
        const testingEmbed = testingKey === `${p.id}:embedding`;
        const canTestEmbed =
          p.providerType !== "anthropic" && Boolean(p.embeddingModel.trim());
        const headerCount = Object.keys(p.options?.customHeaders ?? {}).length;
        const reasoningEffort = p.options?.reasoningEffort ?? "auto";

        return (
          <div
            key={p.id}
            className="rounded-xl border p-4 flex flex-col gap-3 transition-colors"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: p.isDefaultChat
                ? "var(--accent)"
                : "var(--border-subtle)",
            }}
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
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
                  <span
                    className="rounded-md px-2 py-0.5 text-[11px] font-mono"
                    style={{
                      backgroundColor: "var(--bg-secondary)",
                      color: "var(--text-muted)",
                    }}
                    title={t("providerIdLabel")}
                  >
                    {p.providerKey}
                  </span>
                  {p.isDefaultChat && (
                    <span
                      className="rounded-md px-2 py-0.5 text-[11px] font-medium"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      {t("roleChat")}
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
                      {t("roleFast")}
                    </span>
                  )}
                  {p.isDefaultVision && (
                    <span
                      className="rounded-md px-2 py-0.5 text-[11px] font-medium inline-flex items-center gap-1"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      <Eye className="h-3 w-3" />
                      {t("roleVision")}
                    </span>
                  )}
                  {p.isDefaultEmbedding && (
                    <span
                      className="rounded-md px-2 py-0.5 text-[11px] font-medium inline-flex items-center gap-1"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      <Database className="h-3 w-3" />
                      {t("roleEmbedding")}
                    </span>
                  )}
                </div>

                <div
                  className="text-xs font-mono truncate"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {p.model}
                  {p.models && p.models.length > 1
                    ? ` · ${p.models.length} models`
                    : ""}
                  {p.embeddingModel ? ` · Embed: ${p.embeddingModel}` : ""}
                  {p.baseUrl ? ` · ${p.baseUrl}` : ""}
                </div>

                <div
                  className="flex flex-wrap items-center gap-2 text-[11px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  <span>Temp {p.temperature}</span>
                  <span>·</span>
                  <span>Max {p.maxTokens.toLocaleString()} tok</span>
                  {p.options?.topP !== null && p.options?.topP !== undefined && (
                    <>
                      <span>·</span>
                      <span>Top-P {p.options.topP}</span>
                    </>
                  )}
                  {reasoningEffort !== "auto" && (
                    <>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Brain className="h-3 w-3" />
                        Reasoning: {reasoningEffort}
                      </span>
                    </>
                  )}
                  {headerCount > 0 && (
                    <>
                      <span>·</span>
                      <span>{headerCount} custom header(s)</span>
                    </>
                  )}
                  {p.apiKeyMasked && (
                    <>
                      <span>·</span>
                      <span className="font-mono">{p.apiKeyMasked}</span>
                    </>
                  )}
                </div>

                {p.capabilities && (
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    {p.capabilities.supportsReasoning && (
                      <span
                        className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <Brain className="h-2.5 w-2.5" />
                        Reasoning
                      </span>
                    )}
                    {p.capabilities.supportsVision && (
                      <span
                        className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <Eye className="h-2.5 w-2.5" />
                        Vision
                      </span>
                    )}
                    {p.capabilities.supportsNativeWebSearch && (
                      <span
                        className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <Globe className="h-2.5 w-2.5" />
                        Web Search
                      </span>
                    )}
                    {p.capabilities.supportsNativeUrlContext && (
                      <span
                        className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <Link2 className="h-2.5 w-2.5" />
                        URL Context
                      </span>
                    )}
                    {p.capabilities.supportsNativeCodeExecution && (
                      <span
                        className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <Terminal className="h-2.5 w-2.5" />
                        Code Sandbox
                      </span>
                    )}
                    {p.capabilities.supportsPdfNative && (
                      <span
                        className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <FileText className="h-2.5 w-2.5" />
                        PDF
                      </span>
                    )}
                    {p.capabilities.supportsAudioNative && (
                      <span
                        className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <Mic className="h-2.5 w-2.5" />
                        Audio
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onTestChat(p.id)}
                  disabled={testingChat}
                  className="flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:opacity-80 disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {testingChat ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plug className="h-3.5 w-3.5" />
                  )}
                  <span>{t("testChatBtn")}</span>
                </button>

                {canTestEmbed && (
                  <button
                    type="button"
                    onClick={() => onTestEmbedding(p.id)}
                    disabled={testingEmbed}
                    className="flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer hover:opacity-80 disabled:opacity-50"
                    style={{
                      backgroundColor: "var(--bg-elevated)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {testingEmbed ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Database className="h-3.5 w-3.5" />
                    )}
                    <span>{t("testEmbedBtn")}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onClone(p.id)}
                  disabled={cloningId === p.id}
                  className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80 disabled:opacity-50"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                  title={t("duplicateProvider")}
                >
                  {cloningId === p.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onEdit(p)}
                  className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                  title={t("drawerEditTitle")}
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
                  title={t("delete")}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {testResult?.id === p.id && (
              <div
                className="text-xs font-medium flex items-center gap-1.5 rounded-lg px-3 py-2"
                style={{
                  backgroundColor: testResult.ok
                    ? "var(--accent-soft)"
                    : "var(--danger-soft)",
                  color: testResult.ok ? "var(--accent)" : "var(--danger)",
                }}
              >
                {testResult.ok ? (
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="break-all">{testResult.message}</span>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
