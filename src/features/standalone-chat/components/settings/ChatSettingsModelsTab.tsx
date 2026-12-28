"use client";

import React, { useState } from "react";
import { Plus } from "lucide-react";
import {
  testProviderApi,
  type AppSettingsValues,
  type ProviderRow,
} from "@/features/settings";
import {
  ModelsDefaultsSection,
  ProviderRowCard,
} from "./ChatSettingsModelsTabParts";
import { ChatRoutingSettingsCard } from "./ChatRoutingSettingsCard";

interface ChatSettingsModelsTabProps {
  providers: ProviderRow[];
  appSettings: AppSettingsValues;
  locale: "vi" | "en";
  onUpdateSettings: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
  onAddProvider: () => void;
  onEditProvider: (provider: ProviderRow) => void;
  onCloneProvider: (id: string) => Promise<void>;
  onDeleteProvider: (id: string) => Promise<void>;
  onSetDefaultProvider: (id: string) => Promise<void>;
}

export function ChatSettingsModelsTab({
  providers,
  appSettings,
  locale,
  onUpdateSettings,
  onAddProvider,
  onEditProvider,
  onCloneProvider,
  onDeleteProvider,
  onSetDefaultProvider,
}: ChatSettingsModelsTabProps) {
  const isVi = locale === "vi";
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testBadges, setTestBadges] = useState<
    Record<string, { ok: boolean; msg: string }>
  >({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleTest = async (p: ProviderRow) => {
    setTestingId(p.id);
    try {
      const res = await testProviderApi({ providerId: p.id });
      setTestBadges((prev) => ({
        ...prev,
        [p.id]: {
          ok: res.ok,
          msg: res.ok
            ? `${res.latencyMs ?? 0}ms`
            : res.error || (isVi ? "Lỗi kết nối" : "Connection failed"),
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const runBusy = async (id: string, task: () => Promise<void>) => {
    setBusyId(id);
    try {
      await task();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <ModelsDefaultsSection
        isVi={isVi}
        providers={providers}
        appSettings={appSettings}
        onUpdateSettings={onUpdateSettings}
      />

      <ChatRoutingSettingsCard
        isVi={isVi}
        providers={providers}
        appSettings={appSettings}
        onUpdateSettings={onUpdateSettings}
      />

      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div
            className="text-[11px] font-semibold uppercase tracking-wider"
            style={{ color: "var(--text-muted)" }}
          >
            {isVi
              ? `Danh sách AI Providers (${providers.length})`
              : `AI Providers (${providers.length})`}
          </div>
          <button
            type="button"
            onClick={onAddProvider}
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isVi ? "Thêm Provider" : "Add Provider"}</span>
          </button>
        </div>

        {providers.length === 0 ? (
          <div
            className="rounded-2xl border border-dashed p-6 text-center text-xs"
            style={{
              borderColor: "var(--border-strong)",
              color: "var(--text-muted)",
            }}
          >
            {isVi
              ? "Chưa có AI Provider nào. Nhấn 'Thêm Provider' để kết nối OpenAI, Gemini, Claude hoặc Ollama."
              : "No AI providers yet. Click 'Add Provider' to connect OpenAI, Gemini, Claude, or Ollama."}
          </div>
        ) : (
          <div className="space-y-2">
            {providers.map((p) => (
              <ProviderRowCard
                key={p.id}
                isVi={isVi}
                provider={p}
                badge={testBadges[p.id]}
                testing={testingId === p.id}
                busy={busyId === p.id}
                confirmingDelete={confirmDeleteId === p.id}
                onTest={() => void handleTest(p)}
                onSetDefault={() =>
                  void runBusy(p.id, () => onSetDefaultProvider(p.id))
                }
                onEdit={() => onEditProvider(p)}
                onClone={() => void runBusy(p.id, () => onCloneProvider(p.id))}
                onRequestDelete={() => setConfirmDeleteId(p.id)}
                onConfirmDelete={() =>
                  void runBusy(p.id, async () => {
                    await onDeleteProvider(p.id);
                    setConfirmDeleteId(null);
                  })
                }
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
