"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Loader2,
  Plug,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { ProviderPresetItem } from "../catalog";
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
  onChange,
  onApplyPreset,
  onDiscoverModels,
  onTestChat,
  onTestEmbedding,
  onClose,
  onSubmit,
}: ProviderDrawerProps) {
  const { t } = useApp();
  const [drawerTab, setDrawerTab] = useState<"basic" | "advanced">("basic");

  useEffect(() => {
    if (!open) return;
    setDrawerTab("basic");
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isAnthropic = form.providerType === "anthropic";
  const canTestEmbed = !isAnthropic && Boolean(form.embeddingModel.trim());
  const testingChat = testingKey === "form:chat";
  const testingEmbed = testingKey === "form:embedding";

  const hasAdvancedOverrides =
    form.options.topP !== null ||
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
    form.options.openaiApiMode !== "auto" ||
    Object.keys(form.options.customHeaders ?? {}).length > 0 ||
    Boolean(form.options.systemPromptPrefix.trim());

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
        onClick={onClose}
      />

      {/* Slide-over panel */}
      <form
        onSubmit={onSubmit}
        className="relative z-10 flex h-full w-full max-w-2xl flex-col border-l shadow-2xl"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-strong)",
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between gap-3 border-b px-5 py-4"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="min-w-0">
            <h2 className="text-base font-semibold truncate">
              {form.id ? t("drawerEditTitle") : t("drawerCreateTitle")}
            </h2>
            {form.model && (
              <p
                className="text-xs font-mono truncate mt-0.5"
                style={{ color: "var(--text-muted)" }}
              >
                {form.providerType} · {form.model}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 cursor-pointer hover:bg-[var(--bg-hover)]"
            aria-label="Close drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Tabs */}
        <div
          className="flex items-center gap-1 border-b px-5 pt-2"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => setDrawerTab("basic")}
            className="inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold cursor-pointer transition-colors"
            style={{
              borderColor:
                drawerTab === "basic" ? "var(--accent)" : "transparent",
              color:
                drawerTab === "basic"
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t("drawerBasicTab")}</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerTab("advanced")}
            className="inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold cursor-pointer transition-colors"
            style={{
              borderColor:
                drawerTab === "advanced" ? "var(--accent)" : "transparent",
              color:
                drawerTab === "advanced"
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{t("drawerAdvancedTab")}</span>
            {hasAdvancedOverrides && (
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: "var(--accent)" }}
              />
            )}
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          {drawerTab === "basic" ? (
            <ProviderBasicTab
              form={form}
              discoveringModels={discoveringModels}
              discoveredModels={discoveredModels}
              discoverError={discoverError}
              onChange={onChange}
              onApplyPreset={onApplyPreset}
              onDiscoverModels={onDiscoverModels}
            />
          ) : (
            <ProviderAdvancedTab form={form} onChange={onChange} />
          )}
        </div>

        {/* Test result banner + Sticky Footer */}
        <div
          className="border-t px-5 py-3.5 space-y-2.5"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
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
                disabled={saving || !form.name.trim() || !form.model.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{t("save")}</span>
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
