"use client";

import React from "react";
import {
  ChatRulesSettingsSection,
  type AppSettingsValues,
} from "@/features/settings";
import { HierarchicalRulesMemoryPanel } from "./HierarchicalRulesMemoryPanel";
import { ExternalSettingsLinkBar } from "./ExternalSettingsLinkBar";

interface ChatSettingsRulesTabProps {
  appSettings: AppSettingsValues;
  activeSessionId?: string | null;
  locale: "vi" | "en";
  onUpdateSettings: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
  onNavigateExternal?: () => void;
}

export function ChatSettingsRulesTab({
  appSettings,
  activeSessionId,
  locale,
  onUpdateSettings,
  onNavigateExternal,
}: ChatSettingsRulesTabProps) {
  return (
    <div className="space-y-6">
      <ChatRulesSettingsSection
        appSettings={appSettings}
        locale={locale}
        onUpdateSettings={onUpdateSettings}
      />

      <HierarchicalRulesMemoryPanel locale={locale} />

      <ExternalSettingsLinkBar
        locale={locale}
        activeSessionId={activeSessionId}
        currentChatTab="rules"
        onNavigate={onNavigateExternal}
        links={[
          { tab: "profile", labelVi: "Hồ sơ người học AI", labelEn: "AI Learner Profile" },
          { tab: "chat-rules", labelVi: "Quy tắc trong Settings Hub", labelEn: "Rules in Settings Hub" },
        ]}
      />
    </div>
  );
}
