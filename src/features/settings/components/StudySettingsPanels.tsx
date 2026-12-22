"use client";

import { useApp } from "@/components/providers/AppProvider";
import type { useSettingsWorkspace } from "../hooks/useSettingsWorkspace";
import { FsrsAdvancedSettingsSection } from "./FsrsAdvancedSettingsSection";
import { FsrsSettingsSection } from "./FsrsSettingsSection";
import { KnowledgeWorkspaceSettingsSection } from "./KnowledgeWorkspaceSettingsSection";
import { LearnerProfileSection } from "./LearnerProfileSection";
import { QuickAiSettingsSection } from "./QuickAiSettingsSection";
import { RagIngestionSettingsSection } from "./RagIngestionSettingsSection";

export function StudySettingsPanels({ ws }: { ws: ReturnType<typeof useSettingsWorkspace> }) {
  const { locale } = useApp();
  return (
    <>
      {ws.activeTab === "quick-ai" && (
        <QuickAiSettingsSection
          settings={ws.appSettings.quickAiSettings}
          saveStatus={ws.saveStatus.quickAi}
          onChange={(next, immediate) =>
            ws.updateAppField("quickAi", { quickAiSettings: next }, { immediate })
          }
        />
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
            ws.updateAppField("profile", { explanationStyle: v }, { immediate: true })
          }
          onPreserveTermsChange={(v) =>
            ws.updateAppField("profile", { preserveEnglishTerms: v }, { immediate: true })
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
            ws.updateAppField("study", { fsrsBurySiblings: v }, { immediate: true })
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

      {ws.activeTab === "fsrs-advanced" && (
        <FsrsAdvancedSettingsSection
          locale={locale}
          settings={ws.appSettings.fsrsAdvancedSettings}
          saveStatus={ws.saveStatus.study}
          onChange={(next, immediate) =>
            ws.updateAppField("study", { fsrsAdvancedSettings: next }, { immediate })
          }
        />
      )}

      {ws.activeTab === "rag-ingestion" && (
        <RagIngestionSettingsSection
          locale={locale}
          settings={ws.appSettings.ragSettings}
          saveStatus={ws.saveStatus.chatDefaults}
          onChange={(next, immediate) =>
            ws.updateAppField("chatDefaults", { ragSettings: next }, { immediate })
          }
        />
      )}

      {ws.activeTab === "knowledge-workspace" && (
        <KnowledgeWorkspaceSettingsSection
          locale={locale}
          settings={ws.appSettings.knowledgeWorkspaceSettings}
          saveStatus={ws.saveStatus.profile}
          onChange={(next, immediate) =>
            ws.updateAppField("profile", { knowledgeWorkspaceSettings: next }, { immediate })
          }
        />
      )}

    </>
  );
}
