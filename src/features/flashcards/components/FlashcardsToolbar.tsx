"use client";

import { Plus, Sparkles, Download, Image as ImageIcon, Zap, Loader2, ArrowUpCircle } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { usePreferences } from "@/features/settings";
import { useFlashcardReview } from "../hooks/useFlashcardReview";
import type { FlashcardDailyStatsClient } from "../types";

interface FlashcardsToolbarProps {
  setReviewing: React.Dispatch<React.SetStateAction<boolean>>;
  setShowAiPanel: React.Dispatch<React.SetStateAction<boolean>>;
  setShowForm: React.Dispatch<React.SetStateAction<boolean>>;
  setUnitIndex: React.Dispatch<React.SetStateAction<number>>;
  currentUnit: number;
  showForm: boolean;
  t: ReturnType<typeof useApp>["t"];
  locale: "vi" | "en";
  setShowOcclusionModal: React.Dispatch<React.SetStateAction<boolean>>;
  reviewing: boolean;
  review: ReturnType<typeof useFlashcardReview>;
  dailyStats: FlashcardDailyStatsClient | null;
  documentId: string;
  onGenerateFromHighlightsOffline?: () => void;
  generatingOffline?: boolean;
  onUpgradeManualCards?: () => void;
  upgradingCards?: boolean;
  canUpgradeCards?: boolean;
}

export function FlashcardsToolbar({
  setReviewing, setShowAiPanel, setShowForm, setUnitIndex, currentUnit, showForm, t, locale,
  setShowOcclusionModal, reviewing, review, dailyStats, documentId,
  onGenerateFromHighlightsOffline, generatingOffline,
  onUpgradeManualCards, upgradingCards, canUpgradeCards,
}: FlashcardsToolbarProps) {
  const { selfStudyFocusMode } = usePreferences();
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 shrink-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setReviewing(false);
            setShowAiPanel(false);
            setShowForm((s) => !s);
            setUnitIndex(currentUnit);
          }}
          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer"
          style={{
            backgroundColor: showForm
              ? "var(--accent-soft)"
              : "var(--bg-elevated)",
            borderColor: showForm ? "var(--accent)" : "var(--border-subtle)",
            color: showForm ? "var(--accent)" : "var(--text-primary)",
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t("createCard")}</span>
        </button>

        {onGenerateFromHighlightsOffline && (
          <button
            type="button"
            disabled={generatingOffline}
            onClick={onGenerateFromHighlightsOffline}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium cursor-pointer hover:opacity-85 disabled:opacity-50"
            style={{
              backgroundColor: "rgba(16, 185, 129, 0.12)",
              borderColor: "rgba(16, 185, 129, 0.35)",
              color: "#059669",
            }}
            title={t("flashcardsFromHighlightsOfflineHint")}
          >
            {generatingOffline ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Zap className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">{t("flashcardsFromHighlightsOffline")}</span>
          </button>
        )}

        {!selfStudyFocusMode && canUpgradeCards && onUpgradeManualCards && (
          <button
            type="button"
            disabled={upgradingCards}
            onClick={onUpgradeManualCards}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium cursor-pointer hover:opacity-85 disabled:opacity-50"
            style={{
              backgroundColor: "var(--accent-soft)",
              borderColor: "var(--accent)",
              color: "var(--accent)",
            }}
            title={t("flashcardsAiUpgradeHint")}
          >
            {upgradingCards ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ArrowUpCircle className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">{t("flashcardsAiUpgradeBtn")}</span>
          </button>
        )}

        {!selfStudyFocusMode && (
          <button
            type="button"
            onClick={() => {
              setReviewing(false);
              setShowForm(false);
              setShowAiPanel((s) => !s);
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-foreground)",
            }}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{locale === "vi" ? "Tạo thẻ AI" : "AI Generate"}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowOcclusionModal(true)}
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium cursor-pointer hover:opacity-85"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-primary)",
          }}
          title={t("occlusionEditorTitle")}
        >
          <ImageIcon className="h-3.5 w-3.5" style={{ color: "#c2410c" }} />
          <span className="hidden sm:inline">{t("occlusionBtnLabel")}</span>
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        {(reviewing || review.dueCount > 0 || Boolean(dailyStats?.rawDueCount)) && (
          <button
            type="button"
            onClick={() => {
              setReviewing((r) => !r);
              review.setFlipped(false);
              review.resetReviewAssist();
              setShowForm(false);
              setShowAiPanel(false);
            }}
            className="rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: reviewing
                ? "var(--accent-soft)"
                : "var(--bg-elevated)",
              borderColor: "var(--accent)",
              color: "var(--accent)",
            }}
          >
            {reviewing
              ? locale === "vi"
                ? "Danh sách"
                : "List"
              : `${t("reviewNow")} (${review.dueCount})`}
          </button>
        )}
        <a
          href={`/api/export?documentId=${documentId}&format=apkg`}
          download
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold hover:opacity-80"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--accent)",
          }}
          title={t("exportAnkiApkg")}
        >
          <Download className="h-3 w-3" />
          <span>.apkg</span>
        </a>
        <a
          href={`/api/export?documentId=${documentId}&format=anki`}
          download
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium hover:opacity-80"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
          title={t("exportAnki")}
        >
          <Download className="h-3 w-3" />
          <span>.tsv</span>
        </a>
      </div>
    </div>
  );
}
