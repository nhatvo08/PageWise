"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Coins,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Zap,
} from "lucide-react";
import {
  fetchControlCenterSnapshotApi,
  runControlCenterRepairApi,
} from "../control-center-api";
import type {
  AiBudgetEnforcementMode,
  AiGovernanceSettings,
  ControlCenterSnapshotDTO,
} from "../governance-types";
import type { SaveIndicatorState } from "../types";
import { SaveStatusBadge } from "./SaveStatusBadge";

export interface AiGovernanceSectionProps {
  locale: "vi" | "en";
  settings: AiGovernanceSettings;
  saveStatus: SaveIndicatorState;
  onChange: (next: AiGovernanceSettings, immediate?: boolean) => void;
}

export function AiGovernanceSection({
  locale,
  settings,
  saveStatus,
  onChange,
}: AiGovernanceSectionProps) {
  const isVi = locale === "vi";
  const [snapshot, setSnapshot] = useState<ControlCenterSnapshotDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [resettingCircuits, setResettingCircuits] = useState(false);
  const [newModel, setNewModel] = useState("");
  const [newInputPrice, setNewInputPrice] = useState("1.0");
  const [newOutputPrice, setNewOutputPrice] = useState("3.0");

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    try {
      setSnapshot(await fetchControlCenterSnapshotApi());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  const patch = (partial: Partial<AiGovernanceSettings>, immediate = false) => {
    onChange({ ...settings, ...partial }, immediate);
  };

  const handleResetCircuits = async () => {
    setResettingCircuits(true);
    try {
      await runControlCenterRepairApi("reset_circuit_breakers");
      await loadSnapshot();
    } finally {
      setResettingCircuits(false);
    }
  };

  const addCustomPrice = () => {
    const key = newModel.trim().toLowerCase();
    if (!key) return;
    const inputPer1M = Math.max(0, Number(newInputPrice) || 0);
    const outputPer1M = Math.max(0, Number(newOutputPrice) || 0);
    patch(
      {
        customModelPricing: {
          ...settings.customModelPricing,
          [key]: { inputPer1M, outputPer1M },
        },
      },
      true
    );
    setNewModel("");
  };

  const removeCustomPrice = (key: string) => {
    const next = { ...settings.customModelPricing };
    delete next[key];
    patch({ customModelPricing: next }, true);
  };

  const budget = snapshot?.budget;

  return (
    <div className="space-y-5">
      {/* Global Air-Gap Kill-Switch */}
      <section
        className="rounded-xl border p-5 space-y-3"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: settings.airGapLocalOnly ? "var(--accent)" : "var(--border-subtle)",
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <ShieldCheck className="h-5 w-5 mt-0.5 shrink-0" style={{ color: "var(--accent)" }} />
            <div>
              <h2 className="text-base font-semibold">
                {isVi
                  ? "Chế độ Air-Gap Cục bộ Toàn cục (Global Local-Only Kill-Switch)"
                  : "Global AI Air-Gap (Local-Only Kill-Switch)"}
              </h2>
              <p className="mt-0.5 text-xs text-text-secondary">
                {isVi
                  ? "Khi bật, MỌI tác vụ AI trên toàn bộ ứng dụng bị ép chỉ gọi provider loopback cục bộ (Ollama/LM Studio tại localhost/127.0.0.1). Mọi lời gọi Cloud AI sẽ bị máy chủ chặn cứng (HTTP 403)."
                  : "When enabled, EVERY AI task across PageWise is restricted to local loopback providers (Ollama/LM Studio on localhost/127.0.0.1). All cloud AI calls are strictly blocked server-side (HTTP 403)."}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <SaveStatusBadge status={saveStatus} />
            <button
              type="button"
              role="switch"
              aria-checked={settings.airGapLocalOnly}
              aria-label={isVi ? "Bật chế độ Air-Gap cục bộ" : "Enable Global AI Air-Gap"}
              onClick={() => patch({ airGapLocalOnly: !settings.airGapLocalOnly }, true)}
              className={`inline-flex w-10 h-6 rounded-full p-1 transition-colors ${
                settings.airGapLocalOnly ? "bg-accent justify-end" : "bg-text-muted justify-start"
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-white" />
            </button>
          </div>
        </div>

        {settings.airGapLocalOnly && snapshot && snapshot.providers.localCount === 0 && (
          <div
            className="flex items-center gap-2 rounded-lg border px-3 py-2 text-xs"
            style={{
              borderColor: "var(--danger)",
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>
              {isVi
                ? "Cảnh báo: Chưa có nhà cung cấp cục bộ (loopback) nào. Mọi yêu cầu AI sẽ bị từ chối cho tới khi bạn thêm Ollama hoặc tắt Air-Gap."
                : "Warning: No local loopback provider configured. All AI calls will be rejected until you add Ollama or disable Air-Gap."}
            </span>
          </div>
        )}
      </section>

      {/* AI Spend & Token Budget Governance */}
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Coins className="h-4 w-4 text-accent" />
            <h3 className="text-sm font-semibold">
              {isVi ? "Hạn mức Ngân sách & Token Toàn hệ thống" : "System-Wide AI Spend & Token Budgets"}
            </h3>
          </div>
          <button
            type="button"
            onClick={() => void loadSnapshot()}
            className="inline-flex items-center gap-1 rounded-lg border border-border-subtle px-2.5 py-1 text-xs hover:bg-bg-hover"
          >
            <RefreshCw size={12} className={loading ? "animate-spin" : ""} />
            <span>{isVi ? "Cập nhật" : "Refresh"}</span>
          </button>
        </div>

        {budget && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {[
              {
                label: isVi ? "Chi tiêu hôm nay" : "Today's Spend",
                val: `$${budget.todayUsd.toFixed(4)}`,
                cap: budget.dailyBudgetUsd > 0 ? `$${budget.dailyBudgetUsd}` : isVi ? "Không giới hạn" : "Unlimited",
                pct: budget.dailyUsdPct,
              },
              {
                label: isVi ? "Chi tiêu tháng này" : "This Month's Spend",
                val: `$${budget.monthUsd.toFixed(4)}`,
                cap: budget.monthlyBudgetUsd > 0 ? `$${budget.monthlyBudgetUsd}` : isVi ? "Không giới hạn" : "Unlimited",
                pct: budget.monthlyUsdPct,
              },
              {
                label: isVi ? "Token hôm nay" : "Today's Tokens",
                val: budget.todayTokens.toLocaleString(),
                cap: budget.dailyTokenLimit > 0 ? budget.dailyTokenLimit.toLocaleString() : isVi ? "Không giới hạn" : "Unlimited",
                pct: budget.dailyTokenPct,
              },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-border-subtle bg-bg-primary p-3 space-y-1.5">
                <div className="text-[11px] text-text-muted">{item.label}</div>
                <div className="text-sm font-bold font-mono">{item.val}</div>
                <div className="text-[10.5px] text-text-secondary">
                  {isVi ? "Trần:" : "Cap:"} {item.cap}
                </div>
                {item.pct > 0 && (
                  <div className="h-1.5 w-full rounded-full bg-bg-secondary overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.min(100, item.pct)}%`,
                        backgroundColor: item.pct >= 100 ? "var(--danger)" : item.pct >= 80 ? "var(--warning)" : "var(--accent)",
                      }}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-medium text-text-secondary block">
              {isVi ? "Trần USD / ngày (0 = tắt)" : "Daily USD cap (0 = off)"}
            </span>
            <input
              type="number"
              min={0}
              max={10000}
              step={0.5}
              value={settings.dailyBudgetUsd}
              onChange={(e) => patch({ dailyBudgetUsd: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5 font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-text-secondary block">
              {isVi ? "Trần USD / tháng (0 = tắt)" : "Monthly USD cap (0 = off)"}
            </span>
            <input
              type="number"
              min={0}
              max={100000}
              step={1}
              value={settings.monthlyBudgetUsd}
              onChange={(e) => patch({ monthlyBudgetUsd: Math.max(0, Number(e.target.value) || 0) })}
              className="w-full rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5 font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-text-secondary block">
              {isVi ? "Trần Token / ngày (0 = tắt)" : "Daily Token cap (0 = off)"}
            </span>
            <input
              type="number"
              min={0}
              step={50000}
              value={settings.dailyTokenLimit}
              onChange={(e) => patch({ dailyTokenLimit: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })}
              className="w-full rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5 font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-text-secondary block">
              {isVi ? "Hành động khi vượt ngưỡng" : "Enforcement on breach"}
            </span>
            <select
              value={settings.budgetEnforcement}
              onChange={(e) =>
                patch({ budgetEnforcement: e.target.value as AiBudgetEnforcementMode }, true)
              }
              className="w-full rounded-lg border border-border-subtle bg-bg-primary px-2.5 py-1.5"
            >
              <option value="warn">{isVi ? "Cảnh báo (Warn)" : "Warn only"}</option>
              <option value="degrade_fast">
                {isVi ? "Tự hạ sang Fast Model" : "Auto-degrade to Fast model"}
              </option>
              <option value="block">{isVi ? "Chặn cứng (HTTP 429)" : "Hard Block (HTTP 429)"}</option>
            </select>
          </label>
        </div>
      </section>

      {/* Circuit Breaker & Provider Health Matrix */}
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-accent" />
            <h3 className="text-sm font-semibold">
              {isVi ? "Mạch ngắt tự động (Circuit Breaker) & Trạng thái Provider" : "Provider Circuit Breaker & Live Health"}
            </h3>
          </div>
          <button
            type="button"
            disabled={resettingCircuits}
            onClick={() => void handleResetCircuits()}
            className="inline-flex items-center gap-1 rounded-lg border border-border-subtle px-2.5 py-1 text-xs hover:bg-bg-hover disabled:opacity-50"
          >
            <RotateCcw size={12} />
            <span>{isVi ? "Đặt lại tất cả mạch" : "Reset all circuits"}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-medium text-text-secondary block">
              {isVi ? "Ngưỡng lỗi liên tiếp để ngắt mạch (1–10)" : "Consecutive failures to trip (1–10)"}
            </span>
            <input
              type="number"
              min={1}
              max={10}
              value={settings.circuitBreakerThreshold}
              onChange={(e) =>
                patch({
                  circuitBreakerThreshold: Math.max(1, Math.min(10, Math.trunc(Number(e.target.value) || 3))),
                })
              }
              className="w-full rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5 font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-text-secondary block">
              {isVi ? "Thời gian hạ nhiệt (giây, 5–600)" : "Cooldown duration (sec, 5–600)"}
            </span>
            <input
              type="number"
              min={5}
              max={600}
              step={5}
              value={settings.circuitBreakerCooldownSec}
              onChange={(e) =>
                patch({
                  circuitBreakerCooldownSec: Math.max(5, Math.min(600, Math.trunc(Number(e.target.value) || 30))),
                })
              }
              className="w-full rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5 font-mono"
            />
          </label>
        </div>

        {snapshot && snapshot.providers.items.length > 0 && (
          <div className="space-y-1.5">
            {snapshot.providers.items.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border-subtle bg-bg-primary px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-semibold">{p.name}</span>
                  <span className="ml-2 font-mono text-[11px] text-text-muted">{p.model}</span>
                  {p.isLocalLoopback && (
                    <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-[10px] font-medium text-accent">
                      Local
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-[11px] font-mono">
                  <span className="text-text-muted">
                    {isVi ? "Lỗi:" : "Err:"} {p.consecutiveFailures}
                  </span>
                  <span
                    className="rounded-full px-2 py-0.5 font-semibold"
                    style={{
                      backgroundColor: p.circuitOpen ? "var(--danger-soft)" : "var(--success-soft)",
                      color: p.circuitOpen ? "var(--danger)" : "var(--success)",
                    }}
                  >
                    {p.circuitOpen
                      ? isVi
                        ? `Ngắt (${p.cooldownRemainingSec}s)`
                        : `Open (${p.cooldownRemainingSec}s)`
                      : isVi
                        ? "Sẵn sàng"
                        : "Healthy"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Custom Model Pricing Overrides */}
      <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-accent" />
          <h3 className="text-sm font-semibold">
            {isVi ? "Bảng giá Model tùy chỉnh (USD / 1M tokens)" : "Custom Model Pricing Table (USD / 1M tokens)"}
          </h3>
        </div>
        <p className="text-xs text-text-secondary">
          {isVi
            ? "Ghi đè đơn giá tham chiếu cho các model mới, model tự host (đặt 0 / 0) hoặc proxy tùy chỉnh để tính ngân sách chính xác."
            : "Override reference pricing for custom models, relays, or self-hosted endpoints (set 0 / 0) for accurate budget enforcement."}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px_110px_auto] gap-2 text-xs">
          <input
            type="text"
            value={newModel}
            onChange={(e) => setNewModel(e.target.value)}
            placeholder={isVi ? "Tên model (vd: llama3, gpt-4.1)" : "Model pattern (e.g. llama3, gpt-4.1)"}
            className="rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5 font-mono"
          />
          <input
            type="number"
            min={0}
            step={0.05}
            value={newInputPrice}
            onChange={(e) => setNewInputPrice(e.target.value)}
            aria-label={isVi ? "Giá Input / 1M" : "Input USD / 1M"}
            placeholder="In $"
            className="rounded-lg border border-border-subtle bg-bg-primary px-2.5 py-1.5 font-mono"
          />
          <input
            type="number"
            min={0}
            step={0.05}
            value={newOutputPrice}
            onChange={(e) => setNewOutputPrice(e.target.value)}
            aria-label={isVi ? "Giá Output / 1M" : "Output USD / 1M"}
            placeholder="Out $"
            className="rounded-lg border border-border-subtle bg-bg-primary px-2.5 py-1.5 font-mono"
          />
          <button
            type="button"
            onClick={addCustomPrice}
            disabled={!newModel.trim()}
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-accent px-3 py-1.5 font-semibold text-accent-foreground disabled:opacity-40"
          >
            <Plus size={13} />
            <span>{isVi ? "Thêm" : "Add"}</span>
          </button>
        </div>

        {Object.keys(settings.customModelPricing).length > 0 && (
          <div className="space-y-1.5">
            {Object.entries(settings.customModelPricing).map(([key, price]) => (
              <div
                key={key}
                className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-bg-primary px-3 py-1.5 text-xs font-mono"
              >
                <span className="truncate font-semibold">{key}</span>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-text-secondary">
                    In ${price.inputPer1M} · Out ${price.outputPer1M}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeCustomPrice(key)}
                    className="text-danger hover:opacity-80"
                    aria-label={isVi ? `Xóa ${key}` : `Remove ${key}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
