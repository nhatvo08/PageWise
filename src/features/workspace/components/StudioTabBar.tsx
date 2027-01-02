"use client";

import { useApp } from "@/components/providers/AppProvider";
import type { StudioTab } from "@/contracts";
import { STUDIO_TABS, warmStudioTab } from "../tab-registry";

interface StudioTabBarProps {
  activeTab: StudioTab;
  setActiveTab: (tab: StudioTab) => void;
  notesCount: number;
  weakSpotCount: number;
}

export function StudioTabBar({
  activeTab,
  setActiveTab,
  notesCount,
  weakSpotCount,
}: StudioTabBarProps) {
  const { t } = useApp();

  const getTabBadge = (key: string): number | undefined => {
    if (key === "notes") return notesCount || undefined;
    if (key === "coach") return weakSpotCount > 0 ? weakSpotCount : undefined;
    return undefined;
  };

  return (
    <div
      className="flex items-center gap-0.5 border-b px-1 py-1 shrink-0"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="grid flex-1 min-w-0 grid-cols-3 @[520px]:grid-cols-6 gap-0.5">
        {STUDIO_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          const badge = getTabBadge(tab.key);
          return (
            <button
              key={tab.key}
              type="button"
              aria-label={t(tab.labelKey)}
              title={t(tab.labelKey)}
              aria-pressed={active}
              onPointerEnter={() => warmStudioTab(tab.key)}
              onFocus={() => warmStudioTab(tab.key)}
              onClick={() => setActiveTab(tab.key)}
              className="flex min-w-0 items-center justify-center gap-1 rounded-lg px-0.5 py-2 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">
                {t(
                  tab.key === "mindmap"
                    ? "shortMap"
                    : tab.key === "coach"
                      ? "shortCoach"
                      : tab.key === "chat"
                        ? "shortChat"
                        : tab.key === "flashcards"
                          ? "navFlashcards"
                          : tab.labelKey
                )}
              </span>
              {badge !== undefined && (
                <span
                  className="rounded-full px-1.5 text-[10px] font-bold"
                  style={{
                    backgroundColor: "var(--bg-secondary)",
                    color: "var(--text-primary)",
                  }}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
