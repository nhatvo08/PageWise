"use client";

import React, { useEffect, useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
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
import {
  hasProviderAdvancedOverrides,
  ProviderDrawerFooter,
  ProviderDrawerHeader,
} from "./ProviderDrawerParts";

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

export function ProviderDrawer(props: ProviderDrawerProps) {
  return props.open ? <ProviderForm {...props} /> : null;
}

function ProviderForm({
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
  const [mode, setMode] = useState<ProviderConnectionMode>(() => {
    const preset = findMatchingPreset(form.providerType, form.baseUrl);
    return preset && preset.id !== "custom" ? "third-party" : "custom";
  });
  const [advancedOpen, setAdvancedOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const validation = validateProviderForm(form);
  const changeForm = (next: ProviderFormState) =>
    onChange(syncProviderFormModels(next));
  const hasAdvancedOverrides = hasProviderAdvancedOverrides(form.options);

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center sm:items-center sm:p-4">
      <div className="fixed inset-0 bg-black/50" onClick={onClose} />

      <form
        onSubmit={onSubmit}
        className="relative z-10 flex h-full w-full flex-col overflow-hidden border shadow-2xl sm:h-auto sm:max-h-[92vh] sm:max-w-3xl sm:rounded-2xl"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-strong)",
        }}
      >
        <ProviderDrawerHeader
          mode={mode}
          onModeChange={setMode}
          onClose={onClose}
        />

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

        <ProviderDrawerFooter
          form={form}
          saving={saving}
          canSubmit={validation.canSubmit}
          testingKey={testingKey}
          testResult={testResult}
          errorMessage={errorMessage}
          onTestChat={onTestChat}
          onTestEmbedding={onTestEmbedding}
          onClose={onClose}
        />
      </form>
    </div>
  );
}
