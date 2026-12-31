"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import type { ChatRuntimeOptions } from "@/features/chat";
import type { AppSettingsValues, ProviderRow, SaveIndicatorState } from "@/features/settings";
import type { ChatAssistantItem, ChatProjectItem } from "../../types";
import {
  SettingsModalBody,
  SettingsModalHeader,
  SettingsModalSidebar,
} from "./ChatSettingsModalParts";
import { type ChatSettingsTabId, TABS } from "./ChatSettingsTabs";
export {
  type ChatSettingsTabId,
  isValidChatSettingsTabId,
} from "./ChatSettingsTabs";

export interface ChatSettingsModalProps {
  open: boolean;
  suspendEscape?: boolean;
  initialTab?: ChatSettingsTabId;
  onTabChange?: (tab: ChatSettingsTabId) => void;
  locale: "vi" | "en";
  appSettings: AppSettingsValues;
  saveStatus: SaveIndicatorState;
  providers: ProviderRow[];
  assistants: ChatAssistantItem[];
  projects: ChatProjectItem[];
  activeSessionId?: string | null;
  activeSessionTitle?: string | null;
  activeProjectId?: string | null;
  activeAssistantId?: string;
  activeProvider?: ProviderRow | null;
  runtimeOptions?: ChatRuntimeOptions;
  customSystemPrompt?: string;
  onChangeRuntimeOptions?: (patch: Partial<ChatRuntimeOptions>) => void;
  onChangeCustomSystemPrompt?: (value: string) => void;
  onSaveControlsAsDefault?: () => void;
  onSelectAssistant?: (id: string) => void;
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
  return <SettingsDialog key={props.initialTab ?? "session"} {...props} />;
}

function SettingsDialog({
  suspendEscape = false,
  initialTab = "session",
  onTabChange,
  locale,
  appSettings,
  saveStatus,
  providers,
  assistants,
  projects,
  activeSessionId,
  activeSessionTitle,
  activeProjectId,
  activeAssistantId,
  activeProvider,
  runtimeOptions,
  customSystemPrompt,
  onChangeRuntimeOptions,
  onChangeCustomSystemPrompt,
  onSaveControlsAsDefault,
  onSelectAssistant,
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

  const handleSelectTab = (tabId: ChatSettingsTabId) => {
    onTabChange?.(tabId);
    startTransition(() => setSelectedTab(tabId));
  };

  const activeProject = useMemo(
    () => projects.find((p) => p.id === activeProjectId) ?? null,
    [projects, activeProjectId]
  );
  const activeAssistant = useMemo(
    () =>
      assistants.find((a) => a.id === activeAssistantId) ??
      assistants.find((a) => a.id === appSettings.chatDefaultAssistantId) ??
      assistants[0] ??
      null,
    [assistants, activeAssistantId, appSettings.chatDefaultAssistantId]
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? "Cài đặt Chat AI" : "AI Chat Settings"}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-2 sm:p-4"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="flex h-[90vh] max-h-[840px] w-[95vw] max-w-[1150px] flex-col md:flex-row overflow-hidden rounded-3xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <SettingsModalSidebar
          isVi={isVi}
          search={search}
          setSearch={setSearch}
          filteredTabs={filteredTabs}
          activeTab={activeTab}
          activeSessionId={activeSessionId}
          onSelectTab={handleSelectTab}
          onClose={onClose}
        />

        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <SettingsModalHeader
            isVi={isVi}
            currentTabDef={currentTabDef}
            activeSessionId={activeSessionId}
            saveStatus={saveStatus}
            onClose={onClose}
          />

          <SettingsModalBody
            activeTab={activeTab}
            pending={pending}
            locale={locale}
            appSettings={appSettings}
            providers={providers}
            assistants={assistants}
            projects={projects}
            activeSessionId={activeSessionId}
            activeSessionTitle={activeSessionTitle}
            activeProjectId={activeProjectId}
            activeProject={activeProject}
            activeAssistant={activeAssistant}
            activeAssistantId={activeAssistantId}
            activeProvider={activeProvider}
            runtimeOptions={runtimeOptions}
            customSystemPrompt={customSystemPrompt}
            onChangeRuntimeOptions={onChangeRuntimeOptions}
            onChangeCustomSystemPrompt={onChangeCustomSystemPrompt}
            onSaveControlsAsDefault={onSaveControlsAsDefault}
            onSelectAssistant={onSelectAssistant}
            onNavigateExternal={onClose}
            onUpdateSettings={onUpdateSettings}
            onAddProvider={onAddProvider}
            onEditProvider={onEditProvider}
            onCloneProvider={onCloneProvider}
            onDeleteProvider={onDeleteProvider}
            onSetDefaultProvider={onSetDefaultProvider}
            onCreateAssistant={onCreateAssistant}
            onEditAssistant={onEditAssistant}
            onDuplicateAssistant={onDuplicateAssistant}
            onDeleteAssistant={onDeleteAssistant}
            onCreateProject={onCreateProject}
            onEditProject={onEditProject}
            onDeleteProject={onDeleteProject}
            onExportAllChats={onExportAllChats}
            onBulkDeleteSessions={onBulkDeleteSessions}
            onSkillsChanged={onSkillsChanged}
          />
        </div>
      </div>
    </div>
  );
}
