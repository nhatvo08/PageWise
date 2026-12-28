"use client";

import React from "react";
import Link from "next/link";
import { ArrowUpRight, CheckCircle2, Loader2, Search, Settings2, X } from "lucide-react";
import type { AppSettingsValues, ProviderRow, SaveIndicatorState } from "@/features/settings";
import { ChatPluginsPanel } from "@/features/chat";
import { ExtensionStudio } from "@/features/chat-extensions";
import type { ChatAssistantItem, ChatProjectItem } from "../../types";
import { ChatSettingsAppearanceTab } from "./ChatSettingsAppearanceTab";
import { ChatSettingsDataTab } from "./ChatSettingsDataTab";
import { ChatSettingsGeneralTab } from "./ChatSettingsGeneralTab";
import { ChatSettingsModelsTab } from "./ChatSettingsModelsTab";
import { ChatSettingsRulesTab } from "./ChatSettingsRulesTab";
import { ChatSettingsSchedulesTab } from "./ChatSettingsSchedulesTab";
import { ChatSettingsSkillsTab } from "./ChatSettingsSkillsTab";
import { ChatSettingsToolsTab } from "./ChatSettingsToolsTab";
import { ChatSettingsUsageTab } from "./ChatSettingsUsageTab";
import { ChatSettingsWorkflowsTab } from "./ChatSettingsWorkflowsTab";
import { type ChatSettingsTabId, TABS } from "./ChatSettingsTabs";

const SETTINGS_HUB_TAB_MAP: Record<ChatSettingsTabId, string> = {
  skills: "/settings?tab=chat-skills",
  data: "/settings?tab=chat-data",
  appearance: "/settings?tab=chat-appearance",
  tools: "/settings?tab=chat-tools",
  plugins: "/settings?tab=chat-tools",
  rules: "/settings?tab=chat-rules",
  workflows: "/settings?tab=chat-workflows",
  models: "/settings?tab=ai",
  usage: "/settings?tab=diagnostics",
  schedules: "/settings?tab=chat-workflows",
  general: "/settings?tab=chat-general",
};

export function SettingsModalSidebar({
  isVi,
  search,
  setSearch,
  filteredTabs,
  activeTab,
  onSelectTab,
  onClose,
}: {
  isVi: boolean;
  search: string;
  setSearch: (q: string) => void;
  filteredTabs: typeof TABS;
  activeTab: ChatSettingsTabId;
  onSelectTab: (tab: ChatSettingsTabId) => void;
  onClose: () => void;
}) {
  return (
    <aside
      className="flex flex-col border-b md:border-b-0 md:border-r md:w-60 shrink-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="px-4 pt-4 pb-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings2 className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <h2 className="text-sm font-bold tracking-tight">
              {isVi ? "Cài đặt Chat AI" : "AI Chat Settings"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="md:hidden rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-elevated)]"
            style={{ color: "var(--text-secondary)" }}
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
        {filteredTabs.map((tab, idx) => {
          const active = tab.id === activeTab;
          const prev = idx > 0 ? filteredTabs[idx - 1] : null;
          const showAdvancedHeader =
            tab.tier === "advanced" && (!prev || prev.tier !== "advanced");
          return (
            <React.Fragment key={tab.id}>
              {showAdvancedHeader && (
                <div
                  className="hidden md:block px-3 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--text-muted)" }}
                >
                  {isVi ? "Nâng cao · Developer Studio" : "Advanced · Developer Studio"}
                </div>
              )}
              <button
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
            </React.Fragment>
          );
        })}
      </nav>

      <div
        className="hidden md:block border-t p-2.5"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <Link
          href={SETTINGS_HUB_TAB_MAP[activeTab] ?? "/settings?tab=chat-general"}
          onClick={onClose}
          className="flex items-center justify-between rounded-xl px-3 py-2 text-[11.5px] font-medium transition-colors hover:bg-[var(--bg-elevated)]"
          style={{ color: "var(--text-muted)" }}
        >
          <span>{isVi ? "Mở trong Settings Hub" : "Open in Settings Hub"}</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </aside>
  );
}

export function SettingsModalHeader({
  isVi,
  currentTabDef,
  saveStatus,
  onClose,
}: {
  isVi: boolean;
  currentTabDef: (typeof TABS)[number];
  saveStatus: SaveIndicatorState;
  onClose: () => void;
}) {
  return (
    <div
      className="flex items-start justify-between gap-3 border-b px-5 py-4 shrink-0"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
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

      <button
        type="button"
        onClick={onClose}
        className="hidden md:inline-flex rounded-xl p-1.5 cursor-pointer transition-colors hover:bg-[var(--bg-secondary)]"
        style={{ color: "var(--text-secondary)" }}
        title="Esc"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function SettingsModalBody({
  activeTab,
  pending,
  locale,
  appSettings,
  providers,
  assistants,
  projects,
  onUpdateSettings,
  onAddProvider,
  onEditProvider,
  onCloneProvider,
  onDeleteProvider,
  onSetDefaultProvider,
  onCreateAssistant,
  onEditAssistant,
  onDuplicateAssistant,
  onDeleteAssistant,
  onCreateProject,
  onEditProject,
  onDeleteProject,
  onExportAllChats,
  onBulkDeleteSessions,
  onSkillsChanged,
}: {
  activeTab: ChatSettingsTabId;
  pending: boolean;
  locale: "vi" | "en";
  appSettings: AppSettingsValues;
  providers: ProviderRow[];
  assistants: ChatAssistantItem[];
  projects: ChatProjectItem[];
  onUpdateSettings: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
  onAddProvider: () => void;
  onEditProvider: (provider: ProviderRow) => void;
  onCloneProvider: (id: string) => Promise<void>;
  onDeleteProvider: (id: string) => Promise<void>;
  onSetDefaultProvider: (id: string) => Promise<void>;
  onCreateAssistant: () => void;
  onEditAssistant: (assistant: ChatAssistantItem) => void;
  onDuplicateAssistant: (assistant: ChatAssistantItem) => Promise<void>;
  onDeleteAssistant: (id: string) => Promise<void>;
  onCreateProject: () => void;
  onEditProject: (project: ChatProjectItem) => void;
  onDeleteProject: (id: string) => Promise<void>;
  onExportAllChats: (format: "json" | "md") => Promise<void>;
  onBulkDeleteSessions: (
    scope: "unpinned" | "all"
  ) => Promise<{ deletedCount: number }>;
  onSkillsChanged?: () => void;
}) {
  return (
    <div
      key={activeTab}
      aria-busy={pending}
      className="flex-1 overflow-y-auto pw-chat-scroll-subtle px-5 py-4 min-h-0"
    >
      {activeTab === "general" && (
        <ChatSettingsGeneralTab
          appSettings={appSettings}
          locale={locale}
          onUpdate={onUpdateSettings}
        />
      )}
      {activeTab === "appearance" && (
        <ChatSettingsAppearanceTab
          appSettings={appSettings}
          locale={locale}
          onUpdate={onUpdateSettings}
        />
      )}
      {activeTab === "models" && (
        <ChatSettingsModelsTab
          providers={providers}
          appSettings={appSettings}
          locale={locale}
          onUpdateSettings={onUpdateSettings}
          onAddProvider={onAddProvider}
          onEditProvider={onEditProvider}
          onCloneProvider={onCloneProvider}
          onDeleteProvider={onDeleteProvider}
          onSetDefaultProvider={onSetDefaultProvider}
        />
      )}
      {activeTab === "usage" && (
        <ChatSettingsUsageTab
          appSettings={appSettings}
          locale={locale}
          onUpdateSettings={onUpdateSettings}
        />
      )}
      {activeTab === "tools" && (
        <ChatSettingsToolsTab
          appSettings={appSettings}
          locale={locale}
          onUpdate={onUpdateSettings}
        />
      )}
      {activeTab === "schedules" && (
        <ChatSettingsSchedulesTab locale={locale} />
      )}
      {activeTab === "rules" && (
        <ChatSettingsRulesTab
          appSettings={appSettings}
          assistants={assistants}
          projects={projects}
          locale={locale}
          onUpdateSettings={onUpdateSettings}
          onCreateAssistant={onCreateAssistant}
          onEditAssistant={onEditAssistant}
          onDuplicateAssistant={onDuplicateAssistant}
          onDeleteAssistant={onDeleteAssistant}
          onCreateProject={onCreateProject}
          onEditProject={onEditProject}
          onDeleteProject={onDeleteProject}
        />
      )}
      {activeTab === "plugins" && (
        <ExtensionStudio locale={locale}>
          <ChatPluginsPanel locale={locale} />
        </ExtensionStudio>
      )}
      {activeTab === "skills" && (
        <ChatSettingsSkillsTab locale={locale} onSkillsChanged={onSkillsChanged} />
      )}
      {activeTab === "workflows" && (
        <ChatSettingsWorkflowsTab
          appSettings={appSettings}
          locale={locale}
          onUpdate={onUpdateSettings}
        />
      )}
      {activeTab === "data" && (
        <ChatSettingsDataTab
          locale={locale}
          onExportAll={onExportAllChats}
          onBulkDelete={onBulkDeleteSessions}
        />
      )}
    </div>
  );
}
