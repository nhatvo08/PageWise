"use client";

import React, { useEffect, useState } from "react";
import {
  FolderTree,
  Loader2,
  Play,
  RotateCcw,
  Save,
  Sparkles,
} from "lucide-react";
import { ExpandedPreviewDialog } from "@/components/shared/ExpandedPreviewDialog";
import { translations } from "@/lib/i18n/translations";
import { SANDBOX_TEMPLATES } from "../templates";
import type { SandboxNotebookCell } from "../schemas";
import { useSandboxWorkspace } from "../hooks/useSandboxWorkspace";
import { subscribeOpenSandbox } from "../runtimes/sandbox-events";
import { SandboxCodeEditor } from "./SandboxCodeEditor";
import { SandboxFileExplorer } from "./SandboxFileExplorer";
import { SandboxNotebookView } from "./SandboxNotebookView";
import { SandboxOutputPanel } from "./SandboxOutputPanel";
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
  /** Optional header switch slot (e.g. Artifacts | Sandbox switcher in Standalone Chat) */
  headerLeftExtra?: React.ReactNode;
}

function SandboxIdeActionBar(props: {
  t: (typeof translations)[keyof typeof translations];
  explorerOpen: boolean;
  activePath: string | null;
  isDirty: boolean;
  running: boolean;
  canAskAi: boolean;
  onToggleExplorer: () => void;
  onAskAiAboutFile: () => void;
  onSaveFile: () => void;
  onResetKernels: () => void;
  onRunActiveFile: () => void;
}) {
  const { t, explorerOpen, activePath, isDirty, running, canAskAi } = props;
  return (
    <div
      className="flex items-center justify-between gap-2 border-b px-2.5 py-1.5 text-xs shrink-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <button
          type="button"
          onClick={props.onToggleExplorer}
          className="rounded-md p-1 cursor-pointer hover:bg-[var(--bg-elevated)]"
          style={{ color: explorerOpen ? "var(--accent)" : "var(--text-muted)" }}
          title={t.sandboxToggleExplorer}
          aria-label={t.sandboxToggleExplorer}
        >
          <FolderTree className="h-3.5 w-3.5" />
        </button>
        <span className="truncate font-mono text-[11.5px] font-medium">
          {activePath ?? t.sandboxNoFileSelected}
        </span>
        {isDirty && (
          <span className="text-[10px]" style={{ color: "var(--accent)" }}>
            ({t.sandboxUnsaved})
          </span>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {activePath && canAskAi && (
          <button
            type="button"
            onClick={props.onAskAiAboutFile}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] cursor-pointer hover:border-[var(--accent)]"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <Sparkles className="h-3 w-3" />
            <span className="hidden sm:inline">{t.sandboxAskAiFile}</span>
          </button>
        )}
        {activePath && isDirty && (
          <button
            type="button"
            onClick={props.onSaveFile}
            className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] cursor-pointer hover:border-[var(--accent)]"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
          >
            <Save className="h-3 w-3" />
            <span>{t.sandboxSave}</span>
          </button>
        )}
        <button
          type="button"
          onClick={props.onResetKernels}
          className="rounded-lg p-1 cursor-pointer hover:bg-[var(--bg-elevated)]"
          style={{ color: "var(--text-muted)" }}
          title={t.sandboxRestartKernel}
          aria-label={t.sandboxRestartKernel}
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={running || !activePath}
          onClick={props.onRunActiveFile}
          className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer disabled:opacity-45"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {running ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
          <span>{t.sandboxRun}</span>
        </button>
      </div>
    </div>
  );
}

function SandboxEmptyState({
  welcomeDesc,
  locale,
  onApplyTemplate,
}: {
  welcomeDesc: string;
  locale: "vi" | "en";
  onApplyTemplate: (id: (typeof SANDBOX_TEMPLATES)[number]["id"]) => void;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-xs">
      <p className="max-w-sm" style={{ color: "var(--text-muted)" }}>
        {welcomeDesc}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {SANDBOX_TEMPLATES.slice(0, 4).map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            onClick={() => onApplyTemplate(tpl.id)}
            className="rounded-full border px-3 py-1.5 text-[11.5px] font-medium cursor-pointer transition-colors hover:border-[var(--accent)] hover:text-[var(--accent)]"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            {locale === "vi" ? tpl.nameVi : tpl.nameEn}
          </button>
        ))}
      </div>
    </div>
  );
}

export const SandboxWorkbench = React.memo(function SandboxWorkbench({
  sessionId,
  projectId,
  locale,
  isDark,
  ensureSession,
  onFilesMutated,
  onAskAiPrompt,
  onClose,
  headerLeftExtra,
}: SandboxWorkbenchProps) {
  const t = translations[locale];
  const [explorerOpen, setExplorerOpen] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);

  const sb = useSandboxWorkspace({
    sessionId,
    projectId,
    locale,
    ensureSession,
    onFilesMutated,
  });

  useEffect(() => {
    return subscribeOpenSandbox((detail) => {
      if (detail.sessionId && sessionId && detail.sessionId !== sessionId) return;
      if (detail.mode) sb.setMode(detail.mode);
      if (detail.outputTab) sb.setOutputTab(detail.outputTab);
      if (detail.entryFile) {
        void sb.selectFile(detail.entryFile);
        sb.setPreviewEntry(detail.entryFile);
        sb.setPreviewNonce((n) => n + 1);
      }
    });
  }, [sb, sessionId]);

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

  const content = (
    <div
      className="flex h-full w-full flex-col overflow-hidden border-l"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <SandboxWorkbenchToolbar
        sessionId={sessionId}
        projectId={projectId}
        locale={locale}
        mode={sb.mode}
        onChangeMode={sb.setMode}
        capabilities={sb.capabilities}
        pythonEngine={sb.pythonEngine}
        onChangePythonEngine={sb.setPythonEngine}
        strictOffline={sb.strictOffline}
        onToggleStrictOffline={() => sb.setStrictOffline((v) => !v)}
        hasFiles={sb.files.length > 0}
        fullscreen={fullscreen}
        onToggleFullscreen={() => setFullscreen((v) => !v)}
        onApplyTemplate={(id) => void sb.applyTemplate(id)}
        onClose={onClose}
        headerLeftExtra={headerLeftExtra}
      />

      {/* Main Body */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        {sb.mode === "ide" && explorerOpen && (
          <SandboxFileExplorer
            files={sb.files}
            activePath={sb.activePath}
            dirtyPaths={sb.dirtyPaths}
            locale={locale}
            onSelectFile={(p) => void sb.selectFile(p)}
            onCreateFile={(p) => void sb.createFile(p)}
            onRenameFile={(oldP, newP) => void sb.renameFile(oldP, newP)}
            onDeleteFile={(p) => void sb.deleteFile(p)}
            onCreateSnapshot={() => void sb.createSnapshot()}
          />
        )}

        <div className="flex flex-1 min-w-0 min-h-0 flex-col">
          {sb.mode === "notebook" ? (
            <SandboxNotebookView
              locale={locale}
              cells={sb.notebookCells}
              running={sb.running}
              onChangeCells={sb.persistNotebookCells}
              onRunCell={(id) => void sb.runNotebookCell(id)}
              onAddCell={sb.addNotebookCell}
              onResetKernels={sb.resetKernels}
              onAskAiAboutCell={onAskAiPrompt ? handleAskAiAboutCell : undefined}
            />
          ) : (
            <>
              <SandboxIdeActionBar
                t={t}
                explorerOpen={explorerOpen}
                activePath={sb.activePath}
                isDirty={isDirty}
                running={sb.running}
                canAskAi={Boolean(onAskAiPrompt)}
                onToggleExplorer={() => setExplorerOpen((v) => !v)}
                onAskAiAboutFile={handleAskAiAboutFile}
                onSaveFile={() => void sb.saveFile(sb.activePath!)}
                onResetKernels={sb.resetKernels}
                onRunActiveFile={() => void sb.runActiveFile()}
              />

              {/* Split Editor + Output */}
              <div className="flex flex-1 min-h-0 flex-col">
                <div className="flex-1 min-h-[160px] overflow-hidden">
                  {sb.activePath ? (
                    <SandboxCodeEditor
                      value={sb.activeContent}
                      filePath={sb.activePath}
                      isDark={isDark}
                      onChange={(val) => sb.editFileContent(sb.activePath!, val)}
                      onRunShortcut={() => void sb.runActiveFile()}
                      onSaveShortcut={() => void sb.saveFile(sb.activePath!)}
                    />
                  ) : (
                    <SandboxEmptyState
                      welcomeDesc={t.sandboxWelcomeDesc}
                      locale={locale}
                      onApplyTemplate={(id) => void sb.applyTemplate(id)}
                    />
                  )}
                </div>

                <div className="h-[46%] min-h-[180px] shrink-0">
                  <SandboxOutputPanel
                    sessionId={sessionId ?? "draft"}
                    locale={locale}
                    isDark={isDark}
                    activeTab={sb.outputTab}
                    onChangeTab={sb.setOutputTab}
                    capabilities={sb.capabilities}
                    strictOffline={sb.strictOffline}
                    files={sb.files}
                    fileContents={sb.fileContents}
                    previewEntry={sb.previewEntry}
                    previewNonce={sb.previewNonce}
                    onSelectPreviewEntry={sb.setPreviewEntry}
                    onRefreshPreview={() => sb.setPreviewNonce((n) => n + 1)}
                    consoleLogs={sb.consoleLogs}
                    onClearConsole={() => sb.setConsoleLogs([])}
                    onAppendLog={sb.appendLog}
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
                    onRestoreSnapshot={(id) => void sb.restoreSnapshot(id)}
                    onClearRuns={() => void sb.clearRuns()}
                    running={sb.running}
                    kernelStage={sb.kernelStage}
                    kernelStageDetail={sb.kernelStageDetail}
                    onAskAiFixError={onAskAiPrompt ? handleAskAiFixError : undefined}
                    onSendOutputToChat={onAskAiPrompt ? handleSendOutputToChat : undefined}
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </div>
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
});
