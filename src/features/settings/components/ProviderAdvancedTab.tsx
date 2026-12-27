"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  DEFAULT_PROVIDER_OPTIONS,
  type AiProviderOptions,
} from "@/lib/ai/provider-options";
import type { ProviderFormState } from "../types";
import {
  ProviderCapabilitiesSection,
  ProviderNetworkingSection,
  type ProviderHeaderRow as HeaderRow,
} from "./ProviderAdvancedSections";
import {
  ReasoningThinkingSection,
  SamplingPresetsSection,
} from "./ProviderAdvancedTabParts";
import { ProviderRequestOverridesSection } from "./ProviderRequestOverridesSection";

interface ProviderAdvancedTabProps {
  form: ProviderFormState;
  onChange: (next: ProviderFormState) => void;
}

function useSyncedDraft(externalValue: string) {
  const [draft, setDraft] = useState(externalValue);
  const focusedRef = useRef(false);
  useEffect(() => {
    if (!focusedRef.current) {
      setDraft(externalValue);
    }
  }, [externalValue]);
  return { draft, setDraft, focusedRef };
}

function useHeaderRows(
  customHeaders: Record<string, string> | undefined,
  patchOptions: (patch: Partial<AiProviderOptions>) => void
) {
  const nextUidRef = useRef(1);
  const toHeaderRows = (headers?: Record<string, string>): HeaderRow[] =>
    Object.entries(headers ?? {}).map(([key, value]) => ({
      uid: `hdr-${nextUidRef.current++}`,
      key,
      value,
    }));

  const [headerRows, setHeaderRows] = useState<HeaderRow[]>(() =>
    toHeaderRows(customHeaders)
  );
  const lastSyncedHeadersRef = useRef<string>(
    JSON.stringify(customHeaders ?? {})
  );

  useEffect(() => {
    const serialized = JSON.stringify(customHeaders ?? {});
    if (serialized !== lastSyncedHeadersRef.current) {
      lastSyncedHeadersRef.current = serialized;
      setHeaderRows(toHeaderRows(customHeaders));
    }
  }, [customHeaders]);

  const syncRowsToParent = (rows: HeaderRow[]) => {
    setHeaderRows(rows);
    const nextMap: Record<string, string> = {};
    for (const row of rows) {
      const trimmedKey = row.key.trim();
      if (trimmedKey) {
        nextMap[trimmedKey] = row.value;
      }
    }
    lastSyncedHeadersRef.current = JSON.stringify(nextMap);
    patchOptions({ customHeaders: nextMap });
  };

  const updateHeaderEntry = (uid: string, nextKey: string, nextVal: string) => {
    syncRowsToParent(
      headerRows.map((row) =>
        row.uid === uid ? { ...row, key: nextKey, value: nextVal } : row
      )
    );
  };

  const removeHeaderEntry = (uid: string) => {
    syncRowsToParent(headerRows.filter((row) => row.uid !== uid));
  };

  const addHeaderEntry = () => {
    if (headerRows.length >= 10) return;
    const existingKeys = new Set(headerRows.map((r) => r.key.trim()));
    let candidate = "X-Custom-Header";
    let n = 1;
    while (existingKeys.has(candidate)) {
      n++;
      candidate = `X-Custom-Header-${n}`;
    }
    syncRowsToParent([
      ...headerRows,
      { uid: `hdr-${nextUidRef.current++}`, key: candidate, value: "" },
    ]);
  };

  return { headerRows, addHeaderEntry, updateHeaderEntry, removeHeaderEntry };
}

export function ProviderAdvancedTab({
  form,
  onChange,
}: ProviderAdvancedTabProps) {
  const { t } = useApp();
  const isAnthropic = form.providerType === "anthropic";
  const maxTemp = isAnthropic ? 1.0 : 2.0;
  const opts = form.options;

  const patchOptions = (patch: Partial<AiProviderOptions>) => {
    onChange({
      ...form,
      options: { ...opts, ...patch },
    });
  };

  const maxTokens = useSyncedDraft(String(form.maxTokens));
  const seed = useSyncedDraft(opts.seed !== null ? String(opts.seed) : "");
  const stop = useSyncedDraft((opts.stopSequences ?? []).join(", "));
  const headers = useHeaderRows(opts.customHeaders, patchOptions);

  const isUnlimitedTimeout = opts.timeoutMs === 0;
  const timeoutSec =
    typeof opts.timeoutMs === "number" && opts.timeoutMs > 0
      ? Math.round(opts.timeoutMs / 1000)
      : "";

  return (
    <div className="space-y-6">
      <SamplingPresetsSection
        form={form}
        isAnthropic={isAnthropic}
        maxTemp={maxTemp}
        maxTokensDraft={maxTokens.draft}
        maxTokensFocusedRef={maxTokens.focusedRef}
        setMaxTokensDraft={maxTokens.setDraft}
        seedDraft={seed.draft}
        seedFocusedRef={seed.focusedRef}
        setSeedDraft={seed.setDraft}
        stopDraft={stop.draft}
        stopFocusedRef={stop.focusedRef}
        setStopDraft={stop.setDraft}
        onChange={onChange}
        patchOptions={patchOptions}
      />

      <ReasoningThinkingSection
        providerType={form.providerType}
        opts={opts}
        patchOptions={patchOptions}
      />

      <ProviderCapabilitiesSection opts={opts} patchOptions={patchOptions} />

      <ProviderNetworkingSection
        timeoutSec={timeoutSec}
        isUnlimitedTimeout={isUnlimitedTimeout}
        headerRows={headers.headerRows}
        patchOptions={patchOptions}
        addHeaderEntry={headers.addHeaderEntry}
        updateHeaderEntry={headers.updateHeaderEntry}
        removeHeaderEntry={headers.removeHeaderEntry}
      />

      <ProviderRequestOverridesSection form={form} onChange={onChange} />

      <div className="space-y-1.5">
        <label className="block text-xs font-semibold">
          {t("advSystemPromptTitle")}
        </label>
        <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {t("advSystemPromptSubtitle")}
        </p>
        <textarea
          rows={3}
          maxLength={2000}
          value={opts.systemPromptPrefix}
          onChange={(e) => patchOptions({ systemPromptPrefix: e.target.value })}
          placeholder={t("advSystemPromptPlaceholder")}
          className="w-full rounded-lg border px-3 py-2 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        />
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() =>
            onChange({
              ...form,
              temperature: 0.4,
              maxTokens: 4096,
              options: { ...DEFAULT_PROVIDER_OPTIONS, customHeaders: {} },
            })
          }
          className="inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer hover:opacity-80"
          style={{ color: "var(--text-secondary)" }}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{t("advResetDefaults")}</span>
        </button>
      </div>
    </div>
  );
}
