"use client";

import {
  FolderTree,
  Search,
  Tags,
  Highlighter,
  Sparkles,
  CalendarDays,
  Share2,
  LayoutDashboard,
  Archive,
  Command,
  PanelLeft,
  PanelRight,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";

export type VaultSidebarMode = "files" | "search" | "tags" | "highlights";

interface VaultRibbonProps {
  sidebarMode: VaultSidebarMode;
  sidebarOpen: boolean;
  inspectorOpen: boolean;
  synthesisActive?: boolean;
  onSelectSidebar: (mode: VaultSidebarMode) => void;
  onToggleSidebar: () => void;
  onToggleInspector: () => void;
  onOpenDailyNote: () => void;
  onOpenGraph: () => void;
  onOpenSynthesis: () => void;
  onCreateCanvas: () => void;
  onOpenQuickSwitcher: () => void;
  onOpenImportExport: () => void;
}

export function VaultRibbon({
  sidebarMode,
  sidebarOpen,
  inspectorOpen,
  synthesisActive = false,
  onSelectSidebar,
  onToggleSidebar,
  onToggleInspector,
  onOpenDailyNote,
  onOpenGraph,
  onOpenSynthesis,
  onCreateCanvas,
  onOpenQuickSwitcher,
  onOpenImportExport,
}: VaultRibbonProps) {
  const { t } = useApp();

  const sidebarItems: Array<{
    mode: VaultSidebarMode;
    icon: typeof FolderTree;
    label: string;
  }> = [
    { mode: "files", icon: FolderTree, label: t("vaultFiles") },
    { mode: "search", icon: Search, label: t("vaultSearch") },
    { mode: "tags", icon: Tags, label: t("vaultTags") },
    { mode: "highlights", icon: Highlighter, label: t("vaultHighlights") },
  ];

  const actionItems = [
    { icon: Command, label: t("vaultQuickSwitcher"), run: onOpenQuickSwitcher, active: false },
    { icon: CalendarDays, label: t("vaultDailyNote"), run: onOpenDailyNote, active: false },
    { icon: Share2, label: t("vaultGraph"), run: onOpenGraph, active: false },
    { icon: Sparkles, label: t("vaultCrossDoc"), run: onOpenSynthesis, active: synthesisActive },
    { icon: LayoutDashboard, label: t("vaultNewCanvas"), run: onCreateCanvas, active: false },
    { icon: Archive, label: t("vaultImportExport"), run: onOpenImportExport, active: false },
  ];

  return (
    <aside
      className="flex w-11 shrink-0 flex-col items-center justify-between overflow-y-auto border-r py-2"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-col items-center gap-1">
        {sidebarItems.map((item) => {
          const Icon = item.icon;
          const active = sidebarOpen && sidebarMode === item.mode;
          return (
            <button
              key={item.mode}
              type="button"
              onClick={() => onSelectSidebar(item.mode)}
              className="flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-secondary)",
              }}
              title={item.label}
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}

        <div
          className="my-1.5 h-px w-5"
          style={{ backgroundColor: "var(--border-strong)" }}
        />

        {actionItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={item.run}
              className="flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
              style={{
                backgroundColor: item.active ? "var(--accent-soft)" : "transparent",
                color: item.active ? "var(--accent)" : "var(--text-secondary)",
              }}
              title={item.label}
            >
              <Icon className="h-4 w-4" />
            </button>
          );
        })}
      </div>

      <div className="flex flex-col items-center gap-1">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer transition-colors"
          style={{
            backgroundColor: sidebarOpen ? "var(--bg-hover)" : "transparent",
            color: "var(--text-secondary)",
          }}
          title={t("vaultSidebarLabel")}
          aria-expanded={sidebarOpen}
        >
          <PanelLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onToggleInspector}
          className="flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer transition-colors"
          style={{
            backgroundColor: inspectorOpen ? "var(--bg-hover)" : "transparent",
            color: "var(--text-secondary)",
          }}
          title={t("vaultInspectorLabel")}
          aria-expanded={inspectorOpen}
        >
          <PanelRight className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
}
