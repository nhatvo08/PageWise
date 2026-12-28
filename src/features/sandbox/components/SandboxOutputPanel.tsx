"use client";

import React, { useState } from "react";
import {
  Database,
  Globe,
  History,
  Image as ImageIcon,
  Loader2,
  MessageSquarePlus,
  Send,
  ShieldAlert,
  Sparkles,
  Terminal,
  Trash2,
} from "lucide-react";
import { translations } from "@/lib/i18n/translations";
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
import { SandboxPreviewPanel } from "./SandboxPreviewPanel";
import { SandboxSqlPanel } from "./SandboxSqlPanel";
import {
  SandboxHistoryTab,
  SandboxLocalTerminalTab,
} from "./SandboxHistoryTerminalPanels";

interface SandboxOutputPanelProps {
  sessionId: string;
  locale: "vi" | "en";
  isDark: boolean;
  activeTab: SandboxOutputTab;
  onChangeTab: (tab: SandboxOutputTab) => void;
  capabilities: SandboxCapabilitiesStatus;
  strictOffline: boolean;
  files: SandboxFileEntry[];
  fileContents: Record<string, string>;
  previewEntry: string | null;
  previewNonce: number;
  onSelectPreviewEntry: (path: string) => void;
  onRefreshPreview: () => void;
  consoleLogs: SandboxConsoleEntry[];
  onClearConsole: () => void;
  onAppendLog: (level: SandboxConsoleEntry["level"], text: string, runtime?: string) => void;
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
    sessionId, locale, isDark, activeTab, onChangeTab, capabilities, strictOffline,
    files, fileContents, previewEntry, previewNonce, onSelectPreviewEntry, onRefreshPreview,
    consoleLogs, onClearConsole, onAppendLog, latestImages, lastError, sqlSchema, sqlQuery,
    sqlResults, onChangeSql, onRunSql, onRunRepl, onRunLocalCommand, runs, snapshots,
    onRestoreSnapshot, onClearRuns, running, kernelStage, kernelStageDetail, onAskAiFixError, onSendOutputToChat,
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
  const [replLang, setReplLang] = useState<"python" | "javascript">("python");
  const [replInput, setReplInput] = useState("");

  const tabs: Array<{ id: SandboxOutputTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: "console", label: t.sandboxTabConsole, icon: Terminal, badge: consoleLogs.length || undefined },
    { id: "preview", label: t.sandboxTabPreview, icon: Globe },
    { id: "charts", label: t.sandboxTabCharts, icon: ImageIcon, badge: latestImages.length || undefined },
    { id: "sql", label: "SQL", icon: Database, badge: sqlSchema.length || undefined },
    { id: "terminal", label: t.sandboxTabLocal, icon: ShieldAlert },
    { id: "history", label: t.sandboxTabHistory, icon: History, badge: snapshots.length || undefined },
  ];

  const handleSubmitRepl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replInput.trim() || running) return;
    onAppendLog("info", `${replLang === "python" ? ">>>" : ">"} ${replInput}`, replLang);
    onRunRepl(replLang, replInput);
    setReplInput("");
  };

  return (
    <div
      className="flex h-full flex-col border-t min-h-0"
      style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
    >
      <div
        className="flex items-center justify-between gap-2 border-b px-2 py-1 shrink-0 overflow-x-auto"
        style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-subtle)" }}
      >
        <div className="flex items-center gap-0.5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeTab(tab.id)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                <Icon className="h-3 w-3" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    className="rounded-full px-1.5 text-[9.5px] font-semibold"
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
              onClick={() => onAskAiFixError(lastError)}
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer"
              style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
            >
              <Sparkles className="h-3 w-3" />
              <span>{t.sandboxAskAiFix}</span>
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
          <div className="flex h-full flex-col">
            <div className="flex-1 overflow-y-auto pw-chat-scroll-subtle p-2.5 font-mono text-[12px] space-y-1">
              {consoleLogs.length === 0 ? (
                <div className="text-[11.5px] py-4 text-center" style={{ color: "var(--text-muted)" }}>
                  {t.sandboxConsoleEmpty}
                </div>
              ) : (
                consoleLogs.map((entry) => (
                  <pre
                    key={entry.id}
                    className="m-0 whitespace-pre-wrap break-words leading-relaxed"
                    style={{
                      color:
                        entry.level === "stderr"
                          ? "var(--danger)"
                          : entry.level === "info"
                            ? "var(--accent)"
                            : "var(--text-primary)",
                    }}
                  >
                    {entry.text}
                  </pre>
                ))
              )}
              {running && (
                <div className="flex items-center gap-1.5 text-[11px]" style={{ color: "var(--text-muted)" }}>
                  <Loader2 className="h-3 w-3 animate-spin text-[var(--accent)]" />
                  <span>{runningLabel}</span>
                </div>
              )}
            </div>

            <form
              onSubmit={handleSubmitRepl}
              className="flex items-center gap-1.5 border-t px-2 py-1.5"
              style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
            >
              <select
                value={replLang}
                onChange={(e) => setReplLang(e.target.value as "python" | "javascript")}
                aria-label="REPL language"
                className="rounded-md border px-1.5 py-1 font-mono text-[11px] outline-none"
                style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
              >
                <option value="python">py &gt;&gt;&gt;</option>
                <option value="javascript">js &gt;</option>
              </select>
              <input
                type="text"
                value={replInput}
                onChange={(e) => setReplInput(e.target.value)}
                placeholder={t.sandboxReplPlaceholder}
                className="flex-1 bg-transparent font-mono text-[12px] outline-none"
                style={{ color: "var(--text-primary)" }}
              />
              <button
                type="submit"
                disabled={running || !replInput.trim()}
                className="rounded-md p-1.5 cursor-pointer disabled:opacity-40"
                style={{ color: "var(--accent)" }}
                title="Run expression"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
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
            locale={locale}
            capabilities={capabilities}
            consoleLogs={consoleLogs}
            running={running}
            onRunLocalCommand={onRunLocalCommand}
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
