"use client";

import { CornerDownLeft } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { PaletteEntry } from "./CommandPalette";

interface CommandResultsProps {
  listRef: React.RefObject<HTMLDivElement | null>;
  grouped: { group: string; items: Array<{ entry: PaletteEntry; index: number; }>; }[];
  t: ReturnType<typeof useApp>["t"];
  selectedIndex: number;
  setSelectedIndex: React.Dispatch<React.SetStateAction<number>>;
}

export function CommandResults({ listRef, grouped, t, selectedIndex, setSelectedIndex }: CommandResultsProps) {
  return (
    <div
      ref={listRef}
      className="max-h-[56vh] overflow-y-auto p-2"
    >
      {grouped.length === 0 ? (
        <div
          className="py-10 text-center text-sm"
          style={{ color: "var(--text-muted)" }}
        >
          {t("navCommandEmpty")}
        </div>
      ) : (
        grouped.map((section) => (
          <div key={section.group} className="mb-2 last:mb-0">
            <div
              className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              {section.group}
            </div>
            <div className="space-y-0.5">
              {section.items.map(({ entry, index }) => {
                const active = index === selectedIndex;
                const Icon = entry.icon;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    data-cmd-index={index}
                    onMouseEnter={() => setSelectedIndex(index)}
                    onClick={entry.onSelect}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active
                        ? "var(--accent-soft)"
                        : "transparent",
                      color: active ? "var(--accent)" : "var(--text-primary)",
                    }}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border"
                        style={{
                          backgroundColor: active
                            ? "var(--bg-elevated)"
                            : "var(--bg-secondary)",
                          borderColor: "var(--border-subtle)",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        <Icon className="h-3.5 w-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-medium">
                          {entry.label}
                        </div>
                        {entry.subtitle && (
                          <div
                            className="truncate text-xs"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {entry.subtitle}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {entry.badge && (
                        <span
                          className="rounded-md border px-1.5 py-0.5 text-[10px] font-medium"
                          style={{
                            backgroundColor: "var(--bg-secondary)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          {entry.badge}
                        </span>
                      )}
                      {active && (
                        <CornerDownLeft className="h-3.5 w-3.5 opacity-70" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
