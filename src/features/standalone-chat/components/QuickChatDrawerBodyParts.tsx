"use client";

import { chatSettingsActions } from "./chatSettingsActions";
import React from "react";
import Link from "next/link";
import {
  AlertCircle,
  Maximize2,
  MessageSquarePlus,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { ProviderDrawer } from "@/features/settings";
import type { useInlineProviderDrawer } from "../hooks/useInlineProviderDrawer";
import type { useStandaloneChat } from "../hooks/useStandaloneChat";
import type { ChatAssistantItem, ChatProjectItem } from "../types";
import { AssistantModal } from "./AssistantModal";
import { ProjectModal } from "./ProjectModal";
import { ChatSettingsModal } from "./settings/ChatSettingsModal";

type ChatInstance = ReturnType<typeof useStandaloneChat>;
type ProviderDrawerInstance = ReturnType<typeof useInlineProviderDrawer>;

interface QuickChatHeaderProps {
  locale: "vi" | "en";
  chat: ChatInstance;
  providerDrawer: ProviderDrawerInstance;
  fullStudioHref: string;
  onOpenSettings: () => void;
  onClose: () => void;
}

export function QuickChatHeader({
  locale,
  chat,
  providerDrawer,
  fullStudioHref,
  onOpenSettings,
  onClose,
}: QuickChatHeaderProps) {
  return (
    <div
      className="flex items-center justify-between gap-2 border-b px-3.5 py-2.5 shrink-0"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Sparkles
          className="h-4 w-4 shrink-0"
          style={{ color: "var(--accent)" }}
        />
        {chat.providers.length > 0 ? (
          <select
            value={chat.selectedProviderId}
            onChange={(e) => chat.handleSelectProvider(e.target.value)}
            className="max-w-[200px] rounded-lg border px-2 py-1 text-xs font-semibold outline-none"
            style={{
              backgroundColor: "var(--bg-primary)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {chat.providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.model}
              </option>
            ))}
          </select>
        ) : (
          <button
            type="button"
            onClick={providerDrawer.openCreate}
            className="rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: "var(--accent-soft)",
              borderColor: "var(--accent)",
              color: "var(--accent)",
            }}
          >
            {locale === "vi" ? "+ Thêm AI Provider" : "+ Add AI Provider"}
          </button>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => chat.startNewChat()}
          className="rounded-lg p-1.5 cursor-pointer hover:opacity-80"
          style={{ color: "var(--text-secondary)" }}
          title={locale === "vi" ? "Cuộc trò chuyện mới" : "New chat"}
        >
          <MessageSquarePlus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="rounded-lg p-1.5 cursor-pointer hover:opacity-80"
          style={{ color: "var(--text-secondary)" }}
          title={locale === "vi" ? "Tùy chỉnh Chat AI" : "AI Chat Preferences"}
          aria-label={
            locale === "vi" ? "Tùy chỉnh Chat AI" : "AI Chat Preferences"
          }
        >
          <SlidersHorizontal className="h-4 w-4" />
        </button>
        <Link
          href={fullStudioHref}
          onClick={onClose}
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium hover:opacity-80"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--accent)",
          }}
          title={
            locale === "vi"
              ? "Mở toàn màn hình (/chat)"
              : "Open full studio (/chat)"
          }
        >
          <Maximize2 className="h-3 w-3" />
          <span>Studio</span>
        </Link>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 cursor-pointer hover:opacity-80"
          style={{ color: "var(--text-secondary)" }}
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export function QuickChatEmptyState({ locale }: { locale: "vi" | "en" }) {
  return (
    <div className="flex h-full flex-col items-center justify-center p-6 text-center space-y-2">
      <Sparkles className="h-6 w-6" style={{ color: "var(--accent)" }} />
      <p className="text-sm font-semibold">
        {locale === "vi" ? "Hỏi nhanh AI bất kỳ lúc nào" : "Quick AI Chat"}
      </p>
      <p className="text-xs max-w-xs" style={{ color: "var(--text-muted)" }}>
        {locale === "vi"
          ? "Hội thoại được lưu tự động và có thể mở rộng sang trang /chat toàn màn hình bất cứ lúc nào."
          : "Conversations are saved automatically and can be expanded to the full /chat studio anytime."}
      </p>
    </div>
  );
}

interface QuickChatErrorBarProps {
  locale: "vi" | "en";
  errorMsg: string;
  retryFailedTurn?: (() => Promise<void>) | null;
  onDismiss: () => void;
}

export function QuickChatErrorBar({
  locale,
  errorMsg,
  retryFailedTurn,
  onDismiss,
}: QuickChatErrorBarProps) {
  return (
    <div
      className="flex items-center gap-2 border-t px-3.5 py-2 text-xs shrink-0"
      style={{
        backgroundColor: "var(--danger-soft)",
        color: "var(--danger)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
      <span className="min-w-0 flex-1 break-words">{errorMsg}</span>
      {retryFailedTurn && (
        <button
          type="button"
          onClick={() => void retryFailedTurn()}
          className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold cursor-pointer"
          style={{ borderColor: "var(--danger)" }}
        >
          {locale === "vi" ? "Thử lại" : "Retry"}
        </button>
      )}
      <button type="button" onClick={onDismiss} className="shrink-0 cursor-pointer">
        <X className="h-3 w-3" />
      </button>
    </div>
  );
}

interface QuickChatOverlaysProps {
  locale: "vi" | "en";
  chat: ChatInstance;
  providerDrawer: ProviderDrawerInstance;
  settingsOpen: boolean;
  setSettingsOpen: (open: boolean) => void;
  projectModalOpen: boolean;
  setProjectModalOpen: (open: boolean) => void;
  editingProject: ChatProjectItem | null;
  setEditingProject: (proj: ChatProjectItem | null) => void;
  assistantModalOpen: boolean;
  setAssistantModalOpen: (open: boolean) => void;
  editingAssistant: ChatAssistantItem | null;
  setEditingAssistant: (asst: ChatAssistantItem | null) => void;
}

export function QuickChatOverlays({
  locale,
  chat,
  providerDrawer,
  settingsOpen,
  setSettingsOpen,
  projectModalOpen,
  setProjectModalOpen,
  editingProject,
  setEditingProject,
  assistantModalOpen,
  setAssistantModalOpen,
  editingAssistant,
  setEditingAssistant,
}: QuickChatOverlaysProps) {
  return (
    <>
      <ChatSettingsModal
        open={settingsOpen}
        suspendEscape={
          providerDrawer.open || projectModalOpen || assistantModalOpen
        }
        locale={locale}
        appSettings={chat.appSettings}
        saveStatus={chat.settingsSaveStatus}
        providers={chat.providers}
        assistants={chat.assistants}
        projects={chat.projects}
        activeSessionId={chat.activeSessionId || null}
        activeSessionTitle={chat.activeSession?.title ?? null}
        activeProjectId={chat.activeSession?.projectId ?? null}
        activeAssistantId={chat.selectedAssistantId}
        activeProvider={chat.activeProvider}
        runtimeOptions={chat.runtimeOptions}
        customSystemPrompt={chat.customSystemPrompt}
        onChangeRuntimeOptions={chat.handleUpdateRuntimeOptions}
        onChangeCustomSystemPrompt={chat.handleUpdateCustomSystemPrompt}
        onSaveControlsAsDefault={chat.handleSaveControlsAsDefault}
        onSelectAssistant={chat.handleSelectAssistant}
        onClose={() => setSettingsOpen(false)}
        {...chatSettingsActions({
          chat, providerDrawer, locale, setEditingAssistant, setAssistantModalOpen,
          setEditingProject, setProjectModalOpen,
        })}
        onExportAllChats={chat.handleExportAllChats}
        onBulkDeleteSessions={chat.handleBulkDeleteSessions}
      />

      <ProviderDrawer
        open={providerDrawer.open}
        form={providerDrawer.form}
        saving={providerDrawer.saving}
        testingKey={providerDrawer.testingKey}
        testResult={providerDrawer.testResult}
        discoveringModels={providerDrawer.discoveringModels}
        discoveredModels={providerDrawer.discoveredModels}
        discoverError={providerDrawer.discoverError}
        onChange={providerDrawer.setForm}
        onApplyPreset={providerDrawer.applyPreset}
        onDiscoverModels={() => void providerDrawer.handleDiscover()}
        onTestChat={() => void providerDrawer.handleTest(false)}
        onTestEmbedding={() => void providerDrawer.handleTest(true)}
        onClose={providerDrawer.close}
        onSubmit={providerDrawer.handleSubmit}
      />

      <ProjectModal
        open={projectModalOpen}
        editing={editingProject}
        providers={chat.providers}
        locale={locale}
        onClose={() => setProjectModalOpen(false)}
        onSave={chat.handleSaveProject}
        onDelete={chat.handleDeleteProject}
      />

      <AssistantModal
        open={assistantModalOpen}
        editing={editingAssistant}
        providers={chat.providers}
        locale={locale}
        onClose={() => setAssistantModalOpen(false)}
        onSave={chat.handleSaveAssistant}
        onDelete={chat.handleDeleteAssistant}
      />
    </>
  );
}
