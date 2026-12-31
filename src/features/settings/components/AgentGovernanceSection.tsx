"use client";

import React, { useState, type ReactNode } from "react";
import { CalendarClock, Coins, ShieldCheck } from "lucide-react";

export interface AgentGovernanceSectionProps {
  locale: "vi" | "en";
  renderHarness?: () => ReactNode;
  renderSchedules?: () => ReactNode;
  renderUsage?: () => ReactNode;
}

export function AgentGovernanceSection({
  locale,
  renderHarness,
  renderSchedules,
  renderUsage,
}: AgentGovernanceSectionProps) {
  const isVi = locale === "vi";
  const [subTab, setSubTab] = useState<"harness" | "schedules" | "usage">("harness");

  const tabs = [
    {
      id: "harness" as const,
      icon: ShieldCheck,
      label: isVi ? "Luật phân quyền & Subagents" : "Permission Rules & Subagents",
    },
    {
      id: "schedules" as const,
      icon: CalendarClock,
      label: isVi ? "Lịch chạy tự động (Briefings)" : "Scheduled Briefings",
    },
    {
      id: "usage" as const,
      icon: Coins,
      label: isVi ? "Phân tích Chi phí & Token" : "Usage & Spend Analytics",
    },
  ];

  return (
    <section className="rounded-xl border border-border-subtle bg-bg-elevated p-5 sm:p-6 space-y-5">
      <div>
        <h2 className="text-base font-semibold">
          {isVi
            ? "Quản trị Tập trung Agent, Luật phân quyền & Lịch tự động"
            : "Centralized Agent Governance, Permissions & Automation"}
        </h2>
        <p className="mt-0.5 text-xs text-text-secondary">
          {isVi
            ? "Đồng bộ 2 chiều với Chat Studio: thiết lập luật allow/ask/deny cho mọi công cụ Agent, quản lý hồ sơ Subagent, lịch bản tin tự động và phân tích ngân sách."
            : "Synced 2-way with Chat Studio: manage granular allow/ask/deny tool rules, Subagent profiles, recurring study briefings, and token spend analytics."}
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-border-subtle pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "var(--bg-secondary)",
                color: active ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Icon size={14} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div>
        {subTab === "harness" && renderHarness?.()}
        {subTab === "schedules" && renderSchedules?.()}
        {subTab === "usage" && renderUsage?.()}
      </div>
    </section>
  );
}
