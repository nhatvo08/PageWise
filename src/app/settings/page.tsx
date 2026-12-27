"use client";

import { Suspense, useMemo } from "react";
import { ChatPluginsPanel } from "@/features/chat";
import { ExtensionStudio } from "@/features/chat-extensions";
import { CanvasPreferencesPanel } from "@/features/notes";
import { SettingsWorkspace } from "@/features/settings";
import {
  ChatSettingsDataTab,
  ChatSettingsSkillsTab,
  McpServersSection,
  bulkDeleteStandaloneSessionsApi,
  exportAllChats,
} from "@/features/standalone-chat";

export default function SettingsPage() {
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
    }),
    []
  );

  return (
    <Suspense fallback={null}>
      <SettingsWorkspace slots={slots} />
    </Suspense>
  );
}
