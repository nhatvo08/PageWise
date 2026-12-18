"use client";

import { useApp } from "@/components/providers/AppProvider";
import type { FlashcardDailyStatsClient } from "../types";

interface QueueNoticeProps {
  dailyStats?: FlashcardDailyStatsClient | null;
  onStudyMoreNew?: () => void;
  onStudyMoreReview?: () => void;
  nextReviewAt?: number;
}
export function QueueNotice({
  dailyStats: stats, onStudyMoreNew, onStudyMoreReview, nextReviewAt,
}: QueueNoticeProps) {
  const { t, locale } = useApp();
  const waiting = stats ? stats.rawDueCount - stats.cappedDueCount : 0;
  return (
    <div className="space-y-2 text-sm" role="status">
      {waiting > 0 ? (
        <p className="font-semibold">{t("limitReached")} · {waiting} {t("cardsWaiting")}</p>
      ) : !nextReviewAt && stats ? <p className="font-medium">{t("allCaughtUp")}</p> : null}
      {nextReviewAt && (
        <p>{t("nextReviewTime")} {new Date(nextReviewAt).toLocaleTimeString(locale)}</p>
      )}
      {waiting > 0 && (
        <div className="flex flex-wrap justify-center gap-2">
          {Boolean(stats?.waitingNew) && onStudyMoreNew && (
            <button type="button" className="rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)] p-2 text-xs" onClick={onStudyMoreNew}>
              {t("moreNew")}
            </button>
          )}
          {Boolean(stats?.waitingReview) && onStudyMoreReview && (
            <button type="button" className="rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)] p-2 text-xs" onClick={onStudyMoreReview}>
              {t("moreReview")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
