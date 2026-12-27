"use client";

import { useCallback } from "react";
import type { Locale } from "@/lib/i18n/translations";

export function useUnburyAllCards(
  loadCards: () => Promise<void>,
  locale: Locale,
  setErrorMsg: (msg: string | null) => void
) {
  return useCallback(async () => {
    setErrorMsg(null);
    const fallback =
      locale === "vi"
        ? "Không thể mở lại các thẻ tạm ẩn."
        : "Failed to unbury cards.";
    try {
      const res = await fetch("/api/flashcards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "unbury-all" }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || fallback);
      }
      await loadCards();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : fallback);
    }
  }, [loadCards, locale, setErrorMsg]);
}
