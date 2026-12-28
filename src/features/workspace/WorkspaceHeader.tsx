"use client";

import Link from "next/link";
import {
  ArrowLeft,
  ArrowLeftRight,
  PanelRightClose,
  PanelRightOpen,
  Sun,
  Moon,
  BookOpen,
  Languages,
  Settings,
  CheckCircle2,
  Circle,
  Brain,
  Zap,
  Focus,
  Sparkles,
} from "lucide-react";
import { useApp, type ThemeMode } from "@/components/providers/AppProvider";
import type { LearningMode } from "@/contracts";
import { useWorkspaceLayout, useWorkspaceReading } from "./workspace-store";
import { useStudyFocusMode } from "./hooks/useStudyFocusMode";

type TranslateFn = ReturnType<typeof useApp>["t"];

function UnitCompletionButton({
  isUnitDone,
  currentUnit,
  onToggle,
  t,
}: {
  isUnitDone: boolean;
  currentUnit: number;
  onToggle: (unitIndex?: number) => Promise<void>;
  t: TranslateFn;
}) {
  return (
    <button
      type="button"
      onClick={() => void onToggle(currentUnit)}
      data-unit-completed={isUnitDone ? "1" : "0"}
      aria-pressed={isUnitDone}
      title={isUnitDone ? t("readerUnitDone") : t("readerMarkUnitDone")}
      className="hidden lg:inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium shrink-0 cursor-pointer transition-colors hover:opacity-90"
      style={{
        backgroundColor: isUnitDone
          ? "var(--success-soft)"
          : "var(--bg-primary)",
        borderColor: isUnitDone ? "var(--success)" : "var(--border-subtle)",
        color: isUnitDone ? "var(--success)" : "var(--text-secondary)",
      }}
    >
      {isUnitDone ? (
        <CheckCircle2 className="h-3 w-3" />
      ) : (
        <Circle className="h-3 w-3" />
      )}
      <span>{isUnitDone ? t("readerUnitDone") : t("readerMarkUnitDone")}</span>
    </button>
  );
}

function LearningModeToggle({
  effectiveLearningMode,
  onToggle,
  t,
}: {
  effectiveLearningMode: LearningMode;
  onToggle: (mode: LearningMode) => Promise<void>;
  t: TranslateFn;
}) {
  const isCram = effectiveLearningMode === "exam_cram";
  return (
    <button
      type="button"
      onClick={() => void onToggle(isCram ? "deep_mastery" : "exam_cram")}
      data-doc-learning-mode={effectiveLearningMode}
      title={`${t("learnModeLabel")}: ${isCram ? t("learnModeCram") : t("learnModeDeep")}`}
      className="hidden xl:inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium shrink-0 cursor-pointer hover:opacity-90"
      style={{
        backgroundColor: isCram
          ? "rgba(217, 119, 6, 0.12)"
          : "var(--accent-soft)",
        borderColor: isCram
          ? "rgba(217, 119, 6, 0.35)"
          : "color-mix(in srgb, var(--accent) 30%, transparent)",
        color: isCram ? "#d97706" : "var(--accent)",
      }}
    >
      {isCram ? <Zap className="h-3 w-3" /> : <Brain className="h-3 w-3" />}
      <span>{isCram ? t("learnModeCram") : t("learnModeDeep")}</span>
    </button>
  );
}

function SelfStudyFocusToggle({ t }: { t: TranslateFn }) {
  const { isAiOffMode, selfStudyFocusMode, hasConfiguredAiProvider, toggleFocusMode } =
    useStudyFocusMode();

  return (
    <button
      type="button"
      onClick={() => void toggleFocusMode()}
      data-self-study-focus={isAiOffMode ? "1" : "0"}
      aria-pressed={isAiOffMode}
      title={
        !hasConfiguredAiProvider
          ? t("focusModeNoProviderHint")
          : selfStudyFocusMode
            ? t("focusModeOnHint")
            : t("focusModeOffHint")
      }
      className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium shrink-0 cursor-pointer transition-colors hover:opacity-90"
      style={{
        backgroundColor: isAiOffMode
          ? "rgba(16, 185, 129, 0.14)"
          : "var(--bg-primary)",
        borderColor: isAiOffMode
          ? "rgba(16, 185, 129, 0.42)"
          : "var(--border-subtle)",
        color: isAiOffMode ? "#059669" : "var(--text-secondary)",
      }}
    >
      {isAiOffMode ? (
        <Focus className="h-3 w-3" />
      ) : (
        <Sparkles className="h-3 w-3" />
      )}
      <span className="hidden sm:inline">
        {isAiOffMode ? t("focusModeBadgeOn") : t("focusModeBadgeOff")}
      </span>
    </button>
  );
}

function ThemeModeIcon({ theme }: { theme: ThemeMode }) {
  if (theme === "dark") return <Moon className="h-3.5 w-3.5" />;
  if (theme === "sepia") return <BookOpen className="h-3.5 w-3.5" />;
  return <Sun className="h-3.5 w-3.5" />;
}

function WorkspaceHeaderControls({
  docFileType,
  cycleTheme,
}: {
  docFileType: string;
  cycleTheme: () => void;
}) {
  const { theme, locale, setLocale, t } = useApp();
  const {
    mobilePane,
    setMobilePane,
    toggleSwapped,
    studioCollapsed,
    handleToggleStudio,
  } = useWorkspaceLayout();

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <div
        className="flex md:hidden rounded-lg border p-0.5 text-xs"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <button
          type="button"
          onClick={() => setMobilePane("reader")}
          className="rounded-md px-2 py-0.5 font-medium"
          style={{
            backgroundColor:
              mobilePane === "reader" ? "var(--accent)" : "transparent",
            color:
              mobilePane === "reader"
                ? "var(--accent-foreground)"
                : "var(--text-secondary)",
          }}
        >
          {docFileType === "YouTube" ? "Video" : t("readerBook")}
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("studio")}
          className="rounded-md px-2 py-0.5 font-medium"
          style={{
            backgroundColor:
              mobilePane === "studio" ? "var(--accent)" : "transparent",
            color:
              mobilePane === "studio"
                ? "var(--accent-foreground)"
                : "var(--text-secondary)",
          }}
        >
          {t("readerTools")}
        </button>
      </div>

      <button
        type="button"
        onClick={toggleSwapped}
        className="hidden md:flex items-center justify-center rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
        title={t("swapPanes")}
      >
        <ArrowLeftRight className="h-3.5 w-3.5" />
      </button>

      <button
        type="button"
        onClick={handleToggleStudio}
        className="hidden md:flex items-center justify-center rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
        title={t("toggleStudio")}
      >
        {studioCollapsed ? (
          <PanelRightOpen className="h-3.5 w-3.5" />
        ) : (
          <PanelRightClose className="h-3.5 w-3.5" />
        )}
      </button>

      <button
        type="button"
        onClick={() => setLocale(locale === "vi" ? "en" : "vi")}
        className="flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:opacity-80"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
      >
        <Languages className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">{locale.toUpperCase()}</span>
      </button>

      <button
        type="button"
        onClick={cycleTheme}
        className="flex items-center justify-center rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
        title={`Theme: ${theme}`}
      >
        <ThemeModeIcon theme={theme} />
      </button>

      <Link
        href="/settings"
        className="flex items-center justify-center rounded-lg border p-1.5 hover:opacity-80"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
        title={t("navSettings")}
      >
        <Settings className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

export function WorkspaceHeader() {
  const { theme, setTheme, defaultLearningMode, t } = useApp();
  const {
    docTitle,
    docFileType,
    totalUnits,
    currentUnit,
    completedUnits,
    documentLearningMode,
    handleToggleUnitCompleted,
    handleSetDocumentLearningMode,
  } = useWorkspaceReading();

  const isUnitDone = completedUnits.includes(currentUnit);
  const effectiveLearningMode = documentLearningMode ?? defaultLearningMode;
  const completedCount = completedUnits.length;

  const cycleTheme = () => {
    const order: ThemeMode[] = ["light", "sepia", "dark"];
    setTheme(order[(order.indexOf(theme) + 1) % order.length]);
  };

  return (
    <header
      className={`flex h-12 items-center justify-between gap-1.5 border-b px-2 sm:gap-3 sm:px-3 shrink-0 ${
        docFileType === "YouTube" ? "max-[360px]:h-auto max-[360px]:flex-col max-[360px]:py-1.5" : ""
      }`}
      style={{
        backgroundColor: "var(--sidebar-bg)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex max-w-full items-center gap-2.5 min-w-0">
        <Link
          href="/library"
          aria-label={t("backToLibrary")}
          className="flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium shrink-0 hover:opacity-80"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{t("backToLibrary")}</span>
        </Link>

        <div className="min-w-0">
          <h1 className="text-sm font-semibold truncate">{docTitle}</h1>
        </div>

        <span
          className="hidden md:inline-block rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase shrink-0"
          style={{
            backgroundColor: "var(--bg-secondary)",
            color: "var(--text-secondary)",
          }}
        >
          {docFileType}
        </span>
        <span
          className="hidden md:inline-block text-[11px] font-mono shrink-0"
          style={{ color: "var(--text-muted)" }}
          title={`${t("readerPositionLabel")}: ${currentUnit}/${Math.max(1, totalUnits)}`}
        >
          {currentUnit}/{Math.max(1, totalUnits)}
          {completedCount > 0 ? ` · ✓${completedCount}` : ""}
        </span>
        <UnitCompletionButton
          isUnitDone={isUnitDone}
          currentUnit={currentUnit}
          onToggle={handleToggleUnitCompleted}
          t={t}
        />
        <LearningModeToggle
          effectiveLearningMode={effectiveLearningMode}
          onToggle={handleSetDocumentLearningMode}
          t={t}
        />
        <SelfStudyFocusToggle t={t} />
      </div>

      <WorkspaceHeaderControls docFileType={docFileType} cycleTheme={cycleTheme} />
    </header>
  );
}
