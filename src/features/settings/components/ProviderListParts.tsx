"use client";

import type { ComponentType } from "react";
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
  Terminal,
  Trash2,
  Zap,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { ModelCapabilities } from "@/lib/ai/model-capabilities";
import type { ProviderRow, ProviderTestResult } from "../types";

type BooleanCapabilityKey = {
  [K in keyof ModelCapabilities]: ModelCapabilities[K] extends boolean ? K : never;
}[keyof ModelCapabilities];

const CAPABILITY_BADGES: ReadonlyArray<{
  key: BooleanCapabilityKey;
  label: string;
  Icon: ComponentType<{ className?: string }>;
}> = [
  { key: "supportsReasoning", label: "Reasoning", Icon: Brain },
  { key: "supportsVision", label: "Vision", Icon: Eye },
  { key: "supportsNativeWebSearch", label: "Web Search", Icon: Globe },
  { key: "supportsNativeUrlContext", label: "URL Context", Icon: Link2 },
  { key: "supportsNativeCodeExecution", label: "Code Sandbox", Icon: Terminal },
  { key: "supportsPdfNative", label: "PDF", Icon: FileText },
  { key: "supportsAudioNative", label: "Audio", Icon: Mic },
];

function ProviderRoleBadges({ provider: p }: { provider: ProviderRow }) {
  const { t } = useApp();

  return (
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
  );
}

function ProviderCapabilityBadges({
  capabilities,
}: {
  capabilities: ModelCapabilities;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1 pt-0.5">
      {CAPABILITY_BADGES.map(({ key, label, Icon }) =>
        capabilities[key] ? (
          <span
            key={key}
            className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <Icon className="h-2.5 w-2.5" />
            {label}
          </span>
        ) : null
      )}
    </div>
  );
}

function ProviderCardActions({
  testingChat,
  testingEmbed,
  canTestEmbed,
  cloning,
  onTestChat,
  onTestEmbedding,
  onClone,
  onEdit,
  onDelete,
}: {
  testingChat: boolean;
  testingEmbed: boolean;
  canTestEmbed: boolean;
  cloning: boolean;
  onTestChat: () => void;
  onTestEmbedding: () => void;
  onClone: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useApp();

  return (
    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
      <button
        type="button"
        onClick={onTestChat}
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
          onClick={onTestEmbedding}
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
        onClick={onClone}
        disabled={cloning}
        className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80 disabled:opacity-50"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
        title={t("duplicateProvider")}
      >
        {cloning ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
      </button>

      <button
        type="button"
        onClick={onEdit}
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
        onClick={onDelete}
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
  );
}

export function ProviderCard({
  provider: p,
  testingKey,
  cloningId,
  testResult,
  onTestChat,
  onTestEmbedding,
  onClone,
  onEdit,
  onDelete,
}: {
  provider: ProviderRow;
  testingKey: string | null;
  cloningId: string | null;
  testResult: ProviderTestResult | null;
  onTestChat: (id: string) => void;
  onTestEmbedding: (id: string) => void;
  onClone: (id: string) => void;
  onEdit: (provider: ProviderRow) => void;
  onDelete: (id: string) => void;
}) {
  const canTestEmbed =
    p.providerType !== "anthropic" && Boolean(p.embeddingModel.trim());
  const headerCount = Object.keys(p.options?.customHeaders ?? {}).length;
  const reasoningEffort = p.options?.reasoningEffort ?? "auto";

  return (
    <div
      className="rounded-xl border p-4 flex flex-col gap-3 transition-colors"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: p.isDefaultChat ? "var(--accent)" : "var(--border-subtle)",
      }}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1.5 min-w-0">
          <ProviderRoleBadges provider={p} />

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
            <ProviderCapabilityBadges capabilities={p.capabilities} />
          )}
        </div>

        <ProviderCardActions
          testingChat={testingKey === `${p.id}:chat`}
          testingEmbed={testingKey === `${p.id}:embedding`}
          canTestEmbed={canTestEmbed}
          cloning={cloningId === p.id}
          onTestChat={() => onTestChat(p.id)}
          onTestEmbedding={() => onTestEmbedding(p.id)}
          onClone={() => onClone(p.id)}
          onEdit={() => onEdit(p)}
          onDelete={() => onDelete(p.id)}
        />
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
}
