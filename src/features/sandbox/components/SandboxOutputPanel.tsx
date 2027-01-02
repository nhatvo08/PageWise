"use client";

import React from "react";
import {
  Braces,
  Bug,
  Database,
  Globe,
  History,
  Image as ImageIcon,
  MessageSquarePlus,
  Package,
  ShieldAlert,
  Sparkles,
  Terminal,
  Trash2,
} from "lucide-react";
import { translations } from "@/lib/i18n/translations";
import type {
  KernelVariableInfo,
  PythonDebugPausedState,
  PythonEnvDescriptor,
  PythonPackageInfo,
} from "../ide-schemas";
import type {
  SandboxCapabilitiesStatus,
  SandboxFileEntry,
  SandboxImageOutput,
  SandboxRunRecord,
  SandboxSnapshotItem,
  SandboxSqlSchemaTable,
  SandboxSqlTableResult,
} from "../schemas";
import type { SandboxConsoleEntry, SandboxOutputTab } from "../hooks/useSandboxWorkspace";
import type { PyodideKernelStage } from "../runtimes/pyodide-kernel";
import { SandboxConsoleTab } from "./SandboxConsoleTab";
import { SandboxDebuggerPanel } from "./SandboxDebuggerPanel";
import { SandboxHistoryTab, SandboxLocalTerminalTab } from "./SandboxHistoryTerminalPanels";
import { SandboxPackagesPanel } from "./SandboxPackagesPanel";
import { SandboxPreviewPanel } from "./SandboxPreviewPanel";
import { SandboxSqlPanel } from "./SandboxSqlPanel";
import { SandboxVariablesPanel } from "./SandboxVariablesPanel";

interface SandboxOutputPanelProps {
  sessionId: string;
  projectId?: string | null;
  locale: "vi" | "en";
  isDark: boolean;
  activeTab: SandboxOutputTab;
  onChangeTab: (tab: SandboxOutputTab) => void;
  capabilities: SandboxCapabilitiesStatus;
  strictOffline: boolean;
  canInterrupt: boolean;
  files: SandboxFileEntry[];
  fileContents: Record<string, string>;
  previewEntry: string | null;
  previewNonce: number;
  onSelectPreviewEntry: (path: string) => void;
  onRefreshPreview: () => void;
  consoleLogs: SandboxConsoleEntry[];
  richHtmlBlocks: string[];
  onClearConsole: () => void;
  onAppendLog: (level: SandboxConsoleEntry["level"], text: string, runtime?: string) => void;
  stdinPrompt: string | null;
  onInterruptKernel: () => void;
  onSubmitStdin: (value: string) => void;
  variables: KernelVariableInfo[];
  varsLoading: boolean;
  onRefreshVars: () => void;
  debugPaused: PythonDebugPausedState | null;
  breakpoints: Record<string, number[]>;
  onStartDebug: () => void;
  onDebugCommand: (cmd: "continue" | "next" | "step" | "return" | "stop") => void;
  onClearBreakpoints: () => void;
  onJumpToFileLine?: (file: string, line: number) => void;
  environments: PythonEnvDescriptor[];
  packages: PythonPackageInfo[];
  uvInfo: { available: boolean; version: string | null };
  envsLoading: boolean;
  pkgInstalling: boolean;
  pkgInstallLog: string;
  onRefreshEnvs: () => void;
  onSwitchEnv: (executable: string) => void;
  onCreateVenv: () => void;
  onInstallPackages: (specs: string[]) => void;
  onUninstallPackage: (name: string) => void;
  onInstallDevTools: () => void;
  onInstallRequirements: () => void;
  latestImages: SandboxImageOutput[];
  lastError: string | null;
  sqlSchema: SandboxSqlSchemaTable[];
  sqlQuery: string;
  sqlResults: SandboxSqlTableResult[];
  onChangeSql: (sql: string) => void;
  onRunSql: (sql: string) => void;
  onRunRepl: (kind: "python" | "javascript", code: string) => void;
  onRunLocalCommand: (cmd: string) => void;
  runs: SandboxRunRecord[];
  snapshots: SandboxSnapshotItem[];
  onRestoreSnapshot: (snapshotId: string) => void;
  onClearRuns: () => void;
  running: boolean;
  kernelStage?: PyodideKernelStage;
  kernelStageDetail?: string;
  onAskAiFixError?: (errorMessage: string) => void;
  onSendOutputToChat?: (summaryText: string) => void;
}

export const SandboxOutputPanel = React.memo(function SandboxOutputPanel(
  props: SandboxOutputPanelProps
) {
  const {
    sessionId, projectId, locale, isDark, activeTab, onChangeTab, capabilities, strictOffline,
    canInterrupt, files, fileContents, previewEntry, previewNonce, onSelectPreviewEntry,
    onRefreshPreview, consoleLogs, richHtmlBlocks, onClearConsole, onAppendLog, stdinPrompt,
    onInterruptKernel, onSubmitStdin, variables, varsLoading, onRefreshVars, debugPaused,
    breakpoints, onStartDebug, onDebugCommand, onClearBreakpoints, onJumpToFileLine,
    environments, packages, uvInfo, envsLoading, pkgInstalling, pkgInstallLog, onRefreshEnvs,
    onSwitchEnv, onCreateVenv, onInstallPackages, onUninstallPackage, onInstallDevTools,
    onInstallRequirements, latestImages, lastError, sqlSchema, sqlQuery, sqlResults, onChangeSql,
    onRunSql, onRunRepl, runs, snapshots, onRestoreSnapshot, onClearRuns, running, kernelStage,
    kernelStageDetail, onAskAiFixError, onSendOutputToChat,
  } = props;

  const t = translations[locale];
  const runningLabel =
    kernelStage === "loading_runtime"
      ? t.sandboxStageLoadingRuntime
      : kernelStage === "loading_packages"
        ? `${t.sandboxStageLoadingPackages}${kernelStageDetail && kernelStageDetail !== "imports" ? ` (${kernelStageDetail})` : ""}`
        : kernelStage === "executing"
          ? t.sandboxStageExecuting
          : t.sandboxRunning;

  const totalBps = Object.values(breakpoints).reduce((sum, list) => sum + list.length, 0);
  const hasRequirementsFile = files.some((f) => f.relativePath.toLowerCase() === "requirements.txt");

  const tabs: Array<{
    id: SandboxOutputTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: "console", label: t.sandboxTabConsole, icon: Terminal, badge: consoleLogs.length || undefined },
    { id: "variables", label: t.sandboxTabVariables, icon: Braces, badge: variables.length || undefined },
    { id: "debugger", label: t.sandboxTabDebugger, icon: Bug, badge: debugPaused ? 1 : totalBps || undefined },
    { id: "packages", label: t.sandboxTabPackages, icon: Package, badge: packages.length || undefined },
    { id: "terminal", label: t.sandboxTabLocal, icon: ShieldAlert },
    { id: "charts", label: t.sandboxTabCharts, icon: ImageIcon, badge: latestImages.length || undefined },
    { id: "preview", label: t.sandboxTabPreview, icon: Globe },
    { id: "sql", label: "SQL", icon: Database, badge: sqlSchema.length || undefined },
    { id: "history", label: t.sandboxTabHistory, icon: History, badge: snapshots.length || undefined },
  ];

  return (
    <div
      className="@container flex h-full flex-col border-t min-h-0"
      style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
    >
      <div
        className="flex items-center justify-between gap-1 border-b px-1 py-1 shrink-0"
        style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex min-w-0 items-center gap-0.5 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-label={tab.label}
                aria-pressed={active}
                title={tab.label}
                onClick={() => onChangeTab(tab.id)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className={active ? "hidden @[390px]:inline" : "hidden @[1050px]:inline"}>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    className={`rounded-full px-1.5 text-[9.5px] font-semibold ${active ? "" : "hidden @[700px]:inline"}`}
                    style={{ backgroundColor: "var(--bg-secondary)", color: "var(--text-muted)" }}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {lastError && onAskAiFixError && (
            <button
              type="button"
              title={t.sandboxAskAiFix}
              onClick={() => onAskAiFixError(lastError)}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer"
              style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
            >
              <Sparkles className="h-3 w-3" />
              <span className="hidden @[660px]:inline">{t.sandboxAskAiFix}</span>
            </button>
          )}
          {consoleLogs.length > 0 && onSendOutputToChat && (
            <button
              type="button"
              onClick={() => onSendOutputToChat(consoleLogs.slice(-15).map((l) => l.text).join("\n"))}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] cursor-pointer hover:bg-[var(--bg-secondary)]"
              style={{ color: "var(--text-secondary)" }}
              title={t.sandboxInsertToChat}
            >
              <MessageSquarePlus className="h-3 w-3" />
            </button>
          )}
          {activeTab === "console" && consoleLogs.length > 0 && (
            <button
              type="button"
              onClick={onClearConsole}
              className="rounded-md p-1 cursor-pointer hover:bg-[var(--bg-secondary)]"
              style={{ color: "var(--text-muted)" }}
              title={t.sandboxClearConsole}
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden">
        {activeTab === "console" && (
          <SandboxConsoleTab
            locale={locale}
            consoleLogs={consoleLogs}
            richHtmlBlocks={richHtmlBlocks}
            running={running}
            runningLabel={runningLabel}
            canInterrupt={canInterrupt}
            stdinPrompt={stdinPrompt}
            onInterrupt={onInterruptKernel}
            onSubmitStdin={onSubmitStdin}
            onAppendLog={onAppendLog}
            onRunRepl={onRunRepl}
          />
        )}

        {activeTab === "variables" && (
          <SandboxVariablesPanel
            sessionId={sessionId}
            projectId={projectId}
            locale={locale}
            variables={variables}
            loading={varsLoading}
            onRefresh={onRefreshVars}
          />
        )}

        {activeTab === "debugger" && (
          <SandboxDebuggerPanel
            locale={locale}
            pausedState={debugPaused}
            breakpoints={breakpoints}
            running={running}
            onStartDebug={onStartDebug}
            onDebugCommand={onDebugCommand}
            onClearBreakpoints={onClearBreakpoints}
            onJumpToFileLine={onJumpToFileLine}
          />
        )}

        {activeTab === "packages" && (
          <SandboxPackagesPanel
            locale={locale}
            environments={environments}
            packages={packages}
            uvInfo={uvInfo}
            loading={envsLoading}
            installing={pkgInstalling}
            installLog={pkgInstallLog}
            hasRequirementsFile={hasRequirementsFile}
            onRefresh={onRefreshEnvs}
            onSwitchEnv={onSwitchEnv}
            onCreateVenv={onCreateVenv}
            onInstallPackages={onInstallPackages}
            onUninstallPackage={onUninstallPackage}
            onInstallDevTools={onInstallDevTools}
            onInstallRequirements={onInstallRequirements}
          />
        )}

        {activeTab === "preview" && (
          <SandboxPreviewPanel
            sessionId={sessionId}
            locale={locale}
            isDark={isDark}
            strictOffline={strictOffline}
            files={files}
            fileContents={fileContents}
            entryFile={previewEntry}
            previewNonce={previewNonce}
            onSelectEntry={onSelectPreviewEntry}
            onRefresh={onRefreshPreview}
            onPreviewLog={(lvl, msg) => onAppendLog(lvl, msg, "preview")}
            onAskAiFixError={onAskAiFixError}
          />
        )}

        {activeTab === "charts" && (
          <div className="h-full overflow-y-auto pw-chat-scroll-subtle p-3 space-y-3">
            {latestImages.length === 0 ? (
              <div className="py-8 text-center text-xs" style={{ color: "var(--text-muted)" }}>
                {t.sandboxChartsEmpty}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3">
                {latestImages.map((img, i) => (
                  <div
                    key={`${img.name}-${i}`}
                    className="rounded-xl border overflow-hidden bg-white p-2"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <img src={img.dataUrl} alt={img.name} className="max-w-full mx-auto" />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === "sql" && (
          <SandboxSqlPanel
            locale={locale}
            schema={sqlSchema}
            sqlQuery={sqlQuery}
            results={sqlResults}
            running={running}
            onChangeSql={onChangeSql}
            onRunSql={onRunSql}
          />
        )}

        {activeTab === "terminal" && (
          <SandboxLocalTerminalTab
            sessionId={sessionId}
            projectId={projectId}
            locale={locale}
            capabilities={capabilities}
          />
        )}

        {activeTab === "history" && (
          <SandboxHistoryTab
            locale={locale}
            snapshots={snapshots}
            runs={runs}
            onRestoreSnapshot={onRestoreSnapshot}
            onClearRuns={onClearRuns}
          />
        )}
      </div>
    </div>
  );
});
