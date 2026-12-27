"use client";

import { useApp } from "@/components/providers/AppProvider";
import { findMatchingPreset, type ProviderPresetItem } from "../catalog";
import { applyLocalAiPreset, isLocalAi } from "../local-ai-presets";
import type { ProviderConnectionMode } from "../provider-form";
import type { DiscoveredModelOption, ProviderFormState } from "../types";
import {
  ProviderApiKeyField,
  ProviderIdentityFields,
  ThirdPartyPresetsGrid,
} from "./ProviderBasicTabParts";
import { ProviderModelsEditor } from "./ProviderModelsEditor";
import { ProviderRoleAssignments } from "./ProviderRoleAssignments";

interface ProviderBasicTabProps {
  mode: ProviderConnectionMode;
  form: ProviderFormState;
  discoveringModels: boolean;
  discoveredModels: DiscoveredModelOption[];
  discoverError: string | null;
  onChange: (next: ProviderFormState) => void;
  onApplyPreset: (preset: ProviderPresetItem) => void;
  onDiscoverModels: () => void;
}

export function ProviderBasicTab({
  mode,
  form,
  discoveringModels,
  discoveredModels,
  discoverError,
  onChange,
  onApplyPreset,
  onDiscoverModels,
}: ProviderBasicTabProps) {
  const { t, locale } = useApp();
  const activePreset = findMatchingPreset(form.providerType, form.baseUrl);
  const presetBaseUrl =
    activePreset && activePreset.id !== "custom" ? activePreset.baseUrl : "";
  const presetKeyPlaceholder =
    activePreset && activePreset.id !== "custom"
      ? locale === "en"
        ? activePreset.keyPlaceholderEn ?? activePreset.keyPlaceholder
        : activePreset.keyPlaceholder
      : "";

  return (
    <div className="space-y-5">
      {isLocalAi(form) && (
        <div className="space-y-2 rounded-lg border border-border-subtle p-3">
          <button
            type="button"
            className="text-sm font-semibold text-accent"
            onClick={() => onChange(applyLocalAiPreset(form))}
          >
            {t("localAiApply")}
          </button>
          <p className="text-xs text-text-muted">{t("localAiHint")}</p>
          {form.options.jsonRepair === "strict" && (
            <p role="status" className="text-xs">
              {form.options.contextWindow} tokens ·{" "}
              {form.options.timeoutMs === 0
                ? "∞"
                : `${Number(form.options.timeoutMs) / 1000}s`}{" "}
              · JSON ✓
            </p>
          )}
        </div>
      )}

      {mode === "third-party" && (
        <ThirdPartyPresetsGrid
          activePresetId={activePreset?.id}
          onApplyPreset={onApplyPreset}
        />
      )}

      <ProviderIdentityFields
        mode={mode}
        form={form}
        presetBaseUrl={presetBaseUrl}
        onChange={onChange}
      />

      <ProviderApiKeyField
        form={form}
        activePreset={activePreset}
        presetKeyPlaceholder={presetKeyPlaceholder}
        onChange={onChange}
      />

      <ProviderModelsEditor
        form={form}
        discoveredModels={discoveredModels}
        discoveringModels={discoveringModels}
        discoverError={discoverError}
        onChange={onChange}
        onDiscoverModels={onDiscoverModels}
      />

      <ProviderRoleAssignments form={form} onChange={onChange} />
    </div>
  );
}
