"use client";

import { GraduationCap, LayoutGrid } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { cn } from "@/lib/utils";

interface WorkspaceModeSwitchProps {
  variant?: "pill" | "drawer";
}

export function WorkspaceModeSwitch({
  variant = "pill",
}: WorkspaceModeSwitchProps) {
  const { workspaceMode, setWorkspaceMode, t } = useApp();

  if (variant === "drawer") {
    return (
      <div
        role="group"
        aria-label={t("wsModeSwitchLabel")}
        className="grid grid-cols-2 gap-1 rounded-xl border p-1"
        style={{
          backgroundColor: "var(--bg-secondary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <button
          type="button"
          aria-pressed={workspaceMode === "study"}
          onClick={() => setWorkspaceMode("study")}
          className="flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium cursor-pointer transition-colors"
          style={{
            backgroundColor:
              workspaceMode === "study" ? "var(--bg-elevated)" : "transparent",
            color:
              workspaceMode === "study"
                ? "var(--accent)"
                : "var(--text-secondary)",
          }}
        >
          <GraduationCap className="h-3.5 w-3.5" />
          <span>{t("wsModeStudy")}</span>
        </button>
        <button
          type="button"
          aria-pressed={workspaceMode === "workspace"}
          onClick={() => setWorkspaceMode("workspace")}
          className="flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium cursor-pointer transition-colors"
          style={{
            backgroundColor:
              workspaceMode === "workspace"
                ? "var(--bg-elevated)"
                : "transparent",
            color:
              workspaceMode === "workspace"
                ? "var(--accent)"
                : "var(--text-secondary)",
          }}
        >
          <LayoutGrid className="h-3.5 w-3.5" />
          <span>{t("wsModeWorkspace")}</span>
        </button>
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label={t("wsModeSwitchLabel")}
      className="hidden md:inline-flex items-center rounded-full border p-0.5 text-[11px] font-medium"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <button
        type="button"
        data-workspace-mode="study"
        aria-pressed={workspaceMode === "study"}
        onClick={() => setWorkspaceMode("study")}
        title={t("wsModeStudyDesc")}
        className={cn(
          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-all cursor-pointer whitespace-nowrap",
          workspaceMode === "study"
            ? "bg-bg-elevated text-accent shadow-xs ring-1 ring-border-subtle"
            : "text-text-secondary hover:text-text-primary"
        )}
      >
        <GraduationCap className="h-3 w-3 shrink-0" />
        <span>{t("wsModeStudy")}</span>
      </button>
      <button
        type="button"
        data-workspace-mode="workspace"
        aria-pressed={workspaceMode === "workspace"}
        onClick={() => setWorkspaceMode("workspace")}
        title={t("wsModeWorkspaceDesc")}
        className={cn(
          "inline-flex items-center gap-1 rounded-full px-2.5 py-1 transition-all cursor-pointer whitespace-nowrap",
          workspaceMode === "workspace"
            ? "bg-bg-elevated text-accent shadow-xs ring-1 ring-border-subtle"
            : "text-text-secondary hover:text-text-primary"
        )}
      >
        <LayoutGrid className="h-3 w-3 shrink-0" />
        <span>{t("wsModeWorkspace")}</span>
      </button>
    </div>
  );
}
