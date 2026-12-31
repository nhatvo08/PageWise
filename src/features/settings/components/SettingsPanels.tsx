"use client";

import { useApp } from "@/components/providers/AppProvider";
import type { useSettingsWorkspace } from "../hooks/useSettingsWorkspace";
import { AiChatDefaultsSection } from "./AiChatDefaultsSection";
import { AiGovernanceSection } from "./AiGovernanceSection";
import { AiRoleRoutingBoard } from "./AiRoleRoutingBoard";
import { AiStatusOverviewBar } from "./AiStatusOverviewBar";
import { AiTaskRoutingSection } from "./AiTaskRoutingSection";
import { AgentGovernanceSection } from "./AgentGovernanceSection";
import { AppearanceSection } from "./AppearanceSection";
import { AuditHealthSection } from "./AuditHealthSection";
import { DiagnosticsSection } from "./DiagnosticsSection";
import { GlobalAppearanceControls } from "./GlobalAppearanceControls";
import { KeybindingsSection } from "./KeybindingsSection";
import { ThemeStudioSection } from "./theme-studio/ThemeStudioSection";
import { CLASSIC_THEME_ID } from "../theme-studio";
import {useSearchParams} from "next/navigation";
import { ProviderList } from "./ProviderList";
import { ScopeOverridesSection } from "./ScopeOverridesSection";
import { SecurityPoliciesSection } from "./SecurityPoliciesSection";
import { SettingsJsonEditorSection } from "./SettingsJsonEditorSection";
import { SystemEngineSection } from "./SystemEngineSection";

import type { ReactNode } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui";
import type { Locale } from "@/lib/i18n/translations";
import type { AppSettingsValues } from "../types";
import { ChatSettingsPanels, type ChatSettingsSlots } from "./ChatSettingsPanels";
import { StudySettingsPanels } from "./StudySettingsPanels";

export interface SettingsWorkspaceSlots extends ChatSettingsSlots {
  renderCanvasPanel?: () => ReactNode;
  renderHarnessTab?: (locale: Locale) => ReactNode;
  renderSchedulesTab?: (locale: Locale) => ReactNode;
  renderUsageTab?: (
    locale: Locale,
    appSettings: AppSettingsValues,
    onUpdate: (
      patch: Partial<AppSettingsValues>,
      options?: { immediate?: boolean }
    ) => void
  ) => ReactNode;
}

export function SettingsPanels({
  ws,
  slots,
}: {
  ws: ReturnType<typeof useSettingsWorkspace>;
  slots?: SettingsWorkspaceSlots;
}) {
  const legacyPrompt=useSearchParams().get("tab")==="prompt-templates"||ws.activeTab==="prompt-templates";
  const { t, locale } = useApp();
  return (
    <>
      {ws.activeTab === "canvas" && slots?.renderCanvasPanel?.()}
      {ws.activeTab === "ai" && (
        <>
          <div className="flex justify-end">
            <Button variant="primary" size="sm" onClick={ws.openCreateDrawer}>
              <Plus size={16} />{t("addProvider")}
            </Button>
          </div>
          <AiStatusOverviewBar providers={ws.providers} onSelectAiTab={() => ws.setActiveTab("ai")} />
          <AiRoleRoutingBoard
            providers={ws.providers}
            onAssignRole={(role, id) => void ws.handleAssignRole(role, id)}
          />
          <AiChatDefaultsSection
            providers={ws.providers}
            appSettings={ws.appSettings}
            saveStatus={ws.saveStatus.chatDefaults}
            onUpdate={(patch, options) =>
              ws.updateAppField("chatDefaults", patch, options)
            }
          />
          <section
            className="rounded-xl border p-5 sm:p-6 space-y-4"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div>
              <h2 className="text-base font-semibold">
                {t("providersListTitle")}
              </h2>
              <p
                className="mt-0.5 text-xs"
                style={{ color: "var(--text-secondary)" }}
              >
                {t("providersListSubtitle")}
              </p>
            </div>
            <ProviderList
              providers={ws.providers}
              loading={ws.loading}
              testingKey={ws.testingKey}
              cloningId={ws.cloningId}
              testResult={ws.testResult}
              onTestChat={(id) =>
                void ws.handleTestProvider({ providerId: id })
              }
              onTestEmbedding={(id) =>
                void ws.handleTestProvider({
                  providerId: id,
                  testEmbedding: true,
                })
              }
              onClone={(id) => void ws.handleCloneProvider(id)}
              onEdit={ws.openEditDrawer}
              onDelete={(id) => ws.handleDeleteProvider(id)}
            />
          </section>
        </>
      )}

      <ChatSettingsPanels ws={ws} slots={slots} />
      <StudySettingsPanels ws={ws} />
      {ws.activeTab === "appearance" && (
        <div className="space-y-5">
          <AppearanceSection
            onOpenThemeStudio={() => ws.setActiveTab("theme-studio")}
            onManualTheme={() => {
              const appearance = ws.appSettings.appAppearanceSettings;
              const studio = ws.appSettings.uiThemeStudio;
              const patch: Partial<AppSettingsValues> = {};
              if (appearance.followSystemTheme) {
                patch.appAppearanceSettings = { ...appearance, followSystemTheme: false };
              }
              if (studio.activeThemeId !== CLASSIC_THEME_ID) {
                patch.uiThemeStudio = { ...studio, activeThemeId: CLASSIC_THEME_ID };
              }
              if (Object.keys(patch).length > 0) {
                ws.updateAppField("profile", patch, { immediate: true });
              }
            }}
          />
          <GlobalAppearanceControls
            locale={locale}
            settings={ws.appSettings.appAppearanceSettings}
            saveStatus={ws.saveStatus.profile}
            onChange={(next, immediate) =>
              ws.updateAppField("profile", { appAppearanceSettings: next }, { immediate })
            }
          />
        </div>
      )}

      {ws.activeTab === "theme-studio" && (
        <ThemeStudioSection
          locale={locale}
          studio={ws.appSettings.uiThemeStudio}
          appearance={ws.appSettings.appAppearanceSettings}
          saveStatus={ws.saveStatus.profile}
          onUpdateStudio={(nextStudio, options) => {
            const patch: Partial<AppSettingsValues> = { uiThemeStudio: nextStudio };
            if (options?.disableFollowSystem && ws.appSettings.appAppearanceSettings.followSystemTheme) {
              patch.appAppearanceSettings = {
                ...ws.appSettings.appAppearanceSettings,
                followSystemTheme: false,
              };
            }
            ws.updateAppField("profile", patch, { immediate: options?.immediate ?? true });
          }}
          onUpdateAppearance={(nextAppearance) =>
            ws.updateAppField("profile", { appAppearanceSettings: nextAppearance }, { immediate: true })
          }
        />
      )}

      {ws.activeTab === "keybindings" && (
        <KeybindingsSection
          locale={locale}
          keybindings={ws.appSettings.keybindingsMap}
          saveStatus={ws.saveStatus.chatDefaults}
          onChange={(next, immediate) =>
            ws.updateAppField("chatDefaults", { keybindingsMap: next }, { immediate })
          }
        />
      )}

      {ws.activeTab === "scope-overrides" && (
        <ScopeOverridesSection locale={locale} />
      )}

      {(ws.activeTab === "ai-routing"||legacyPrompt) && (
        <AiTaskRoutingSection key={String(legacyPrompt)} focusPrompt={legacyPrompt}
          onAddProvider={ws.openCreateDrawer}
          locale={locale}
          providers={ws.providers}
          appSettings={ws.appSettings}
          saveStatus={ws.saveStatus.chatDefaults}
          onUpdate={(patch, options) =>
            ws.updateAppField("chatDefaults", patch, options)
          }
        />
      )}

      {ws.activeTab === "ai-governance" && (
        <AiGovernanceSection
          locale={locale}
          settings={ws.appSettings.aiGovernanceSettings}
          saveStatus={ws.saveStatus.chatDefaults}
          onChange={(next, immediate) =>
            ws.updateAppField("chatDefaults", { aiGovernanceSettings: next }, { immediate })
          }
        />
      )}

      {ws.activeTab === "security-policies" && (
        <SecurityPoliciesSection
          locale={locale}
          settings={ws.appSettings.securityPolicySettings}
          saveStatus={ws.saveStatus.chatDefaults}
          onChange={(next, immediate) =>
            ws.updateAppField("chatDefaults", { securityPolicySettings: next }, { immediate })
          }
        />
      )}

      {ws.activeTab === "agent-governance" && (
        <AgentGovernanceSection
          locale={locale}
          renderHarness={() => slots?.renderHarnessTab?.(locale)}
          renderSchedules={() => slots?.renderSchedulesTab?.(locale)}
          renderUsage={() =>
            slots?.renderUsageTab?.(locale, ws.appSettings, (patch, options) =>
              ws.updateAppField("chatDefaults", patch, options)
            )
          }
        />
      )}

      {ws.activeTab === "system-engine" && (
        <SystemEngineSection
          locale={locale}
          settings={ws.appSettings.systemMaintenanceSettings}
          saveStatus={ws.saveStatus.chatDefaults}
          onChange={(next, immediate) =>
            ws.updateAppField("chatDefaults", { systemMaintenanceSettings: next }, { immediate })
          }
        />
      )}

      {ws.activeTab === "audit-health" && (
        <AuditHealthSection
          locale={locale}
          onSelectTab={(nextTab) => ws.setActiveTab(nextTab)}
          onSettingsChanged={() => ws.loadData(true)}
        />
      )}

      {ws.activeTab === "json-editor" && (
        <SettingsJsonEditorSection
          locale={locale}
          onApplied={() => ws.loadData(true)}
        />
      )}

      {ws.activeTab === "diagnostics" && (
        <DiagnosticsSection
          locale={locale}
          appSettings={ws.appSettings}
          saveStatus={ws.saveStatus.chatDefaults}
          onUpdate={(patch, options) =>
            ws.updateAppField("chatDefaults", patch, options)
          }
        />
      )}
    </>
  );
}
