import { Coins, RefreshCw } from "lucide-react";
import type { AiBudgetEnforcementMode, AiGovernanceSettings, ControlCenterSnapshotDTO } from "../governance-types";

export function AiBudgetSettings({ budget, settings, patch, isVi, loading, loadSnapshot }: {
  budget?: ControlCenterSnapshotDTO["budget"];
  settings: AiGovernanceSettings;
  patch: (partial: Partial<AiGovernanceSettings>, immediate?: boolean) => void;
  isVi: boolean;
  loading: boolean;
  loadSnapshot: () => Promise<void>;
}) {
  return (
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
  );
}
