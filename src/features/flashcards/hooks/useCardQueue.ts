"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { useApp } from "@/components/providers/AppProvider";
import { nextWakeTime } from "../queue";
import type { FlashcardDailyStatsClient, FlashcardItem } from "../types";

export function useCardQueue(documentId?: string, active = true, refreshKey = 0) {
  const { t } = useApp();
  const [cards, setCards] = useState<FlashcardItem[]>([]);
  const [dailyStats, setDailyStats] = useState<FlashcardDailyStatsClient | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [extraNew, setExtraNew] = useState(0);
  const [extraReview, setExtraReview] = useState(0);
  const [wakeAt, setWakeAt] = useState<number | null>(null);
  const [dayRolloverAt, setDayRolloverAt] = useState<number | null>(null);
  const request = useRef(0);
  const prevDocIdRef = useRef(documentId);
  const invalidate = useCallback(() => { request.current += 1; }, []);

  useEffect(() => {
    if (prevDocIdRef.current === documentId) return;
    prevDocIdRef.current = documentId;
    invalidate();
    setCards([]);
    setDailyStats(null);
    setExtraNew(0);
    setExtraReview(0);
    setWakeAt(null);
    setDayRolloverAt(null);
    setLoadError(false);
    setLoading(true);
  }, [documentId, invalidate]);

  const loadCards = useCallback(async () => {
    const version = ++request.current;
    const startedAt = Date.now();
    const qs = new URLSearchParams();
    if (documentId) qs.set("documentId", documentId);
    if (extraNew) qs.set("extraNew", String(extraNew));
    if (extraReview) qs.set("extraReview", String(extraReview));
    try {
      const res = await fetch("/api/flashcards?" + qs);
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (request.current !== version) return;
      setCards(data.flashcards);
      setDailyStats(data.dailyStats);
      setWakeAt(nextWakeTime(data.flashcards, startedAt));
      setDayRolloverAt(
        typeof data.nextDayRolloverAt === "number" &&
          Number.isFinite(data.nextDayRolloverAt)
          ? data.nextDayRolloverAt
          : null
      );
      setLoadError(false);
    } catch {
      if (request.current === version) {
        setLoadError(true);
        setDailyStats(null);
      }
    } finally {
      if (request.current === version) setLoading(false);
    }
  }, [documentId, extraNew, extraReview]);

  useEffect(() => {
    if (!active) return;
    void loadCards();
    // Refocusing a tab often fires both visibilitychange and focus.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      if (document.visibilityState === "visible") {
        timer = setTimeout(() => void loadCards(), 80);
      }
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      clearTimeout(timer);
      invalidate();
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [active, loadCards, refreshKey, invalidate]);

  useEffect(() => {
    if (!active) return;
    const localMidnight = new Date().setHours(24, 0, 0, 0);
    const midnight =
      dayRolloverAt !== null && dayRolloverAt > Date.now()
        ? dayRolloverAt
        : localMidnight;
    const target = Math.min(wakeAt ?? midnight, midnight);
    if (loadError) {
      const retry = window.setInterval(() => void loadCards(), 15000);
      return () => clearInterval(retry);
    }
    const timer = window.setTimeout(() => {
      if (target === midnight) {
        setExtraNew(0);
        setExtraReview(0);
        if (extraNew || extraReview) return; // resetting limits already triggers a reload
      }
      void loadCards();
    }, Math.max(100, target - Date.now() + 50));
    return () => clearTimeout(timer);
  }, [active, loadCards, wakeAt, dayRolloverAt, loadError, dailyStats, extraNew, extraReview]);

  return {
    cards, setCards, loading, loadCards, dailyStats,
    loadError: loadError ? t("loadCardsError") : null,
    nextReviewAt: wakeAt && wakeAt <= Date.now() + 20 * 60_000 ? wakeAt : undefined,
    moreNew: () => setExtraNew(v => v + 10),
    moreReview: () => setExtraReview(v => v + 10),
  };
}
