"use client";

import React, { useState } from "react";
import {
  Brain,
  Check,
  Copy,
  Loader2,
  Pencil,
  Plus,
  PlugZap,
  Star,
  Trash2,
} from "lucide-react";
import {
  testProviderApi,
  type AppSettingsValues,
  type ChatReasoningDefault,
  type ProviderRow,
} from "@/features/settings";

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

const REASONING_OPTIONS: Array<{
  id: ChatReasoningDefault;
  labelVi: string;
  labelEn: string;
}> = [
  { id: "auto", labelVi: "Tự động", labelEn: "Auto" },
  { id: "none", labelVi: "Tắt", labelEn: "Off" },
  { id: "minimal", labelVi: "Tối thiểu", labelEn: "Minimal" },
  { id: "low", labelVi: "Thấp", labelEn: "Low" },
  { id: "medium", labelVi: "Trung bình", labelEn: "Medium" },
  { id: "high", labelVi: "Cao", labelEn: "High" },
];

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

  return (
    <div className="space-y-5">
      {/* Default Model Routing */}
      <section className="space-y-3">
        <div
          className="text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          {isVi ? "Model mặc định cho Chat ngoài" : "Standalone Chat Model Defaults"}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block text-xs font-medium">
              {isVi ? "Model chính mặc định" : "Default Primary Model"}
            </label>
            <select
              value={appSettings.chatDefaultProviderId}
              onChange={(e) =>
                onUpdateSettings(
                  { chatDefaultProviderId: e.target.value },
                  { immediate: true }
                )
              }
              className="w-full rounded-xl border px-3 py-2 text-xs font-medium outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <option value="">
                {isVi ? "Theo Chat mặc định của hệ thống" : "Follow system Chat default"}
              </option>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.model})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-xs font-medium">
              {isVi ? "Model B (chế độ So sánh 2 model)" : "Compare Model B"}
            </label>
            <select
              value={appSettings.chatCompareProviderId}
              onChange={(e) =>
                onUpdateSettings(
                  { chatCompareProviderId: e.target.value },
                  { immediate: true }
                )
              }
              className="w-full rounded-xl border px-3 py-2 text-xs font-medium outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <option value="">
                {isVi ? "Tự động chọn model khác" : "Auto-pick another model"}
              </option>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.model})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Default Reasoning Effort */}
        <div
          className="rounded-2xl border p-3.5 space-y-2"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center gap-2 text-xs font-semibold">
            <Brain className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
            <span>
              {isVi
                ? "Mức độ Suy luận (Reasoning Effort) mặc định"
                : "Default Reasoning Effort"}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {REASONING_OPTIONS.map((opt) => {
              const active = appSettings.chatDefaultReasoningEffort === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onUpdateSettings(
                      { chatDefaultReasoningEffort: opt.id },
                      { immediate: true }
                    )
                  }
                  className="rounded-full px-3 py-1 text-[11px] font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "var(--bg-secondary)",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  {isVi ? opt.labelVi : opt.labelEn}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Full Providers Management */}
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
            {providers.map((p) => {
              const badge = testBadges[p.id];
              const isConfirming = confirmDeleteId === p.id;
              return (
                <div
                  key={p.id}
                  className="rounded-2xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: p.isDefaultChat
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  }}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold truncate">
                        {p.name}
                      </span>
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-medium"
                        style={{
                          backgroundColor: "var(--bg-secondary)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        {p.providerType}
                      </span>
                      {p.isDefaultChat && (
                        <span
                          className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: "var(--accent-soft)",
                            color: "var(--accent)",
                          }}
                        >
                          <Star className="h-2.5 w-2.5 fill-current" />
                          <span>{isVi ? "Mặc định" : "Default"}</span>
                        </span>
                      )}
                      {badge && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-medium truncate max-w-[160px]"
                          style={{
                            backgroundColor: badge.ok
                              ? "rgba(16,185,129,0.14)"
                              : "var(--danger-soft)",
                            color: badge.ok ? "#10b981" : "var(--danger)",
                          }}
                          title={badge.msg}
                        >
                          {badge.ok ? `✓ ${badge.msg}` : badge.msg}
                        </span>
                      )}
                    </div>
                    <div
                      className="text-[11px] font-mono truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {p.model} · Temp {p.temperature} · Max {p.maxTokens}
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleTest(p)}
                      disabled={testingId === p.id}
                      className="rounded-lg p-1.5 cursor-pointer hover:bg-[var(--bg-secondary)]"
                      style={{ color: "var(--text-secondary)" }}
                      title={isVi ? "Kiểm tra kết nối" : "Test connection"}
                    >
                      {testingId === p.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <PlugZap className="h-3.5 w-3.5" />
                      )}
                    </button>

                    {!p.isDefaultChat && (
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={async () => {
                          setBusyId(p.id);
                          try {
                            await onSetDefaultProvider(p.id);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="rounded-lg p-1.5 cursor-pointer hover:bg-[var(--bg-secondary)]"
                        style={{ color: "var(--text-secondary)" }}
                        title={isVi ? "Đặt làm mặc định" : "Set as default chat"}
                      >
                        <Star className="h-3.5 w-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onEditProvider(p)}
                      className="rounded-lg p-1.5 cursor-pointer hover:bg-[var(--bg-secondary)]"
                      style={{ color: "var(--text-secondary)" }}
                      title={isVi ? "Chỉnh sửa" : "Edit"}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={busyId === p.id}
                      onClick={async () => {
                        setBusyId(p.id);
                        try {
                          await onCloneProvider(p.id);
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="rounded-lg p-1.5 cursor-pointer hover:bg-[var(--bg-secondary)]"
                      style={{ color: "var(--text-secondary)" }}
                      title={isVi ? "Nhân bản" : "Clone"}
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>

                    {isConfirming ? (
                      <button
                        type="button"
                        disabled={busyId === p.id}
                        onClick={async () => {
                          setBusyId(p.id);
                          try {
                            await onDeleteProvider(p.id);
                            setConfirmDeleteId(null);
                          } finally {
                            setBusyId(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer"
                        style={{
                          backgroundColor: "var(--danger-soft)",
                          color: "var(--danger)",
                        }}
                      >
                        <Check className="h-3 w-3" />
                        <span>{isVi ? "Xóa?" : "Delete?"}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(p.id)}
                        className="rounded-lg p-1.5 cursor-pointer hover:bg-[var(--danger-soft)]"
                        style={{ color: "var(--danger)" }}
                        title={isVi ? "Xóa provider" : "Delete provider"}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
