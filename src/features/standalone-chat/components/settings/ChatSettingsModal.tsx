"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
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
import { ChatSettingsSkillsTab } from "./ChatSettingsSkillsTab";
import { ChatSettingsToolsTab } from "./ChatSettingsToolsTab";
import { ChatSettingsWorkflowsTab } from "./ChatSettingsWorkflowsTab";
import { type ChatSettingsTabId, TABS } from "./ChatSettingsTabs";
export { type ChatSettingsTabId } from "./ChatSettingsTabs";

interface ChatSettingsModalProps {
  open: boolean;
  suspendEscape?: boolean;
  initialTab?: ChatSettingsTabId;
  locale: "vi" | "en";
  appSettings: AppSettingsValues;
  saveStatus: SaveIndicatorState;
  providers: ProviderRow[];
  assistants: ChatAssistantItem[];
  projects: ChatProjectItem[];
  onClose: () => void;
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
}

export function ChatSettingsModal(props: ChatSettingsModalProps) {
  if (!props.open) return null;
  return <SettingsDialog key={props.initialTab ?? "general"} {...props} />;
}

function SettingsDialog({
  suspendEscape = false,
  initialTab = "general",
  locale,
  appSettings,
  saveStatus,
  providers,
  assistants,
  projects,
  onClose,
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
}: ChatSettingsModalProps) {
  const isVi = locale === "vi";
  const [pending, startTransition] = useTransition();
  const [selectedTab, setSelectedTab] = useState<ChatSettingsTabId>(initialTab);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (suspendEscape) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [suspendEscape, onClose]);

  const filteredTabs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return TABS;
    return TABS.filter(
      (t) =>
        t.labelVi.toLowerCase().includes(q) ||
        t.labelEn.toLowerCase().includes(q) ||
        t.keywords.includes(q)
    );
  }, [search]);

  const activeTab = filteredTabs.some((tab) => tab.id === selectedTab)
    ? selectedTab
    : filteredTabs[0]?.id ?? selectedTab;
  const currentTabDef = TABS.find((t) => t.id === activeTab) ?? TABS[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? "Cài đặt Chat AI" : "AI Chat Settings"}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-2 sm:p-4"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="flex h-[88vh] max-h-[760px] w-full max-w-4xl flex-col md:flex-row overflow-hidden rounded-3xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left Navigation Rail */}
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
                <Settings2
                  className="h-4 w-4"
                  style={{ color: "var(--accent)" }}
                />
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
            {filteredTabs.map((tab) => {
              const active = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => startTransition(() => setSelectedTab(tab.id))}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium whitespace-nowrap md:whitespace-normal text-left cursor-pointer transition-colors shrink-0"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <span className="shrink-0">{tab.icon}</span>
                  <span className="truncate">
                    {isVi ? tab.labelVi : tab.labelEn}
                  </span>
                </button>
              );
            })}
          </nav>

          {/* Subtle link to Global System Settings */}
          <div
            className="hidden md:block border-t p-2.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <Link
              href={
                activeTab === "skills" || activeTab === "data"
                  ? `/settings?tab=chat-${activeTab}`
                  : activeTab === "appearance"
                  ? "/settings?tab=chat-appearance"
                  : activeTab === "tools" || activeTab === "plugins"
                    ? "/settings?tab=chat-tools"
                    : activeTab === "rules"
                      ? "/settings?tab=chat-rules"
                      : activeTab === "workflows"
                        ? "/settings?tab=chat-workflows"
                        : activeTab === "models"
                          ? "/settings?tab=ai"
                          : "/settings?tab=chat-general"
              }
              onClick={onClose}
              className="flex items-center justify-between rounded-xl px-3 py-2 text-[11.5px] font-medium transition-colors hover:bg-[var(--bg-elevated)]"
              style={{ color: "var(--text-muted)" }}
            >
              <span>{isVi ? "Mở trong Settings Hub" : "Open in Settings Hub"}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </aside>

        {/* Right Detail Content */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          {/* Sticky Header */}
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
              <p
                className="mt-0.5 text-xs"
                style={{ color: "var(--text-muted)" }}
              >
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

          {/* Scrollable Body */}
          <div key={activeTab} aria-busy={pending} className="flex-1 overflow-y-auto pw-chat-scroll-subtle px-5 py-4 min-h-0">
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

            {activeTab === "tools" && (
              <ChatSettingsToolsTab
                appSettings={appSettings}
                locale={locale}
                onUpdate={onUpdateSettings}
              />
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

            {activeTab === "plugins" && <ExtensionStudio locale={locale}><ChatPluginsPanel locale={locale} /></ExtensionStudio>}

            {activeTab === "skills" && (
              <ChatSettingsSkillsTab
                locale={locale}
                onSkillsChanged={onSkillsChanged}
              />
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
        </div>
      </div>
    </div>
  );
}
