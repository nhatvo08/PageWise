"use client";

import React, { useEffect, useRef, useState } from "react";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { ExpandedPreviewDialog } from "@/components/shared/ExpandedPreviewDialog";
import { translations } from "@/lib/i18n/translations";
import type { SandboxNotebookCell } from "../schemas";
import { useSandboxWorkspace } from "../hooks/useSandboxWorkspace";
import { subscribeOpenSandbox, type OpenSandboxDetail } from "../runtimes/sandbox-events";
import { SandboxCodeEditor } from "./SandboxCodeEditor";
import { SandboxEditorTabs } from "./SandboxEditorTabs";
import { SandboxFileExplorer } from "./SandboxFileExplorer";
import { SandboxNotebookView } from "./SandboxNotebookView";
import { SandboxOutputPanel } from "./SandboxOutputPanel";
import { SandboxQuickOpen } from "./SandboxQuickOpen";
import { SandboxStatusBar } from "./SandboxStatusBar";
import { SandboxEmptyState, SandboxIdeActionBar } from "./SandboxWorkbenchParts";
import { SandboxWorkbenchToolbar } from "./SandboxWorkbenchToolbar";

export interface SandboxWorkbenchProps {
  sessionId: string | null;
  projectId?: string | null;
  locale: "vi" | "en";
  isDark: boolean;
  ensureSession?: () => Promise<string | null | undefined>;
  onFilesMutated?: () => void;
  onAskAiPrompt?: (prompt: string) => void;
  onClose?: () => void;
  headerLeftExtra?: React.ReactNode;
  visible?: boolean;
  openRequest?: OpenSandboxDetail;
}

export const SandboxWorkbench = React.memo(function SandboxWorkbench(props: SandboxWorkbenchProps) {
  // A draft can acquire an ID during its first write. Keep that editor alive,
  // but never reuse a saved session's buffers, console or debugger for another.
  const [scope, setScope] = useState({ id: props.sessionId, key: 0 });
  if (scope.id !== props.sessionId) {
    setScope({ id: props.sessionId, key: scope.id ? scope.key + 1 : scope.key });
  }
  return <SessionWorkbench key={scope.key} {...props} />;
});

function SessionWorkbench({
  sessionId,
  projectId,
  locale,
  isDark,
  ensureSession,
  onFilesMutated,
  onAskAiPrompt,
  onClose,
  headerLeftExtra,
  visible = true,
  openRequest,
}: SandboxWorkbenchProps) {
  const t = translations[locale];
  const [explorerOpen, setExplorerOpen] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 });

  const sb = useSandboxWorkspace({
    sessionId,
    projectId,
    locale,
    ensureSession,
    onFilesMutated,
  });

  useEffect(() => {
    if (!visible) {
      setQuickOpen(false);
      setFullscreen(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "p") {
        e.preventDefault();
        setQuickOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [visible]);

  const [eventRequest, setEventRequest] = useState<OpenSandboxDetail>();
  const handled = useRef<OpenSandboxDetail | undefined>(undefined);
  useEffect(() => {
    if (openRequest) return;
    return subscribeOpenSandbox(setEventRequest);
  }, [openRequest]);
  const request = openRequest ?? eventRequest;
  useEffect(() => {
    if (!visible || !request || handled.current === request) return;
    if (request.sessionId && request.sessionId !== sessionId) return;
    handled.current = request;
    if (request.mode) sb.setMode(request.mode);
    if (request.outputTab) sb.setOutputTab(request.outputTab);
    if (request.entryFile) {
      void sb.selectFile(request.entryFile);
      sb.setPreviewEntry(request.entryFile);
      sb.setPreviewNonce((n) => n + 1);
    }
  }, [request, sb, sessionId, visible]);

  const showPackages = () => {
    sb.setOutputTab("packages");
    void sb.ide.refreshEnvs({ includePackages: true });
  };
  const available = sb.activePath && Object.hasOwn(sb.fileContents, sb.activePath);
  const reportFailure = () => sb.setLastError(t.sandboxActionError);

  const handleAskAiFixError = (errorText: string) => {
    if (!onAskAiPrompt) return;
    const fileNote = sb.activePath ? ` (${sb.activePath})` : "";
    const prompt =
      locale === "vi"
        ? `Sandbox${fileNote} gặp lỗi sau. Hãy đọc tệp trong Sandbox, tìm nguyên nhân và sửa trực tiếp giúp tôi:\n\`\`\`\n${errorText.slice(0, 2000)}\n\`\`\``
        : `The Sandbox${fileNote} hit the following error. Please inspect the workspace file, diagnose the root cause, and fix it directly:\n\`\`\`\n${errorText.slice(0, 2000)}\n\`\`\``;
    onAskAiPrompt(prompt);
  };

  const handleAskAiAboutFile = () => {
    if (!onAskAiPrompt || !sb.activePath) return;
    const prompt =
      locale === "vi"
        ? `Hãy đọc tệp \`${sb.activePath}\` trong Sandbox Workspace, giải thích ngắn gọn và gợi ý cải tiến (hoặc chạy thử kiểm chứng).`
        : `Please read \`${sb.activePath}\` in the Sandbox Workspace, explain it concisely, and suggest improvements or run verification.`;
    onAskAiPrompt(prompt);
  };

  const handleAskAiAboutCell = (cell: SandboxNotebookCell) => {
    if (!onAskAiPrompt) return;
    const errPart = cell.stderr ? `\n\nError:\n\`\`\`\n${cell.stderr.slice(0, 1200)}\n\`\`\`` : "";
    const prompt =
      locale === "vi"
        ? `Hãy phân tích và cải thiện (hoặc sửa lỗi) cell Notebook (${cell.kind}) sau:\n\`\`\`${cell.kind}\n${cell.source.slice(0, 2500)}\n\`\`\`${errPart}`
        : `Please analyze and improve (or debug) this Notebook (${cell.kind}) cell:\n\`\`\`${cell.kind}\n${cell.source.slice(0, 2500)}\n\`\`\`${errPart}`;
    onAskAiPrompt(prompt);
  };

  const handleSendOutputToChat = (summaryText: string) => {
    if (!onAskAiPrompt) return;
    const prompt =
      locale === "vi"
        ? `Đây là kết quả đầu ra mới nhất từ Sandbox:\n\`\`\`\n${summaryText.slice(0, 2500)}\n\`\`\`\nHãy phân tích kết quả này giúp tôi.`
        : `Here is the latest Sandbox execution output:\n\`\`\`\n${summaryText.slice(0, 2500)}\n\`\`\`\nPlease analyze these results.`;
    onAskAiPrompt(prompt);
  };

  const isDirty = Boolean(sb.activePath && sb.dirtyPaths.has(sb.activePath));
  const isPythonActive = Boolean(sb.activePath?.toLowerCase().endsWith(".py"));
  const activeBreakpoints = sb.activePath ? sb.ide.breakpoints[sb.activePath] : undefined;
  const activeDebugLine =
    sb.ide.debugPaused && sb.activePath && sb.ide.debugPaused.file === sb.activePath
      ? sb.ide.debugPaused.line
      : null;

  const content = (
    <div
      className="@container flex h-full w-full flex-col overflow-hidden border-l"
      style={{ backgroundColor: "var(--bg-primary)", borderColor: "var(--border-subtle)" }}
    >
      <SandboxWorkbenchToolbar
        sessionId={sessionId}
        projectId={projectId}
        locale={locale}
        mode={sb.mode}
        onChangeMode={(mode) => {
          sb.setMode(mode);
          if (mode === "notebook" && !sessionId) void ensureSession?.().catch(reportFailure);
        }}
        capabilities={sb.capabilities}
        pythonEngine={sb.pythonEngine}
        onChangePythonEngine={sb.setPythonEngine}
        environments={sb.ide.environments}
        onSwitchEnvironment={(exe) => void sb.ide.switchInterpreter(exe).catch(reportFailure)}
        strictOffline={sb.strictOffline}
        onToggleStrictOffline={() => sb.setStrictOffline((v) => !v)}
        hasFiles={sb.files.length > 0}
        fullscreen={fullscreen}
        onToggleFullscreen={() => setFullscreen((v) => !v)}
        onApplyTemplate={(id) => void sb.applyTemplate(id).catch(reportFailure)}
        onClose={onClose}
        headerLeftExtra={headerLeftExtra}
      />

      {sb.lastError && (
        <div role="alert" className="flex items-center gap-2 px-3 py-1 text-xs text-[var(--danger)]">
          <span className="flex-1 truncate" title={sb.lastError}>{sb.lastError}</span>
          {sb.lastError === t.sandboxLoadError && (
            <button type="button" onClick={() => { sb.setLastError(null); void sb.refreshAll(); }}>
              {t.chatMissionRefresh}
            </button>
          )}
          <button type="button" aria-label={t.sandboxClose} onClick={() => sb.setLastError(null)}>×</button>
        </div>
      )}
      <div className="flex-1 min-h-0 overflow-hidden">
        {sb.mode === "notebook" && sb.ide.stdinPrompt === null ? (
          <SandboxNotebookView
            locale={locale}
            cells={sb.notebookCells}
            running={sb.running}
            onChangeCells={sb.persistNotebookCells}
            onRunCell={sb.runNotebookCell}
            onAddCell={sb.addNotebookCell}
            onResetKernels={sb.resetKernels}
            onAskAiAboutCell={onAskAiPrompt ? handleAskAiAboutCell : undefined}
          />
        ) : (
          <PanelGroup direction="horizontal" autoSaveId="pw-sandbox-h-split">
            {explorerOpen && (
              <>
                <Panel defaultSize={20} minSize={12} maxSize={38}>
                  <SandboxFileExplorer
                    files={sb.files}
                    activePath={sb.activePath}
                    dirtyPaths={sb.dirtyPaths}
                    locale={locale}
                    onSelectFile={(p) => void sb.selectFile(p)}
                    onCreateFile={(p) => void sb.createFile(p).catch(reportFailure)}
                    onRenameFile={(oldP, newP) => void sb.renameFile(oldP, newP).catch(reportFailure)}
                    onDeleteFile={(p) => void sb.deleteFile(p).catch(reportFailure)}
                    onCreateSnapshot={() => void sb.createSnapshot().catch(reportFailure)}
                  />
                </Panel>
                <PanelResizeHandle className="w-1 cursor-col-resize bg-transparent hover:bg-[var(--accent)]/40 transition-colors" />
              </>
            )}

            <Panel defaultSize={explorerOpen ? 80 : 100} minSize={40}>
              <div className="flex h-full min-w-0 flex-col">
                <SandboxIdeActionBar
                  t={t}
                  explorerOpen={explorerOpen}
                  activePath={available ? sb.activePath : null}
                  isPythonActive={isPythonActive}
                  localPythonReady={sb.localPythonReady}
                  isDirty={isDirty}
                  running={sb.running}
                  canAskAi={Boolean(onAskAiPrompt)}
                  onToggleExplorer={() => setExplorerOpen((v) => !v)}
                  onOpenQuickOpen={() => setQuickOpen(true)}
                  onAskAiAboutFile={handleAskAiAboutFile}
                  onSaveFile={() => void sb.saveFile(sb.activePath!)}
                  onFormatFile={() => void sb.formatActiveFile(true)}
                  onResetKernels={sb.resetKernels}
                  onInterrupt={sb.stopExecution}
                  onRunActiveFile={() => void sb.runActiveFile("warm")}
                  onRunClean={() => void sb.runActiveFile("clean")}
                  onDebugActiveFile={() => void sb.runActiveFile("debug")}
                />

                <SandboxEditorTabs
                  openTabs={sb.openTabs}
                  activePath={sb.activePath}
                  dirtyPaths={sb.dirtyPaths}
                  onSelectTab={(p) => void sb.selectFile(p)}
                  onCloseTab={sb.closeTab}
                />

                <div className="flex-1 min-h-0">
                  <PanelGroup direction="vertical" autoSaveId="pw-sandbox-v-split">
                    <Panel defaultSize={56} minSize={22}>
                      <div className="h-full w-full overflow-hidden">
                        {sb.activePath && !available ? (
                          <div className="p-4 text-xs text-[var(--text-muted)]" role="status">
                            {sb.loading ? "…" : t.sandboxReadOnlyFile}
                          </div>
                        ) : sb.activePath ? (
                          <SandboxCodeEditor
                            value={sb.activeContent}
                            filePath={sb.activePath}
                            sessionId={sessionId}
                            projectId={projectId}
                            pythonLspEnabled={sb.localPythonReady}
                            breakpoints={activeBreakpoints}
                            activeDebugLine={activeDebugLine}
                            isDark={isDark}
                            onChange={(val) => sb.editFileContent(sb.activePath!, val)}
                            onRunShortcut={() => void sb.runActiveFile("warm")}
                            onRunSelectionOrCell={(snippet) =>
                              void sb.executeCodeSnippet({
                                kind: "python",
                                code: snippet,
                                entryFile: sb.activePath ?? undefined,
                                pythonMode: "cell",
                              })
                            }
                            onSaveShortcut={() => void sb.saveFile(sb.activePath!)}
                            onFormatShortcut={() => void sb.formatActiveFile(true)}
                            onToggleBreakpoint={(ln) => sb.ide.toggleBreakpoint(sb.activePath!, ln)}
                            onCursorChange={setCursorPos}
                          />
                        ) : (
                          <SandboxEmptyState
                            welcomeDesc={t.sandboxWelcomeDesc}
                            locale={locale}
                            onApplyTemplate={(id) => void sb.applyTemplate(id).catch(reportFailure)}
                          />
                        )}
                      </div>
                    </Panel>

                    <PanelResizeHandle className="h-1 cursor-row-resize bg-transparent hover:bg-[var(--accent)]/40 transition-colors" />

                    <Panel defaultSize={44} minSize={20}>
                      <SandboxOutputPanel
                        sessionId={sessionId ?? "draft"}
                        projectId={projectId}
                        locale={locale}
                        isDark={isDark}
                        activeTab={sb.outputTab}
                        onChangeTab={(tab) => {
                          if (tab === "packages") return showPackages();
                          sb.setOutputTab(tab);
                          if (tab === "terminal" && !sessionId) void ensureSession?.().catch(reportFailure);
                        }}
                        capabilities={sb.capabilities}
                        strictOffline={sb.strictOffline}
                        canInterrupt={Boolean(sb.stopExecution)}
                        files={sb.files}
                        fileContents={sb.fileContents}
                        previewEntry={sb.previewEntry}
                        previewNonce={sb.previewNonce}
                        onSelectPreviewEntry={sb.setPreviewEntry}
                        onRefreshPreview={() => sb.setPreviewNonce((n) => n + 1)}
                        consoleLogs={sb.consoleLogs}
                        richHtmlBlocks={sb.ide.richHtmlBlocks}
                        onClearConsole={() => {
                          sb.setConsoleLogs([]);
                          sb.ide.setRichHtmlBlocks([]);
                        }}
                        onAppendLog={sb.appendLog}
                        stdinPrompt={sb.ide.stdinPrompt}
                        onInterruptKernel={() => sb.stopExecution?.()}
                        onSubmitStdin={(val) => void sb.ide.submitStdin(val)}
                        variables={sb.ide.variables}
                        varsLoading={sb.ide.varsLoading}
                        onRefreshVars={() => void sb.ide.refreshStatsAndVars()}
                        debugPaused={sb.ide.debugPaused}
                        breakpoints={sb.ide.breakpoints}
                        onStartDebug={() => void sb.runActiveFile("debug")}
                        onDebugCommand={(cmd) => void sb.ide.sendDebugCmd(cmd)}
                        onClearBreakpoints={sb.ide.clearBreakpoints}
                        onJumpToFileLine={(file) => void sb.selectFile(file)}
                        environments={sb.ide.environments}
                        packages={sb.ide.packages}
                        uvInfo={sb.ide.uvInfo}
                        envsLoading={sb.ide.envsLoading}
                        pkgInstalling={sb.ide.pkgInstalling}
                        pkgInstallLog={sb.ide.pkgInstallLog}
                        onRefreshEnvs={() => void sb.ide.refreshEnvs({ includePackages: true, refresh: true })}
                        onSwitchEnv={(exe) => void sb.ide.switchInterpreter(exe).catch(reportFailure)}
                        onCreateVenv={() =>
                          sessionId && void sb.ide.runEnvStreamAction({ action: "create_venv", sessionId })
                        }
                        onInstallPackages={(specs) =>
                          sessionId &&
                          void sb.ide.runEnvStreamAction({
                            action: "install",
                            sessionId,
                            packages: specs,
                            executable: sb.ide.activeEnv?.executable,
                          })
                        }
                        onUninstallPackage={(name) =>
                          sessionId &&
                          void sb.ide.runEnvStreamAction({
                            action: "uninstall",
                            sessionId,
                            packages: [name],
                            executable: sb.ide.activeEnv?.executable,
                          })
                        }
                        onInstallDevTools={() =>
                          sessionId &&
                          void sb.ide.runEnvStreamAction({
                            action: "install_dev_tools",
                            sessionId,
                            executable: sb.ide.activeEnv?.executable,
                          })
                        }
                        onInstallRequirements={() =>
                          sessionId &&
                          void sb.ide.runEnvStreamAction({
                            action: "install_requirements",
                            sessionId,
                            projectId,
                            executable: sb.ide.activeEnv?.executable,
                          })
                        }
                        latestImages={sb.latestImages}
                        lastError={sb.lastError}
                        sqlSchema={sb.sqlSchema}
                        sqlQuery={sb.sqlQuery}
                        sqlResults={sb.sqlResults}
                        onChangeSql={sb.setSqlQuery}
                        onRunSql={(sql) => void sb.executeCodeSnippet({ kind: "sql", code: sql })}
                        onRunRepl={(kind, code) => void sb.executeCodeSnippet({ kind, code })}
                        onRunLocalCommand={(cmd) => void sb.runLocalCommand(cmd)}
                        runs={sb.runs}
                        snapshots={sb.snapshots}
                        onRestoreSnapshot={(id) => void sb.restoreSnapshot(id).catch(reportFailure)}
                        onClearRuns={() => void sb.clearRuns().catch(reportFailure)}
                        running={sb.running}
                        kernelStage={sb.kernelStage}
                        kernelStageDetail={sb.kernelStageDetail}
                        onAskAiFixError={onAskAiPrompt ? handleAskAiFixError : undefined}
                        onSendOutputToChat={onAskAiPrompt ? handleSendOutputToChat : undefined}
                      />
                    </Panel>
                  </PanelGroup>
                </div>
              </div>
            </Panel>
          </PanelGroup>
        )}
      </div>

      <SandboxStatusBar
        locale={locale}
        pythonEngine={sb.pythonEngine}
        kernelStats={sb.ide.kernelStats}
        activeEnv={sb.ide.activeEnv}
        running={sb.running}
        debugging={Boolean(sb.ide.debugPaused)}
        lastDurationMs={sb.ide.lastDurationMs}
        cursorPos={cursorPos}
        isPythonActive={isPythonActive}
        onOpenPackages={showPackages}
        onFormatCode={() => void sb.formatActiveFile(true)}
      />

      <SandboxQuickOpen
        open={quickOpen}
        files={sb.files}
        locale={locale}
        onClose={() => setQuickOpen(false)}
        onSelectFile={(p) => void sb.selectFile(p)}
      />
    </div>
  );

  if (fullscreen) {
    return (
      <ExpandedPreviewDialog label={t.sandboxTitle} onDismiss={() => setFullscreen(false)}>
        {content}
      </ExpandedPreviewDialog>
    );
  }

  return content;
}
