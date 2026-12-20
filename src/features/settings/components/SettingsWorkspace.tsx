"use client";

import { Cpu, GraduationCap, Layers, Plus, Sliders } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { useSettingsWorkspace } from "../hooks/useSettingsWorkspace";
import type { SettingsTabId } from "../types";
import { AiChatDefaultsSection } from "./AiChatDefaultsSection";
import { AiRoleRoutingBoard } from "./AiRoleRoutingBoard";
import { AiStatusOverviewBar } from "./AiStatusOverviewBar";
import { AppearanceSection } from "./AppearanceSection";
import { FsrsSettingsSection } from "./FsrsSettingsSection";
import { LearnerProfileSection } from "./LearnerProfileSection";
import { ProviderDrawer } from "./ProviderDrawer";
import { ProviderList } from "./ProviderList";

export function SettingsWorkspace() {
  const { t } = useApp();
  const ws = useSettingsWorkspace();

  const navItems: Array<{
    id: SettingsTabId;
    label: string;
    desc: string;
    icon: typeof Cpu;
  }> = [
    {
      id: "ai",
      label: t("navAi"),
      desc: t("navAiDesc"),
      icon: Cpu,
    },
    {
      id: "profile",
      label: t("navProfile"),
      desc: t("navProfileDesc"),
      icon: GraduationCap,
    },
    {
      id: "study",
      label: t("navStudy"),
      desc: t("navStudyDesc"),
      icon: Layers,
    },
    {
      id: "appearance",
      label: t("navAppearance"),
      desc: t("navAppearanceDesc"),
      icon: Sliders,
    },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {t("settingsTitle")}
          </h1>
          <p className="mt-1 text-sm" style={{ color: "var(--text-secondary)" }}>
            {t("settingsSubtitle")}
          </p>
        </div>
        {ws.activeTab === "ai" && (
          <button
            type="button"
            onClick={ws.openCreateDrawer}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-opacity hover:opacity-90 cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <Plus className="h-4 w-4" />
            <span>{t("addProvider")}</span>
          </button>
        )}
      </div>

      {/* Active AI Overview Bar */}
      <AiStatusOverviewBar
        providers={ws.providers}
        onSelectAiTab={() => ws.setActiveTab("ai")}
      />

      {/* Global Error Banner */}
      {ws.errorBanner && (
        <div
          className="rounded-xl border px-4 py-3 text-sm font-medium flex items-center justify-between gap-2"
          style={{
            backgroundColor: "var(--danger-soft)",
            borderColor: "var(--danger)",
            color: "var(--danger)",
          }}
        >
          <span>{ws.errorBanner}</span>
          <button
            type="button"
            onClick={() => ws.setErrorBanner(null)}
            className="text-xs underline cursor-pointer shrink-0"
          >
            ×
          </button>
        </div>
      )}

      {/* 2-Column Layout */}
      <div className="grid grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)] gap-6 items-start">
        {/* Sidebar / Mobile Pill Nav */}
        <nav
          aria-label="Settings navigation"
          className="flex md:flex-col gap-1.5 overflow-x-auto pb-1 md:pb-0 md:sticky md:top-20"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = ws.activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => ws.setActiveTab(item.id)}
                className="flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-colors cursor-pointer shrink-0 md:w-full"
                style={{
                  backgroundColor: active
                    ? "var(--accent-soft)"
                    : "var(--bg-elevated)",
                  borderColor: active
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                }}
              >
                <Icon
                  className="h-4 w-4 mt-0.5 shrink-0"
                  style={{
                    color: active ? "var(--accent)" : "var(--text-muted)",
                  }}
                />
                <div className="min-w-0">
                  <div
                    className="text-xs font-semibold truncate"
                    style={{
                      color: active ? "var(--accent)" : "var(--text-primary)",
                    }}
                  >
                    {item.label}
                  </div>
                  <div
                    className="hidden md:block text-[11px] truncate mt-0.5"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {item.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Active Tab Content */}
        <div className="min-w-0 space-y-5">
          {ws.activeTab === "ai" && (
            <>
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
                <div className="flex flex-wrap items-center justify-between gap-3">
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
                  <button
                    type="button"
                    onClick={ws.openCreateDrawer}
                    className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer hover:opacity-80"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      borderColor: "var(--border-strong)",
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>{t("addProvider")}</span>
                  </button>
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
                  onDelete={(id) => void ws.handleDeleteProvider(id)}
                />
              </section>
            </>
          )}

          {ws.activeTab === "profile" && (
            <LearnerProfileSection
              learnerLevel={ws.appSettings.learnerLevel}
              explanationStyle={ws.appSettings.explanationStyle}
              preserveEnglishTerms={ws.appSettings.preserveEnglishTerms}
              customStudyInstructions={ws.appSettings.customStudyInstructions}
              saveStatus={ws.saveStatus.profile}
              onLevelChange={(v) =>
                ws.updateAppField("profile", { learnerLevel: v }, { immediate: true })
              }
              onStyleChange={(v) =>
                ws.updateAppField(
                  "profile",
                  { explanationStyle: v },
                  { immediate: true }
                )
              }
              onPreserveTermsChange={(v) =>
                ws.updateAppField(
                  "profile",
                  { preserveEnglishTerms: v },
                  { immediate: true }
                )
              }
              onInstructionsChange={(v) =>
                ws.updateAppField("profile", { customStudyInstructions: v })
              }
            />
          )}

          {ws.activeTab === "study" && (
            <FsrsSettingsSection
              dailyGoalMinutes={ws.appSettings.dailyGoalMinutes}
              dailyNewLimit={ws.appSettings.fsrsDailyNewLimit}
              dailyReviewLimit={ws.appSettings.fsrsDailyReviewLimit}
              leechThreshold={ws.appSettings.fsrsLeechThreshold}
              burySiblings={ws.appSettings.fsrsBurySiblings}
              saveStatus={ws.saveStatus.study}
              onDailyGoalChange={(v, immediate) =>
                ws.updateAppField("study", { dailyGoalMinutes: v }, { immediate })
              }
              onDailyNewLimitChange={(v) =>
                ws.updateAppField("study", { fsrsDailyNewLimit: v })
              }
              onDailyReviewLimitChange={(v) =>
                ws.updateAppField("study", { fsrsDailyReviewLimit: v })
              }
              onLeechThresholdChange={(v) =>
                ws.updateAppField("study", { fsrsLeechThreshold: v })
              }
              onBurySiblingsChange={(v) =>
                ws.updateAppField(
                  "study",
                  { fsrsBurySiblings: v },
                  { immediate: true }
                )
              }
              onApplyPreset={(preset) =>
                ws.updateAppField(
                  "study",
                  {
                    dailyGoalMinutes: preset.dailyGoalMinutes,
                    fsrsDailyNewLimit: preset.dailyNewLimit,
                    fsrsDailyReviewLimit: preset.dailyReviewLimit,
                    fsrsLeechThreshold: preset.leechThreshold,
                    fsrsBurySiblings: preset.burySiblings,
                  },
                  { immediate: true }
                )
              }
            />
          )}

          {ws.activeTab === "appearance" && <AppearanceSection />}
        </div>
      </div>

      {/* Slide-over Provider Drawer */}
      <ProviderDrawer
        open={ws.drawerOpen}
        form={ws.form}
        saving={ws.savingProvider}
        testingKey={ws.testingKey}
        testResult={ws.testResult}
        discoveringModels={ws.discoveringModels}
        discoveredModels={ws.discoveredModels}
        discoverError={ws.discoverError}
        errorMessage={ws.errorBanner}
        onChange={ws.setForm}
        onApplyPreset={ws.applyPreset}
        onDiscoverModels={() => void ws.handleDiscoverModels()}
        onTestChat={() => void ws.handleTestProvider({})}
        onTestEmbedding={() =>
          void ws.handleTestProvider({ testEmbedding: true })
        }
        onClose={ws.closeDrawer}
        onSubmit={ws.handleSaveProvider}
      />
    </main>
  );
}
