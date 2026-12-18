"use client";

import type { CardLimits } from "@/contracts/card-limits";
import { useApp } from "@/components/providers/AppProvider";

export function CardLimitSummary({ limits }: { limits?: CardLimits }) {
  const { t } = useApp();
  if (!limits) return null;
  const waiting = limits.waitingNew + limits.waitingReview;
  if (!waiting) return null;
  return (
    <span className="block text-xs font-normal">
      {limits.waitingNew > 0 && (
        <>{limits.newStudiedToday}/{limits.newLimit} {t("newCardsToday")} · </>
      )}
      {limits.waitingReview > 0 && (
        <>{limits.reviewsDoneToday}/{limits.reviewLimit} {t("reviewsToday")} · </>
      )}
      {waiting} {t("cardsWaiting")}
    </span>
  );
}
