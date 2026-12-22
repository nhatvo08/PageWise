"use client";

import { useApp } from "@/components/providers/AppProvider";
import type { useSettingsWorkspace } from "../hooks/useSettingsWorkspace";
import { AiChatDefaultsSection } from "./AiChatDefaultsSection";
import { AiRoleRoutingBoard } from "./AiRoleRoutingBoard";
import { AiStatusOverviewBar } from "./AiStatusOverviewBar";
import { AiTaskRoutingSection } from "./AiTaskRoutingSection";
import { AppearanceSection } from "./AppearanceSection";
import { DiagnosticsSection } from "./DiagnosticsSection";
import { GlobalAppearanceControls } from "./GlobalAppearanceControls";
import { KeybindingsSection } from "./KeybindingsSection";
import { PromptTemplatesSection } from "./PromptTemplatesSection";
import { ProviderList } from "./ProviderList";
import { ScopeOverridesSection } from "./ScopeOverridesSection";
import { SettingsJsonEditorSection } from "./SettingsJsonEditorSection";

import {
  AccountDangerSection,
  AccountProfileSection,
  AccountSecuritySection,
  AdminUsersSection,
} from "@/features/auth";
import { CanvasPreferencesPanel } from "@/features/notes";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui";
import { ChatSettingsPanels } from "./ChatSettingsPanels";
import { StudySettingsPanels } from "./StudySettingsPanels";

export function SettingsPanels({ ws }: { ws: ReturnType<typeof useSettingsWorkspace> }) {
  const { t, locale, account } = useApp();
  const isAdmin = account?.role === "admin";
  return (
    <>
      {ws.activeTab === "canvas" && <CanvasPreferencesPanel />}
      {ws.activeTab === "account-profile" && <AccountProfileSection />}
      {ws.activeTab === "account-security" && <AccountSecuritySection />}
      {ws.activeTab === "account-danger" && <AccountDangerSection />}
      {ws.activeTab === "admin-users" && isAdmin && <AdminUsersSection />}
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

      <ChatSettingsPanels ws={ws} />
      <StudySettingsPanels ws={ws} />
      {ws.activeTab === "appearance" && (
        <div className="space-y-5">
          <AppearanceSection onManualTheme={() => {
            const appearance = ws.appSettings.appAppearanceSettings;
            if (appearance.followSystemTheme) ws.updateAppField("profile", {
              appAppearanceSettings: { ...appearance, followSystemTheme: false },
            }, { immediate: true });
          }} />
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

      {ws.activeTab === "ai-routing" && (
        <AiTaskRoutingSection
          locale={locale}
          providers={ws.providers}
          appSettings={ws.appSettings}
          saveStatus={ws.saveStatus.chatDefaults}
          onUpdate={(patch, options) =>
            ws.updateAppField("chatDefaults", patch, options)
          }
        />
      )}

      {ws.activeTab === "prompt-templates" && (
        <PromptTemplatesSection
          locale={locale}
          appSettings={ws.appSettings}
          saveStatus={ws.saveStatus.profile}
          onUpdate={(patch, options) =>
            ws.updateAppField("profile", patch, options)
          }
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
