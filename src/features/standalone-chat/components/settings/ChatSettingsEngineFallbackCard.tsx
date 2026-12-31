"use client";

import React, { useMemo } from "react";
import {
  ArrowDown,
  ArrowUp,
  Clock,
  Cpu,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from "lucide-react";
import type { AppSettingsValues, ProviderRow } from "@/features/settings";

export function ChatSettingsEngineFallbackCard({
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
  const providerById = useMemo(
    () => new Map(providers.map((p) => [p.id, p])),
    [providers]
  );

  const fallbackChain = appSettings.aiFallbackChain;
  const availableForFallback = providers.filter(
    (p) => !fallbackChain.includes(p.id)
  );

  const addToFallback = (id: string) => {
    if (!id || fallbackChain.includes(id)) return;
    onUpdateSettings(
      { aiFallbackChain: [...fallbackChain, id] },
      { immediate: true }
    );
  };

  const removeFromFallback = (id: string) => {
    onUpdateSettings(
      { aiFallbackChain: fallbackChain.filter((x) => x !== id) },
      { immediate: true }
    );
  };

  const moveFallback = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= fallbackChain.length) return;
    const next = [...fallbackChain];
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    onUpdateSettings({ aiFallbackChain: next }, { immediate: true });
  };

  return (
    <section className="space-y-3">
      <div
        className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
        style={{ color: "var(--text-muted)" }}
      >
        <ShieldAlert className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
        <span>
          {isVi
            ? "Độ bền bỉ, Thử lại & Chuỗi dự phòng (Fallback Chain)"
            : "Reliability, Retries & Fallback Chain"}
        </span>
      </div>

      <div
        className="rounded-2xl border p-4 space-y-4"
        style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <RefreshCw className="h-3.5 w-3.5 opacity-75" />
              <span>{isVi ? "Số lần thử lại toàn cục (0–5)" : "Global Max Retries (0–5)"}</span>
            </span>
            <input
              type="number"
              min={0}
              max={5}
              value={appSettings.aiMaxRetries}
              onChange={(e) =>
                onUpdateSettings(
                  { aiMaxRetries: Math.max(0, Math.min(5, Math.trunc(Number(e.target.value) || 0))) },
                  { immediate: true }
                )
              }
              className="w-full rounded-xl border px-2.5 py-1.5 text-xs outline-none"
              style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
            />
          </label>

          <label className="space-y-1 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Clock className="h-3.5 w-3.5 opacity-75" />
              <span>
                {isVi
                  ? "Timeout yêu cầu (giây, 0 = không giới hạn)"
                  : "Request Timeout (sec, 0 = unlimited)"}
              </span>
            </span>
            <input
              type="number"
              min={0}
              max={3600}
              step={5}
              value={appSettings.aiRequestTimeoutSec}
              onChange={(e) => {
                const n = Math.trunc(Number(e.target.value) || 0);
                onUpdateSettings(
                  { aiRequestTimeoutSec: n <= 0 ? 0 : Math.max(10, Math.min(3600, n)) },
                  { immediate: true }
                );
              }}
              className="w-full rounded-xl border px-2.5 py-1.5 text-xs outline-none"
              style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
            />
          </label>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold flex items-center gap-1.5">
              <Cpu className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
              <span>{isVi ? "Chuỗi Provider dự phòng tự động" : "Automatic Fallback Provider Chain"}</span>
            </span>
            {availableForFallback.length > 0 && (
              <select
                value=""
                onChange={(e) => addToFallback(e.target.value)}
                className="rounded-full border px-2.5 py-1 text-[11px] font-medium outline-none cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-secondary)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--accent)",
                }}
              >
                <option value="">
                  {isVi ? "+ Thêm provider dự phòng..." : "+ Add fallback provider..."}
                </option>
                {availableForFallback.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.model})
                  </option>
                ))}
              </select>
            )}
          </div>

          {fallbackChain.length === 0 ? (
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {isVi
                ? "Chưa cấu hình chuỗi dự phòng. Khi provider chính bị lỗi hạn mức/mạng, hệ thống sẽ thử lần lượt theo thứ tự ở đây."
                : "No fallback chain configured. Add backup providers to auto-failover on rate-limits or outages."}
            </p>
          ) : (
            <div className="space-y-1.5">
              {fallbackChain.map((pid, idx) => {
                const prov = providerById.get(pid);
                return (
                  <div
                    key={pid}
                    className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                    style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="font-mono text-[10.5px] font-semibold"
                        style={{ color: "var(--accent)" }}
                      >
                        #{idx + 1}
                      </span>
                      <span className="font-medium truncate">
                        {prov ? `${prov.name} (${prov.model})` : pid}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveFallback(idx, -1)}
                        className="rounded-lg p-1 cursor-pointer disabled:opacity-30 hover:bg-[var(--bg-elevated)]"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === fallbackChain.length - 1}
                        onClick={() => moveFallback(idx, 1)}
                        className="rounded-lg p-1 cursor-pointer disabled:opacity-30 hover:bg-[var(--bg-elevated)]"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFromFallback(pid)}
                        className="rounded-lg p-1 cursor-pointer hover:bg-[var(--danger-soft)]"
                        style={{ color: "var(--danger)" }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
