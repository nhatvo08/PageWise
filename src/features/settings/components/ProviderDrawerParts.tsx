"use client";

import {
  AlertCircle,
  CheckCircle2,
  Database,
  Loader2,
  Plug,
  Sparkles,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { AiFailureSource } from "@/lib/ai/provider-error";
import type { AiProviderOptions } from "@/lib/ai/provider-options";
import type { ProviderConnectionMode } from "../provider-form";
import type { ProviderFormState, ProviderTestResult } from "../types";

export function hasProviderAdvancedOverrides(options: AiProviderOptions): boolean {
  const nullableFields = [
    options.topP,
    options.topK,
    options.frequencyPenalty,
    options.presencePenalty,
    options.seed,
    options.thinkingBudget,
    options.contextWindow,
    options.timeoutMs,
  ];
  if (nullableFields.some((val) => val !== null)) return true;

  const autoFields = [
    options.reasoningEffort,
    options.supportsVisionOverride,
    options.supportsStructuredOutputOverride,
    options.isReasoningModelOverride,
  ];
  if (autoFields.some((val) => val !== "auto")) return true;

  const hasStopSequences = (options.stopSequences?.length ?? 0) > 0;
  const hasHeaders = Object.keys(options.customHeaders ?? {}).length > 0;
  const hasBody = Object.keys(options.customBody ?? {}).length > 0;
  const hasQuery = Object.keys(options.customQueryParams ?? {}).length > 0;
  return (
    hasStopSequences ||
    hasHeaders ||
    hasBody ||
    hasQuery ||
    Boolean(options.systemPromptPrefix.trim())
  );
}

export function ProviderDrawerHeader({
  mode,
  onModeChange,
  onClose,
}: {
  mode: ProviderConnectionMode;
  onModeChange: (next: ProviderConnectionMode) => void;
  onClose: () => void;
}) {
  const { t } = useApp();

  return (
    <div className="px-5 pt-4 pb-4 space-y-3.5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">
          {t("drawerConnectionTitle")}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 cursor-pointer hover:bg-[var(--bg-hover)]"
          aria-label="Close"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div
        role="tablist"
        aria-label={t("drawerConnectionTitle")}
        className="grid grid-cols-2 gap-1 rounded-xl border p-1"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "third-party"}
          onClick={() => onModeChange("third-party")}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer"
          style={{
            backgroundColor:
              mode === "third-party" ? "var(--bg-elevated)" : "transparent",
            borderColor:
              mode === "third-party" ? "var(--border-strong)" : "transparent",
            color:
              mode === "third-party"
                ? "var(--text-primary)"
                : "var(--text-secondary)",
          }}
        >
          <Sparkles className="h-3.5 w-3.5" />
          <span>{t("connectionModeThirdParty")}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "custom"}
          onClick={() => onModeChange("custom")}
          className="inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer"
          style={{
            backgroundColor:
              mode === "custom" ? "var(--bg-elevated)" : "transparent",
            borderColor:
              mode === "custom" ? "var(--border-strong)" : "transparent",
            color:
              mode === "custom"
                ? "var(--text-primary)"
                : "var(--text-secondary)",
          }}
        >
          <Plug className="h-3.5 w-3.5" />
          <span>{t("connectionModeCustom")}</span>
        </button>
      </div>

      <p
        className="text-xs leading-relaxed"
        style={{ color: "var(--text-secondary)" }}
      >
        {mode === "third-party"
          ? t("thirdPartyProviderDescription")
          : t("customApiDescription")}
      </p>
    </div>
  );
}

const ERROR_SOURCE_LABEL: Record<
  AiFailureSource,
  { vi: string; en: string }
> = {
  provider: { vi: "Nhà cung cấp", en: "Provider" },
  network: { vi: "Mạng", en: "Network" },
  config: { vi: "Cấu hình", en: "Config" },
  project: { vi: "Dự án", en: "App" },
};

export function ProviderDrawerFooter({
  form,
  saving,
  canSubmit,
  testingKey,
  testResult,
  errorMessage,
  onTestChat,
  onTestEmbedding,
  onClose,
}: {
  form: ProviderFormState;
  saving: boolean;
  canSubmit: boolean;
  testingKey: string | null;
  testResult: ProviderTestResult | null;
  errorMessage?: string | null;
  onTestChat: () => void;
  onTestEmbedding: () => void;
  onClose: () => void;
}) {
  const { t, locale } = useApp();
  const canTestEmbed =
    form.providerType !== "anthropic" && Boolean(form.embeddingModel.trim());
  const testingChat = testingKey === "form:chat";
  const testingEmbed = testingKey === "form:embedding";

  return (
    <div
      className="border-t px-5 py-3.5 space-y-2.5"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {errorMessage && (
        <div
          className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger)",
          }}
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="break-all">{errorMessage}</span>
        </div>
      )}

      {testResult?.id === "form" && (
        <div
          className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium"
          style={{
            backgroundColor: testResult.ok
              ? "var(--accent-soft)"
              : "var(--danger-soft)",
            color: testResult.ok ? "var(--accent)" : "var(--danger)",
          }}
        >
          {testResult.ok ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span className="break-all">
            {!testResult.ok && testResult.source && (
              <strong className="mr-1.5 uppercase text-[10px]">
                [{ERROR_SOURCE_LABEL[testResult.source][locale === "vi" ? "vi" : "en"]}]
              </strong>
            )}
            {testResult.message}
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onTestChat}
            disabled={testingChat || !form.model.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--bg-primary)",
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
              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--bg-primary)",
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
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border px-3.5 py-2 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {t("cancel")}
          </button>
          <button
            type="submit"
            disabled={saving || !canSubmit}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            <span>
              {form.id ? t("saveProviderChangesBtn") : t("createProviderBtn")}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
