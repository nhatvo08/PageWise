"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Search,
  Settings2,
  X,
} from "lucide-react";
import type { SaveIndicatorState } from "@/features/settings";
import {
  CHAT_SETTINGS_GROUPS,
  type ChatSettingsTabDef,
  type ChatSettingsTabId,
  TABS,
} from "./ChatSettingsTabs";
import { buildExternalSettingsHref } from "./ExternalSettingsLinkBar";

export { SettingsModalBody } from "./ChatSettingsModalBody";

export function SettingsModalSidebar({
  isVi,
  search,
  setSearch,
  filteredTabs,
  activeTab,
  activeSessionId,
  onSelectTab,
  onClose,
}: {
  isVi: boolean;
  search: string;
  setSearch: (q: string) => void;
  filteredTabs: ChatSettingsTabDef[];
  activeTab: ChatSettingsTabId;
  activeSessionId?: string | null;
  onSelectTab: (tab: ChatSettingsTabId) => void;
  onClose: () => void;
}) {
  const currentTab = TABS.find((t) => t.id === activeTab) ?? TABS[0];
  const externalHref = buildExternalSettingsHref(currentTab.externalTab, {
    sessionId: activeSessionId,
    chatTab: activeTab,
  });

  return (
    <aside
      className="flex flex-col border-b md:border-b-0 md:border-r md:w-64 shrink-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="px-4 pt-4 pb-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Settings2 className="h-4 w-4 shrink-0" style={{ color: "var(--accent)" }} />
            <h2 className="text-sm font-bold tracking-tight truncate">
              {isVi ? "Cài đặt Chat AI" : "AI Chat Settings"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="md:hidden rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-elevated)]"
            style={{ color: "var(--text-secondary)" }}
            aria-label={isVi ? "Đóng" : "Close"}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
            style={{ color: "var(--text-muted)" }}
          />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isVi ? "Tìm cài đặt..." : "Filter settings..."}
            className="w-full rounded-xl pl-8 pr-2.5 py-1.5 text-xs outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              color: "var(--text-primary)",
            }}
          />
        </div>
      </div>

      <nav className="flex md:flex-col gap-1 overflow-x-auto md:overflow-y-auto pw-chat-scroll-subtle px-2.5 pb-2.5 md:flex-1">
        {CHAT_SETTINGS_GROUPS.map((group, groupIdx) => {
          const groupTabs = filteredTabs.filter((t) => t.group === group.id);
          if (groupTabs.length === 0) return null;
          return (
            <React.Fragment key={group.id}>
              <div
                className={`hidden md:block px-3 ${groupIdx === 0 ? "pt-1" : "pt-3"} pb-1 text-[10px] font-semibold uppercase tracking-wider`}
                style={{ color: "var(--text-muted)" }}
              >
                {isVi ? group.labelVi : group.labelEn}
              </div>
              {groupTabs.map((tab) => {
                const active = tab.id === activeTab;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectTab(tab.id)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium whitespace-nowrap md:whitespace-normal text-left cursor-pointer transition-colors shrink-0"
                    style={{
                      backgroundColor: active ? "var(--accent-soft)" : "transparent",
                      color: active ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    <span className="shrink-0">{tab.icon}</span>
                    <span className="truncate">{isVi ? tab.labelVi : tab.labelEn}</span>
                  </button>
                );
              })}
            </React.Fragment>
          );
        })}
      </nav>

      <div
        className="hidden md:flex items-center gap-1 border-t p-2.5"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <Link
          href={externalHref}
          onClick={onClose}
          className="flex-1 flex items-center justify-between rounded-xl px-3 py-2 text-[11.5px] font-medium transition-colors hover:bg-[var(--bg-elevated)]"
          style={{ color: "var(--text-secondary)" }}
        >
          <span className="truncate">
            {isVi ? "Mở trong Settings Hub" : "Open in Settings Hub"}
          </span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
        </Link>
        <a
          href={externalHref}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-xl p-2 transition-colors hover:bg-[var(--bg-elevated)]"
          style={{ color: "var(--text-muted)" }}
          title={isVi ? "Mở Settings Hub ở tab mới" : "Open Settings Hub in new tab"}
          aria-label={isVi ? "Mở Settings Hub ở tab mới" : "Open Settings Hub in new tab"}
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </div>
    </aside>
  );
}

export function SettingsModalHeader({
  isVi,
  currentTabDef,
  activeSessionId,
  saveStatus,
  onClose,
}: {
  isVi: boolean;
  currentTabDef: ChatSettingsTabDef;
  activeSessionId?: string | null;
  saveStatus: SaveIndicatorState;
  onClose: () => void;
}) {
  const groupDef = CHAT_SETTINGS_GROUPS.find((g) => g.id === currentTabDef.group);
  const externalHref = buildExternalSettingsHref(currentTabDef.externalTab, {
    sessionId: activeSessionId,
    chatTab: currentTabDef.id,
  });

  return (
    <div
      className="flex items-start justify-between gap-3 border-b px-5 py-4 shrink-0"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <div className="min-w-0">
        {groupDef && (
          <div
            className="text-[10.5px] font-semibold uppercase tracking-wider mb-0.5"
            style={{ color: "var(--text-muted)" }}
          >
            {isVi ? groupDef.labelVi : groupDef.labelEn}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-bold truncate">
            {isVi ? currentTabDef.labelVi : currentTabDef.labelEn}
          </h3>
          {saveStatus === "saving" && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
              style={{
                backgroundColor: "var(--bg-secondary)",
                color: "var(--text-muted)",
              }}
            >
              <Loader2 className="h-3 w-3 animate-spin" />
              <span>{isVi ? "Đang lưu..." : "Saving..."}</span>
            </span>
          )}
          {saveStatus === "saved" && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
              style={{
                backgroundColor: "rgba(16,185,129,0.14)",
                color: "#10b981",
              }}
            >
              <CheckCircle2 className="h-3 w-3" />
              <span>{isVi ? "Đã lưu" : "Saved"}</span>
            </span>
          )}
        </div>
        <p className="mt-0.5 text-xs" style={{ color: "var(--text-muted)" }}>
          {isVi ? currentTabDef.descVi : currentTabDef.descEn}
        </p>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {currentTabDef.id !== "external" && (
          <Link
            href={externalHref}
            onClick={onClose}
            className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors hover:bg-[var(--bg-secondary)]"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={
              isVi
                ? "Mở mục này trong Cài đặt ngoài (/settings)"
                : "Open this section in External Settings"
            }
          >
            <span className="hidden sm:inline">
              {isVi ? "Setting ngoài" : "External Settings"}
            </span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        )}

        <button
          type="button"
          onClick={onClose}
          className="hidden md:inline-flex rounded-xl p-1.5 cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
          style={{ color: "var(--text-secondary)" }}
          title="Esc"
          aria-label={isVi ? "Đóng" : "Close"}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
