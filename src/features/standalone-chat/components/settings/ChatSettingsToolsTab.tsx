"use client";

import React from "react";
import {
  ChatToolsSettingsSection,
  type AppSettingsValues,
} from "@/features/settings";
import { McpServersSection } from "./McpServersSection";

interface ChatSettingsToolsTabProps {
  appSettings: AppSettingsValues;
  locale: "vi" | "en";
  onUpdate: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}

export function ChatSettingsToolsTab(props: ChatSettingsToolsTabProps) {
  return (
    <div>
      <ChatToolsSettingsSection {...props} />
      <McpServersSection locale={props.locale} />
    </div>
  );
}
