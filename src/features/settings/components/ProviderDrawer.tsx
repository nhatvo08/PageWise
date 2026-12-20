"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Database,
  Loader2,
  Plug,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { findMatchingPreset, type ProviderPresetItem } from "../catalog";
import {
  syncProviderFormModels,
  validateProviderForm,
  type ProviderConnectionMode,
} from "../provider-form";
import type {
  DiscoveredModelOption,
  ProviderFormState,
  ProviderTestResult,
} from "../types";
import { ProviderAdvancedTab } from "./ProviderAdvancedTab";
import { ProviderBasicTab } from "./ProviderBasicTab";

interface ProviderDrawerProps {
  open: boolean;
  form: ProviderFormState;
  saving: boolean;
  testingKey: string | null;
  testResult: ProviderTestResult | null;
  discoveringModels: boolean;
  discoveredModels: DiscoveredModelOption[];
  discoverError: string | null;
  errorMessage?: string | null;
  onChange: (next: ProviderFormState) => void;
  onApplyPreset: (preset: ProviderPresetItem) => void;
  onDiscoverModels: () => void;
  onTestChat: () => void;
  onTestEmbedding: () => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export function ProviderDrawer({
  open,
  form,
  saving,
  testingKey,
  testResult,
  discoveringModels,
  discoveredModels,
  discoverError,
  errorMessage,
  onChange,
  onApplyPreset,
  onDiscoverModels,
  onTestChat,
  onTestEmbedding,
  onClose,
  onSubmit,
}: ProviderDrawerProps) {
  const { t } = useApp();
  const [mode, setMode] = useState<ProviderConnectionMode>("custom");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const formRef = useRef(form);
  formRef.current = form;

  useEffect(() => {
    if (!open) return;
    const current = formRef.current;
    const preset = findMatchingPreset(current.providerType, current.baseUrl);
    setMode(preset && preset.id !== "custom" ? "third-party" : "custom");
    setAdvancedOpen(false);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const validation = validateProviderForm(form);
  const changeForm = (next: ProviderFormState) =>
    onChange(syncProviderFormModels(next));
  const canTestEmbed =
    form.providerType !== "anthropic" && Boolean(form.embeddingModel.trim());
  const testingChat = testingKey === "form:chat";
  const testingEmbed = testingKey === "form:embedding";
  const hasAdvancedOverrides =
    form.options.topP !== null ||
    form.options.topK !== null ||
    (form.options.stopSequences?.length ?? 0) > 0 ||
    form.options.frequencyPenalty !== null ||
    form.options.presencePenalty !== null ||
    form.options.seed !== null ||
    form.options.reasoningEffort !== "auto" ||
    form.options.thinkingBudget !== null ||
    form.options.supportsVisionOverride !== "auto" ||
    form.options.supportsStructuredOutputOverride !== "auto" ||
    form.options.isReasoningModelOverride !== "auto" ||
    form.options.contextWindow !== null ||
    form.options.timeoutMs !== null ||
    Object.keys(form.options.customHeaders ?? {}).length > 0 ||
    Object.keys(form.options.customBody ?? {}).length > 0 ||
    Object.keys(form.options.customQueryParams ?? {}).length > 0 ||
    Boolean(form.options.systemPromptPrefix.trim());

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center sm:items-center sm:p-4">
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <form
        onSubmit={onSubmit}
        className="relative z-10 flex h-full w-full flex-col overflow-hidden border shadow-2xl sm:h-auto sm:max-h-[92vh] sm:max-w-3xl sm:rounded-2xl"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-strong)",
        }}
      >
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
              onClick={() => setMode("third-party")}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer"
              style={{
                backgroundColor:
                  mode === "third-party"
                    ? "var(--bg-elevated)"
                    : "transparent",
                borderColor:
                  mode === "third-party"
                    ? "var(--border-strong)"
                    : "transparent",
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
              onClick={() => setMode("custom")}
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

        <div
          className="flex-1 overflow-y-auto px-5 py-5 space-y-5 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <ProviderBasicTab
            mode={mode}
            form={form}
            discoveringModels={discoveringModels}
            discoveredModels={discoveredModels}
            discoverError={discoverError}
            onChange={changeForm}
            onApplyPreset={onApplyPreset}
            onDiscoverModels={onDiscoverModels}
          />

          <div
            className="rounded-xl border"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => setAdvancedOpen((value) => !value)}
              aria-expanded={advancedOpen}
              className="flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left cursor-pointer"
            >
              <span className="flex items-center gap-2 text-xs font-semibold">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>{t("advancedSettingsTitle")}</span>
                {hasAdvancedOverrides && (
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: "var(--accent)" }}
                  />
                )}
              </span>
              <ChevronDown
                className="h-3.5 w-3.5 transition-transform"
                style={{
                  transform: advancedOpen ? "rotate(180deg)" : "rotate(0deg)",
                  color: "var(--text-muted)",
                }}
              />
            </button>
            {advancedOpen && (
              <div
                className="border-t px-3.5 py-4"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <p
                  className="mb-4 text-[11px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {t("advancedSettingsHint")}
                </p>
                <ProviderAdvancedTab form={form} onChange={changeForm} />
              </div>
            )}
          </div>
        </div>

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
              <span className="break-all">{testResult.message}</span>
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
                disabled={saving || !validation.canSubmit}
                className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {form.id
                    ? t("saveProviderChangesBtn")
                    : t("createProviderBtn")}
                </span>
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
