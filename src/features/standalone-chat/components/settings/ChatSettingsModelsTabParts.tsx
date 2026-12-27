"use client";

import React from "react";
import {
  Brain,
  Check,
  Copy,
  Loader2,
  Pencil,
  PlugZap,
  Star,
  Trash2,
} from "lucide-react";
import type {
  AppSettingsValues,
  ChatReasoningDefault,
  ProviderRow,
} from "@/features/settings";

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

export function ModelsDefaultsSection({
  isVi,
  providers,
  appSettings,
  onUpdateSettings,
}: {
  isVi: boolean;
  providers: ProviderRow[];
  appSettings: AppSettingsValues;
  onUpdateSettings: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}) {
  return (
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
  );
}

export function ProviderRowCard({
  isVi,
  provider,
  badge,
  testing,
  busy,
  confirmingDelete,
  onTest,
  onSetDefault,
  onEdit,
  onClone,
  onRequestDelete,
  onConfirmDelete,
}: {
  isVi: boolean;
  provider: ProviderRow;
  badge?: { ok: boolean; msg: string };
  testing: boolean;
  busy: boolean;
  confirmingDelete: boolean;
  onTest: () => void;
  onSetDefault: () => void;
  onEdit: () => void;
  onClone: () => void;
  onRequestDelete: () => void;
  onConfirmDelete: () => void;
}) {
  return (
    <div
      className="rounded-2xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: provider.isDefaultChat
          ? "var(--accent)"
          : "var(--border-subtle)",
      }}
    >
      <div className="min-w-0 space-y-0.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold truncate">{provider.name}</span>
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-medium"
            style={{
              backgroundColor: "var(--bg-secondary)",
              color: "var(--text-secondary)",
            }}
          >
            {provider.providerType}
          </span>
          {provider.isDefaultChat && (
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
          {provider.model} · Temp {provider.temperature} · Max {provider.maxTokens}
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onTest}
          disabled={testing}
          className="rounded-lg p-1.5 cursor-pointer hover:bg-[var(--bg-secondary)]"
          style={{ color: "var(--text-secondary)" }}
          title={isVi ? "Kiểm tra kết nối" : "Test connection"}
        >
          {testing ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <PlugZap className="h-3.5 w-3.5" />
          )}
        </button>

        {!provider.isDefaultChat && (
          <button
            type="button"
            disabled={busy}
            onClick={onSetDefault}
            className="rounded-lg p-1.5 cursor-pointer hover:bg-[var(--bg-secondary)]"
            style={{ color: "var(--text-secondary)" }}
            title={isVi ? "Đặt làm mặc định" : "Set as default chat"}
          >
            <Star className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={onEdit}
          className="rounded-lg p-1.5 cursor-pointer hover:bg-[var(--bg-secondary)]"
          style={{ color: "var(--text-secondary)" }}
          title={isVi ? "Chỉnh sửa" : "Edit"}
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          disabled={busy}
          onClick={onClone}
          className="rounded-lg p-1.5 cursor-pointer hover:bg-[var(--bg-secondary)]"
          style={{ color: "var(--text-secondary)" }}
          title={isVi ? "Nhân bản" : "Clone"}
        >
          <Copy className="h-3.5 w-3.5" />
        </button>

        {confirmingDelete ? (
          <button
            type="button"
            disabled={busy}
            onClick={onConfirmDelete}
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
            onClick={onRequestDelete}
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
}
