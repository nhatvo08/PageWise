"use client";

import React from "react";
import { Sparkles } from "lucide-react";
import type { AppSettingsValues, ProviderRow } from "@/features/settings";

interface ChatRoutingSettingsCardProps {
  isVi: boolean;
  providers: ProviderRow[];
  appSettings: AppSettingsValues;
  onUpdateSettings: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}

export function ChatRoutingSettingsCard({
  isVi,
  providers,
  appSettings,
  onUpdateSettings,
}: ChatRoutingSettingsCardProps) {
  const cfg = appSettings.chatRoutingConfig;

  const updateRouting = (patch: Partial<typeof cfg>) => {
    onUpdateSettings(
      { chatRoutingConfig: { ...cfg, ...patch } },
      { immediate: true }
    );
  };

  return (
    <section
      className="rounded-2xl border p-4 space-y-3"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>
              {isVi
                ? "Định tuyến Model tự động (Smart Auto-Routing · 0ms)"
                : "Smart Auto-Routing (Deterministic · 0ms)"}
            </span>
          </div>
          <p className="mt-0.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
            {isVi
              ? "Tự động chọn model Nhanh cho câu ngắn, Cân bằng cho câu thường và Chuyên sâu cho nghiên cứu/đa tệp/code mà không tốn thêm token phân loại."
              : "Automatically routes short prompts to Fast, standard prompts to Balanced, and multi-file/research/code prompts to Deep with zero extra token overhead."}
          </p>
        </div>

        <label className="inline-flex items-center gap-1.5 cursor-pointer shrink-0 text-xs font-medium">
          <input
            type="checkbox"
            checked={cfg.enabled}
            onChange={(e) => updateRouting({ enabled: e.target.checked })}
            className="h-4 w-4 accent-[var(--accent)] cursor-pointer"
          />
          <span>{cfg.enabled ? (isVi ? "Đang bật" : "Enabled") : isVi ? "Tắt" : "Off"}</span>
        </label>
      </div>

      {cfg.enabled && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
          {(
            [
              {
                key: "fastProviderId" as const,
                label: isVi ? "Tầng Nhanh (Fast)" : "Fast Tier",
                hint: isVi ? "Hỏi nhanh, dịch ngắn" : "Short Q&A, quick translations",
              },
              {
                key: "balancedProviderId" as const,
                label: isVi ? "Tầng Cân bằng (Balanced)" : "Balanced Tier",
                hint: isVi ? "Hội thoại tiêu chuẩn" : "Everyday conversations",
              },
              {
                key: "deepProviderId" as const,
                label: isVi ? "Tầng Chuyên sâu (Deep)" : "Deep Tier",
                hint: isVi ? "Đa tệp, /research, code" : "Multi-file, /research, code",
              },
            ] as const
          ).map((tier) => (
            <div key={tier.key} className="space-y-1">
              <label className="block text-[11px] font-semibold">
                {tier.label}
              </label>
              <select
                value={cfg[tier.key]}
                onChange={(e) => updateRouting({ [tier.key]: e.target.value })}
                className="w-full rounded-xl border px-2.5 py-1.5 text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="">
                  {isVi ? "Dùng mặc định" : "Use default"}
                </option>
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.model})
                  </option>
                ))}
              </select>
              <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                {tier.hint}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
