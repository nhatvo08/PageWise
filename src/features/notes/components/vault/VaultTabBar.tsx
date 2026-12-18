"use client";

import {
  ArrowLeft,
  ArrowRight,
  Columns2,
  FileText,
  Share2,
  Sparkles,
  LayoutDashboard,
  Plus,
  X,
} from "lucide-react";
import type { VaultTab } from "../../hooks/useVaultState";

interface VaultTabBarProps {
  tabs: VaultTab[];
  activeTabKey: string | null;
  splitTabKey?: string | null;
  canGoBack: boolean;
  canGoForward: boolean;
  onSelectTab: (key: string) => void;
  onSplitTab?: (key: string) => void;
  onCloseTab: (key: string) => void;
  onNewNote: () => void;
  onBack: () => void;
  onForward: () => void;
}

export function VaultTabBar({
  tabs,
  activeTabKey,
  splitTabKey,
  canGoBack,
  canGoForward,
  onSelectTab,
  onSplitTab,
  onCloseTab,
  onNewNote,
  onBack,
  onForward,
}: VaultTabBarProps) {
  return (
    <div
      className="flex h-9 items-center gap-1 border-b px-1.5 shrink-0 overflow-hidden"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-0.5 pr-1 shrink-0">
        <button
          type="button"
          disabled={!canGoBack}
          onClick={onBack}
          className="rounded p-1 cursor-pointer disabled:opacity-30 hover:bg-[var(--bg-hover)]"
          style={{ color: "var(--text-secondary)" }}
          title="Back (Alt+Left)"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={!canGoForward}
          onClick={onForward}
          className="rounded p-1 cursor-pointer disabled:opacity-30 hover:bg-[var(--bg-hover)]"
          style={{ color: "var(--text-secondary)" }}
          title="Forward (Alt+Right)"
        >
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex items-center gap-1 min-w-0 flex-1 overflow-x-auto">
        {tabs.map((tab) => {
          const active = tab.key === activeTabKey;
          const isSplit = tab.key === splitTabKey;
          const Icon =
            tab.kind === "graph"
              ? Share2
              : tab.kind === "canvas"
                ? LayoutDashboard
                : tab.kind === "synthesis"
                  ? Sparkles
                  : FileText;
          return (
            <div
              key={tab.key}
              onClick={(e) => {
                if (e.altKey && onSplitTab) {
                  e.preventDefault();
                  onSplitTab(tab.key);
                } else {
                  onSelectTab(tab.key);
                }
              }}
              title={
                onSplitTab
                  ? `${tab.title} (Alt+Click: Split)`
                  : tab.title
              }
              className="group flex max-w-[200px] shrink-0 items-center gap-1.5 rounded-t-lg border border-b-0 px-2.5 py-1 text-xs cursor-pointer transition-colors"
              style={{
                backgroundColor: active
                  ? "var(--bg-primary)"
                  : isSplit
                    ? "var(--accent-soft)"
                    : "transparent",
                borderColor: active ? "var(--border-subtle)" : "transparent",
                color: active
                  ? "var(--text-primary)"
                  : isSplit
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                fontWeight: active || isSplit ? 600 : 400,
              }}
            >
              <Icon
                className="h-3 w-3 shrink-0"
                style={{ color: active || isSplit ? "var(--accent)" : undefined }}
              />
              <span className="truncate">{tab.title}</span>
              {onSplitTab && !isSplit && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSplitTab(tab.key);
                  }}
                  aria-label={`Split ${tab.title}`}
                  title="Split right (Alt+Click)"
                  className="hidden group-hover:inline-flex rounded p-0.5 opacity-60 hover:opacity-100 hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <Columns2 className="h-3 w-3" />
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tab.key);
                }}
                aria-label={`Close ${tab.title}`}
                title={`Close ${tab.title}`}
                className="rounded p-0.5 opacity-50 hover:opacity-100 hover:bg-[var(--bg-hover)] cursor-pointer"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={onNewNote}
          className="rounded-md p-1 hover:bg-[var(--bg-hover)] cursor-pointer shrink-0"
          style={{ color: "var(--text-secondary)" }}
          title="New Note"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
