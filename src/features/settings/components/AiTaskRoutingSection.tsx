"use client";
import type { AppSettingsValues, ProviderRow, SaveIndicatorState } from "../types";
import { AiTaskStudioSection } from "./ai-tasks/AiTaskStudioSection";

export interface AiTaskRoutingSectionProps {
  locale: "vi" | "en";
  providers: ProviderRow[];
  onAddProvider: () => void;
  appSettings: AppSettingsValues;
  saveStatus: SaveIndicatorState;
  onUpdate: (patch: Partial<AppSettingsValues>, options?: { immediate?: boolean }) => void;
}

export function AiTaskRoutingSection(props: AiTaskRoutingSectionProps & { focusPrompt?: boolean }) {
  return <AiTaskStudioSection {...props} />;
}
