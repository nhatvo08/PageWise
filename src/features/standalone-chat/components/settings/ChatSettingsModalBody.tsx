"use client";

import React from "react";
import type { AppSettingsValues, ProviderRow } from "@/features/settings";
import { ChatPluginsPanel, type ChatRuntimeOptions } from "@/features/chat";
import { ExtensionStudio } from "@/features/chat-extensions";
import type { ChatAssistantItem, ChatProjectItem } from "../../types";
import { ChatSettingsAppearanceTab } from "./ChatSettingsAppearanceTab";
import { ChatSettingsAssistantsTab } from "./ChatSettingsAssistantsTab";
import { ChatSettingsDataTab } from "./ChatSettingsDataTab";
import { ChatSettingsEngineTab } from "./ChatSettingsEngineTab";
import { ChatSettingsExternalTab } from "./ChatSettingsExternalTab";
import { ChatSettingsGeneralTab } from "./ChatSettingsGeneralTab";
import { ChatSettingsHarnessTab } from "./ChatSettingsHarnessTab";
import { ChatSettingsModelsTab } from "./ChatSettingsModelsTab";
import { ChatSettingsRulesTab } from "./ChatSettingsRulesTab";
import { ChatSettingsSchedulesTab } from "./ChatSettingsSchedulesTab";
import { ChatSettingsSessionTab } from "./ChatSettingsSessionTab";
import { ChatSettingsSkillsTab } from "./ChatSettingsSkillsTab";
import { ChatSettingsToolsTab } from "./ChatSettingsToolsTab";
import { ChatSettingsTracesTab } from "./ChatSettingsTracesTab";
import { ChatSettingsUsageTab } from "./ChatSettingsUsageTab";
import { ChatSettingsWorkflowsTab } from "./ChatSettingsWorkflowsTab";
import type { ChatSettingsTabId } from "./ChatSettingsTabs";
import { ExternalSettingsLinkBar } from "./ExternalSettingsLinkBar";

export interface SettingsModalBodyProps {
  activeTab: ChatSettingsTabId;
  pending: boolean;
  locale: "vi" | "en";
  appSettings: AppSettingsValues;
  providers: ProviderRow[];
  assistants: ChatAssistantItem[];
  projects: ChatProjectItem[];
  activeSessionId?: string | null;
  activeSessionTitle?: string | null;
  activeProjectId?: string | null;
  activeProject?: ChatProjectItem | null;
  activeAssistant?: ChatAssistantItem | null;
  activeAssistantId?: string;
  activeProvider?: ProviderRow | null;
  runtimeOptions?: ChatRuntimeOptions;
  customSystemPrompt?: string;
  onChangeRuntimeOptions?: (patch: Partial<ChatRuntimeOptions>) => void;
  onChangeCustomSystemPrompt?: (value: string) => void;
  onSaveControlsAsDefault?: () => void;
  onSelectAssistant?: (id: string) => void;
  onNavigateExternal?: () => void;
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

function renderSecondarySettingsTab(props: SettingsModalBodyProps) {
  const {
    activeTab,
    locale,
    appSettings,
    activeSessionId,
    onNavigateExternal,
    onUpdateSettings,
    onExportAllChats,
    onBulkDeleteSessions,
  } = props;

  if (activeTab === "general") {
    return (
      <div className="space-y-5">
        <ChatSettingsGeneralTab
          appSettings={appSettings}
          locale={locale}
          onUpdate={onUpdateSettings}
        />
        <ExternalSettingsLinkBar
          locale={locale}
          activeSessionId={activeSessionId}
          currentChatTab="general"
          onNavigate={onNavigateExternal}
          links={[
            { tab: "profile", labelVi: "Hồ sơ người học", labelEn: "Learner Profile" },
            { tab: "keybindings", labelVi: "Phím tắt toàn cục", labelEn: "Global Keybindings" },
          ]}
        />
      </div>
    );
  }
  if (activeTab === "appearance") {
    return (
      <div className="space-y-5">
        <ChatSettingsAppearanceTab
          appSettings={appSettings}
          locale={locale}
          onUpdate={onUpdateSettings}
        />
        <ExternalSettingsLinkBar
          locale={locale}
          activeSessionId={activeSessionId}
          currentChatTab="appearance"
          onNavigate={onNavigateExternal}
          links={[
            {
              tab: "appearance",
              labelVi: "Chủ đề & Ngôn ngữ toàn app",
              labelEn: "Global Theme & Language",
            },
          ]}
        />
      </div>
    );
  }
  if (activeTab === "usage") {
    return (
      <div className="space-y-5">
        <ChatSettingsUsageTab
          appSettings={appSettings}
          locale={locale}
          onUpdateSettings={onUpdateSettings}
        />
        <ExternalSettingsLinkBar
          locale={locale}
          activeSessionId={activeSessionId}
          currentChatTab="usage"
          onNavigate={onNavigateExternal}
          links={[
            {
              tab: "diagnostics",
              labelVi: "Chẩn đoán & Nhật ký AI",
              labelEn: "AI Diagnostics & Logs",
            },
          ]}
        />
      </div>
    );
  }
  if (activeTab === "data") {
    return (
      <div className="space-y-5">
        <ChatSettingsDataTab
          locale={locale}
          onExportAll={onExportAllChats}
          onBulkDelete={onBulkDeleteSessions}
        />
        <ExternalSettingsLinkBar
          locale={locale}
          activeSessionId={activeSessionId}
          currentChatTab="data"
          onNavigate={onNavigateExternal}
          links={[
            {
              tab: "json-editor",
              labelVi: "JSON Editor & Profiles",
              labelEn: "JSON Editor & Profiles",
            },
            {
              tab: "diagnostics",
              labelVi: "Sao lưu toàn bộ (.zip)",
              labelEn: "Full Backup (.zip)",
            },
          ]}
        />
      </div>
    );
  }
  if (activeTab === "external") {
    return (
      <ChatSettingsExternalTab
        locale={locale}
        activeSessionId={activeSessionId}
        onNavigateExternal={onNavigateExternal}
      />
    );
  }
  return null;
}

export function SettingsModalBody(props: SettingsModalBodyProps) {
  const {
    activeTab,
    pending,
    locale,
    appSettings,
    providers,
    assistants,
    projects,
    activeSessionId,
    activeSessionTitle,
    activeProjectId,
    activeProject,
    activeAssistant,
    activeAssistantId,
    activeProvider,
    runtimeOptions,
    customSystemPrompt,
    onChangeRuntimeOptions,
    onChangeCustomSystemPrompt,
    onSaveControlsAsDefault,
    onSelectAssistant,
    onNavigateExternal,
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
    onSkillsChanged,
  } = props;

  return (
    <div
      key={activeTab}
      aria-busy={pending}
      className="flex-1 overflow-y-auto pw-chat-scroll-subtle px-5 py-4 min-h-0"
    >
      {activeTab === "session" && (
        <ChatSettingsSessionTab
          locale={locale}
          activeSessionId={activeSessionId}
          activeSessionTitle={activeSessionTitle}
          activeProject={activeProject}
          activeAssistant={activeAssistant}
          activeProvider={activeProvider}
          appSettings={appSettings}
          runtimeOptions={runtimeOptions}
          customSystemPrompt={customSystemPrompt}
          onChangeRuntimeOptions={onChangeRuntimeOptions}
          onChangeCustomSystemPrompt={onChangeCustomSystemPrompt}
          onSaveControlsAsDefault={onSaveControlsAsDefault}
          onNavigateExternal={onNavigateExternal}
        />
      )}
      {activeTab === "models" && (
        <div className="space-y-5">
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
          <ExternalSettingsLinkBar
            locale={locale}
            activeSessionId={activeSessionId}
            currentChatTab="models"
            onNavigate={onNavigateExternal}
            links={[
              { tab: "ai", labelVi: "Nhà cung cấp & Vai trò", labelEn: "Providers & Roles" },
              { tab: "ai-routing", labelVi: "AI Task Studio", labelEn: "AI Task Studio" },
            ]}
          />
        </div>
      )}
      {activeTab === "engine" && (
        <ChatSettingsEngineTab
          locale={locale}
          providers={providers}
          appSettings={appSettings}
          activeSessionId={activeSessionId}
          onUpdateSettings={onUpdateSettings}
          onNavigateExternal={onNavigateExternal}
        />
      )}
      {activeTab === "tools" && (
        <div className="space-y-5">
          <ChatSettingsToolsTab
            appSettings={appSettings}
            locale={locale}
            onUpdate={onUpdateSettings}
          />
          <ExternalSettingsLinkBar
            locale={locale}
            activeSessionId={activeSessionId}
            currentChatTab="tools"
            onNavigate={onNavigateExternal}
            links={[
              { tab: "chat-tools", labelVi: "Công cụ trong Settings Hub", labelEn: "Tools in Settings Hub" },
              { tab: "rag", labelVi: "RAG & Nạp tài liệu", labelEn: "RAG & Ingestion" },
            ]}
          />
        </div>
      )}
      {activeTab === "harness" && (
        <ChatSettingsHarnessTab
          locale={locale}
          activeSessionId={activeSessionId}
          activeProjectId={activeProjectId}
          onNavigateExternal={onNavigateExternal}
        />
      )}
      {activeTab === "traces" && (
        <ChatSettingsTracesTab
          locale={locale}
          activeSessionId={activeSessionId}
          activeProvider={activeProvider}
          appSettings={appSettings}
          onUpdateSettings={onUpdateSettings}
          onNavigateExternal={onNavigateExternal}
        />
      )}
      {activeTab === "assistants" && (
        <ChatSettingsAssistantsTab
          appSettings={appSettings}
          assistants={assistants}
          projects={projects}
          activeAssistantId={activeAssistantId}
          locale={locale}
          onUpdateSettings={onUpdateSettings}
          onSelectAssistant={onSelectAssistant}
          onCreateAssistant={onCreateAssistant}
          onEditAssistant={onEditAssistant}
          onDuplicateAssistant={onDuplicateAssistant}
          onDeleteAssistant={onDeleteAssistant}
          onCreateProject={onCreateProject}
          onEditProject={onEditProject}
          onDeleteProject={onDeleteProject}
        />
      )}
      {activeTab === "rules" && (
        <ChatSettingsRulesTab
          appSettings={appSettings}
          activeSessionId={activeSessionId}
          locale={locale}
          onUpdateSettings={onUpdateSettings}
          onNavigateExternal={onNavigateExternal}
        />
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
      {activeTab === "plugins" && (
        <ExtensionStudio locale={locale}>
          <ChatPluginsPanel locale={locale} />
        </ExtensionStudio>
      )}
      {activeTab === "schedules" && (
        <ChatSettingsSchedulesTab locale={locale} />
      )}
      {renderSecondarySettingsTab(props)}
    </div>
  );
}
