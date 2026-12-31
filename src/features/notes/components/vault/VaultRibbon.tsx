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
  Settings2,
  Trash2,
  FolderSync,
  Loader2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { VaultAutoSyncStatus } from "../../hooks/useVaultAutoSync";

export type VaultSidebarMode = "files" | "search" | "tags" | "highlights";

interface VaultRibbonProps {
  sidebarMode: VaultSidebarMode;
  sidebarOpen: boolean;
  inspectorOpen: boolean;
  synthesisActive?: boolean;
  trashCount?: number;
  syncStatus?: VaultAutoSyncStatus;
  syncConflictCount?: number;
  onSelectSidebar: (mode: VaultSidebarMode) => void;
  onToggleSidebar: () => void;
  onToggleInspector: () => void;
  onOpenDailyNote: () => void;
  onOpenGraph: () => void;
  onOpenSynthesis: () => void;
  onCreateCanvas: () => void;
  onOpenQuickSwitcher: () => void;
  onOpenImportExport: () => void;
  onOpenSettings: (tab?: "general" | "trash" | "sync" | "storage") => void;
}

export function VaultRibbon({
  sidebarMode,
  sidebarOpen,
  inspectorOpen,
  synthesisActive = false,
  trashCount = 0,
  syncStatus = "unconfigured",
  syncConflictCount = 0,
  onSelectSidebar,
  onToggleSidebar,
  onToggleInspector,
  onOpenDailyNote,
  onOpenGraph,
  onOpenSynthesis,
  onCreateCanvas,
  onOpenQuickSwitcher,
  onOpenImportExport,
  onOpenSettings,
}: VaultRibbonProps) {
  const { t, locale } = useApp();
  const isVi = locale === "vi";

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
          onClick={() => onOpenSettings("sync")}
          className="relative flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
          style={{
            color:
              syncConflictCount > 0
                ? "#d97706"
                : syncStatus === "synced"
                  ? "#16a34a"
                  : syncStatus === "error"
                    ? "var(--danger)"
                    : "var(--text-secondary)",
          }}
          title={
            syncConflictCount > 0
              ? isVi
                ? `Đồng bộ Local (${syncConflictCount} xung đột)`
                : `Local Sync (${syncConflictCount} conflicts)`
              : isVi
                ? "Đồng bộ thư mục Local"
                : "Local Folder Sync"
          }
          aria-label={isVi ? "Đồng bộ thư mục Local" : "Local Folder Sync"}
        >
          {syncStatus === "syncing" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <FolderSync className="h-4 w-4" />
          )}
          {syncConflictCount > 0 && (
            <span
              className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full px-0.5 text-[9px] font-bold text-white"
              style={{ backgroundColor: "#d97706" }}
            >
              {syncConflictCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onOpenSettings("trash")}
          className="relative flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
          style={{ color: "var(--text-secondary)" }}
          title={
            isVi
              ? `Thùng rác Ghi chú (${trashCount})`
              : `Notes Trash (${trashCount})`
          }
          aria-label={isVi ? "Thùng rác Ghi chú" : "Notes Trash"}
        >
          <Trash2 className="h-4 w-4" />
          {trashCount > 0 && (
            <span
              className="absolute -right-0.5 -top-0.5 flex h-3.5 min-w-[14px] items-center justify-center rounded-full px-0.5 text-[9px] font-bold"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {trashCount > 99 ? "99+" : trashCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onOpenSettings("general")}
          className="flex h-8 w-8 items-center justify-center rounded-lg cursor-pointer transition-colors hover:bg-[var(--bg-hover)]"
          style={{ color: "var(--text-secondary)" }}
          title={isVi ? "Cài đặt Ghi chú" : "Notes Vault Settings"}
          aria-label={isVi ? "Cài đặt Ghi chú" : "Notes Vault Settings"}
        >
          <Settings2 className="h-4 w-4" />
        </button>

        <div
          className="my-1 h-px w-5"
          style={{ backgroundColor: "var(--border-strong)" }}
        />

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
