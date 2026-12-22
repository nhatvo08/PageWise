"use client";

import React from "react";
import {
  ChatWorkflowsSettingsSection,
  type AppSettingsValues,
} from "@/features/settings";
import { STANDALONE_SLASH_COMMANDS } from "../../presets";

interface ChatSettingsWorkflowsTabProps {
  appSettings: AppSettingsValues;
  locale: "vi" | "en";
  onUpdate: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}

export function ChatSettingsWorkflowsTab(props: ChatSettingsWorkflowsTabProps) {
  return (
    <ChatWorkflowsSettingsSection
      {...props}
      builtinCommands={STANDALONE_SLASH_COMMANDS}
    />
  );
}
