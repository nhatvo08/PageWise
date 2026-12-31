"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Check, ChevronDown, ChevronUp, Loader2, Sparkles } from "lucide-react";
import {
  listStarterPlaybookCards,
  playbooks,
  type StarterPlaybookCard,
  type StarterPlaybookCategory,
} from "@/features/chat-extensions";

interface StarterPlaybooksStripProps {
  locale: "vi" | "en";
  onActivatePlaybook: (card: StarterPlaybookCard) => void;
}

type FilterKey = "all" | StarterPlaybookCategory;

interface InstalledPluginRow {
  id?: string;
  enabled?: boolean;
  spec?: { id?: string };
}

const DEFAULT_VISIBLE_ALL = 4;

export function StarterPlaybooksStrip({
  locale,
  onActivatePlaybook,
}: StarterPlaybooksStripProps) {
  const isVi = locale === "vi";
  const cards = useMemo(() => listStarterPlaybookCards(locale), [locale]);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [expanded, setExpanded] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [installedMap, setInstalledMap] = useState<Record<string, boolean>>({});

  const loadInstalled = useCallback(async () => {
    try {
      const res = await fetch("/api/chat/extensions/plugins", {
        cache: "no-store",
      });
      if (!res.ok) return;
      const rows = (await res.json()) as InstalledPluginRow[];
      if (!Array.isArray(rows)) return;
      const next: Record<string, boolean> = {};
      for (const row of rows) {
        const pluginId = row.id || row.spec?.id;
        if (pluginId) next[pluginId] = row.enabled !== false;
      }
      setInstalledMap(next);
    } catch {
      // Non-fatal: starter cards still work even if status fetch fails
    }
  }, []);

  useEffect(() => {
    let active = true;
    const sync = () => {
      if (active) void loadInstalled();
    };
    sync();
    window.addEventListener("pagewise:plugins-changed", sync);
    return () => {
      active = false;
      window.removeEventListener("pagewise:plugins-changed", sync);
    };
  }, [loadInstalled]);

  const filteredCards = useMemo(
    () => (filter === "all" ? cards : cards.filter((c) => c.category === filter)),
    [cards, filter]
  );

  const visibleCards = useMemo(() => {
    if (filter !== "all" || expanded) return filteredCards;
    return filteredCards.slice(0, DEFAULT_VISIBLE_ALL);
  }, [filteredCards, filter, expanded]);

  const hiddenCount =
    filter === "all" && !expanded
      ? Math.max(0, filteredCards.length - DEFAULT_VISIBLE_ALL)
      : 0;

  const filterTabs: Array<{ key: FilterKey; label: string }> = [
    { key: "all", label: isVi ? "Tất cả" : "All" },
    { key: "study", label: isVi ? "Học tập" : "Study" },
    { key: "research", label: isVi ? "Nghiên cứu" : "Research" },
    { key: "work", label: isVi ? "Công việc" : "Work" },
  ];

  const handleClick = async (card: StarterPlaybookCard) => {
    if (busyId) return;
    setBusyId(card.id);
    try {
      const existingState = installedMap[card.id];
      const manifest = playbooks(locale).find((p) => p.id === card.id);
      if (manifest && existingState !== true) {
        const isReEnable = existingState === false;
        const res = await fetch("/api/chat/extensions/plugins", {
          method: isReEnable ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            isReEnable
              ? { id: card.id, spec: manifest, enabled: true }
              : { spec: manifest, enabled: true }
          ),
        }).catch(() => null);
        if (res && (res.ok || res.status === 409)) {
          setInstalledMap((prev) => ({ ...prev, [card.id]: true }));
        }
      }
      onActivatePlaybook(card);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-2.5 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          <Sparkles className="h-3 w-3 text-[var(--accent)]" />
          <span>
            {isVi ? "Gói 1 chạm (Starter Playbooks)" : "1-Click Starter Playbooks"}
          </span>
        </div>

        <div
          className="flex items-center gap-1"
          role="tablist"
          aria-label={isVi ? "Lọc gói Starter Playbooks" : "Filter Starter Playbooks"}
        >
          {filterTabs.map((tab) => {
            const active = filter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.key)}
                className="rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors cursor-pointer"
                style={
                  active
                    ? {
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }
                    : {
                        backgroundColor: "transparent",
                        color: "var(--text-muted)",
                      }
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {visibleCards.map((card) => {
          const isBusy = busyId === card.id;
          const isInstalled = installedMap[card.id] === true;
          return (
            <button
              key={card.id}
              type="button"
              disabled={Boolean(busyId)}
              onClick={() => void handleClick(card)}
              className="group flex flex-col items-start rounded-2xl border px-3.5 py-2.5 text-left transition-all cursor-pointer hover:border-[var(--accent)] hover:bg-[var(--bg-elevated)] disabled:opacity-60"
              style={{
                backgroundColor: "var(--bg-secondary)",
                borderColor: isInstalled
                  ? "var(--accent-soft)"
                  : "var(--border-subtle)",
              }}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span
                  className="text-xs font-semibold truncate"
                  style={{ color: "var(--text-primary)" }}
                >
                  {card.name}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  {isInstalled && !isBusy && (
                    <span
                      className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-medium"
                      style={{
                        backgroundColor: "color-mix(in srgb, #10b981 14%, transparent)",
                        color: "#10b981",
                      }}
                    >
                      <Check className="h-2.5 w-2.5" />
                      {isVi ? "Đã cài" : "Installed"}
                    </span>
                  )}
                  <span
                    className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      color: "var(--accent)",
                    }}
                  >
                    {isBusy ? <Loader2 className="h-2.5 w-2.5 animate-spin" /> : null}
                    {card.commands[0]}
                  </span>
                </div>
              </div>
              <span
                className="mt-0.5 text-[11px] line-clamp-1"
                style={{ color: "var(--text-muted)" }}
              >
                {card.tagline}
              </span>
            </button>
          );
        })}
      </div>

      {filter === "all" && filteredCards.length > DEFAULT_VISIBLE_ALL && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-medium transition-colors hover:bg-[var(--bg-elevated)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3 w-3" />
                {isVi ? "Thu gọn" : "Show less"}
              </>
            ) : (
              <>
                <ChevronDown className="h-3 w-3" />
                {isVi ? `Xem thêm ${hiddenCount} gói` : `Show ${hiddenCount} more`}
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
