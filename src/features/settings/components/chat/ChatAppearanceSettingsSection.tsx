"use client";

import { useApp } from "@/components/providers/AppProvider";
import {
  DEFAULT_CHAT_APPEARANCE,
  type ChatAppearanceSettings,
} from "../../chat-settings-types";
import type { AppSettingsValues } from "../../types";
import { ChatAppearancePreviewCard } from "./ChatAppearancePreviewCard";
import {
  DisplayDetailsSection,
  MessageStyleSection,
  ThemeAccentSection,
  TypographyLayoutSection,
} from "./ChatAppearanceSettingsSectionParts";

export interface ChatAppearanceSettingsSectionProps {
  appSettings: AppSettingsValues;
  locale: "vi" | "en";
  onUpdate: (
    patch: Partial<AppSettingsValues>,
    options?: { immediate?: boolean }
  ) => void;
}

export function ChatAppearanceSettingsSection({
  appSettings,
  locale,
  onUpdate,
}: ChatAppearanceSettingsSectionProps) {
  const { theme, setTheme } = useApp();
  const isVi = locale === "vi";
  const ap = appSettings.chatAppearance;
  const density = appSettings.chatMessageDensity;

  const patchAppearance = (
    patch: Partial<ChatAppearanceSettings>,
    immediate = true
  ) => {
    onUpdate({ chatAppearance: { ...ap, ...patch } }, { immediate });
  };

  const resetAppearance = () => {
    onUpdate(
      {
        chatAppearance: { ...DEFAULT_CHAT_APPEARANCE },
        chatMessageDensity: "comfortable",
      },
      { immediate: true }
    );
  };

  return (
    <div className="space-y-5">
      <ChatAppearancePreviewCard
        appearance={ap}
        density={density}
        theme={theme}
        locale={locale}
        onReset={resetAppearance}
      />

      <ThemeAccentSection
        isVi={isVi}
        theme={theme}
        ap={ap}
        onThemeChange={setTheme}
        onPatch={patchAppearance}
      />

      <MessageStyleSection
        isVi={isVi}
        messageStyle={ap.messageStyle}
        onPatch={patchAppearance}
      />

      <TypographyLayoutSection
        isVi={isVi}
        ap={ap}
        density={density}
        onPatch={patchAppearance}
        onDensityChange={(next) => onUpdate({ chatMessageDensity: next }, { immediate: true })}
      />

      <DisplayDetailsSection
        isVi={isVi}
        ap={ap}
        onPatch={patchAppearance}
      />
    </div>
  );
}
