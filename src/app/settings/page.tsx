"use client";

import { Suspense, useMemo } from "react";
import { useRouter } from "next/navigation";
import { ChatPluginsPanel } from "@/features/chat";
import { ExtensionStudio } from "@/features/chat-extensions";
import { CanvasPreferencesPanel } from "@/features/notes";
import { SettingsWorkspace, type AppSettingsValues } from "@/features/settings";
import {
  ChatSettingsDataTab,
  ChatSettingsHarnessTab,
  ChatSettingsSchedulesTab,
  ChatSettingsSkillsTab,
  ChatSettingsUsageTab,
  McpServersSection,
  bulkDeleteStandaloneSessionsApi,
  exportAllChats,
} from "@/features/standalone-chat";

export default function SettingsPage() {
  const router = useRouter();
  const slots = useMemo(
    () => ({
      renderCanvasPanel: () => <CanvasPreferencesPanel />,
      renderChatSkillsTab: (locale: "vi" | "en") => <ChatSettingsSkillsTab locale={locale} />,
      renderChatDataTab: (locale: "vi" | "en") => (
        <ChatSettingsDataTab
          locale={locale}
          onBulkDelete={bulkDeleteStandaloneSessionsApi}
          onExportAll={async (format) => {
            await exportAllChats(format);
          }}
        />
      ),
      renderChatToolsExtras: (locale: "vi" | "en") => (
        <>
          <McpServersSection locale={locale} />
          <ExtensionStudio locale={locale}>
            <ChatPluginsPanel locale={locale} />
          </ExtensionStudio>
        </>
      ),
      renderHarnessTab: (locale: "vi" | "en") => <ChatSettingsHarnessTab locale={locale} />,
      renderSchedulesTab: (locale: "vi" | "en") => (
        <ChatSettingsSchedulesTab
          locale={locale}
          onOpenSession={(sessionId) => router.push(`/chat?session=${encodeURIComponent(sessionId)}`)}
        />
      ),
      renderUsageTab: (
        locale: "vi" | "en",
        appSettings: AppSettingsValues,
        onUpdate: (
          patch: Partial<AppSettingsValues>,
          options?: { immediate?: boolean }
        ) => void
      ) => (
        <ChatSettingsUsageTab
          locale={locale}
          appSettings={appSettings}
          onUpdateSettings={onUpdate}
        />
      ),
    }),
    [router]
  );

  return (
    <Suspense fallback={null}>
      <SettingsWorkspace slots={slots} />
    </Suspense>
  );
}
