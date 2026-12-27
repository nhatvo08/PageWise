"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import type { AppSettingsValues, ProviderRow, SaveIndicatorState } from "@/features/settings";
import type { ChatAssistantItem, ChatProjectItem } from "../../types";
import {
  SettingsModalBody,
  SettingsModalHeader,
  SettingsModalSidebar,
} from "./ChatSettingsModalParts";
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
        <SettingsModalSidebar
          isVi={isVi}
          search={search}
          setSearch={setSearch}
          filteredTabs={filteredTabs}
          activeTab={activeTab}
          onSelectTab={(tabId) => startTransition(() => setSelectedTab(tabId))}
          onClose={onClose}
        />

        <div className="flex-1 flex flex-col min-w-0 min-h-0">
          <SettingsModalHeader
            isVi={isVi}
            currentTabDef={currentTabDef}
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
