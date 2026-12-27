"use client";

import type React from "react";
import { AlertTriangle, Loader2, Sparkles } from "lucide-react";
import { buildSandboxedArtifactDoc } from "../sandbox";
import type { ArtifactSeed } from "../templates";
import type { VersionedStudioArtifact } from "../schemas";
import { ArtifactStart } from "./ArtifactStart";
import { ArtifactFrame, ArtifactFileStatus } from "./ArtifactFrame";
import { LazyArtifactCodeEditor as ArtifactCodeEditor } from "./LazyArtifactCodeEditor";
import { ArtifactDiffView } from "./ArtifactDiffView";
import type { ArtifactViewportPreset } from "./ArtifactPreviewBody";
import { ArtifactLivePreview } from "./ArtifactLivePreview";
import type { ArtifactStudioMode } from "./ArtifactStudioShell";

export function openArtifactInNewTab(params: {
  active: VersionedStudioArtifact;
  draftCode: string;
  strictCsp: boolean;
  isDark: boolean;
}): void {
  const html = buildSandboxedArtifactDoc({
    kind: params.active.kind,
    code: params.draftCode,
    artifactId: params.active.id,
    strictCsp: params.strictCsp,
    isDark: params.isDark,
  });
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  frame.style.cssText = "position:fixed;inset:0;border:none;width:100%;height:100%";
  frame.srcdoc = html;
  const blob = new Blob(["<!doctype html><meta charset=utf-8>", frame.outerHTML], {
    type: "text/html;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener,noreferrer");
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function handleArtifactPanelKeyDown(
  e: React.KeyboardEvent,
  onSave: () => void,
  move: (undo: boolean) => void
): void {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.nativeEvent.isComposing) return;
  const key = e.key.toLowerCase();
  if (key === "s") {
    e.preventDefault();
    e.stopPropagation();
    onSave();
  } else if (key === "z" || key === "y") {
    const target = e.target as HTMLElement;
    if (
      target.closest("[data-artifact-content]") &&
      !target.matches("input[type=search], .cm-panel *")
    ) {
      e.preventDefault();
      e.stopPropagation();
      move(key === "z" && !e.shiftKey);
    }
  }
}

export function ArtifactEmptyOrStartFrame({
  mode,
  locale,
  fullscreen,
  showStart,
  loadingFile,
  inspectError,
  hasActive,
  tabs,
  startContent,
  onExitFullscreen,
  onHideStart,
  onClose,
  onCreate,
}: {
  mode: ArtifactStudioMode;
  locale: "vi" | "en";
  fullscreen: boolean;
  showStart: boolean;
  loadingFile: boolean;
  inspectError: string | null;
  hasActive: boolean;
  tabs: React.ReactNode;
  startContent?: React.ReactNode;
  onExitFullscreen: () => void;
  onHideStart: () => void;
  onClose: () => void;
  onCreate?: (seed: ArtifactSeed) => Promise<void>;
}) {
  return (
    <ArtifactFrame
      mode={mode}
      locale={locale}
      fullscreen={fullscreen}
      onExitFullscreen={onExitFullscreen}
      onClose={onClose}
    >
      <div className="flex h-full min-w-0 flex-col">
        {tabs}
        <div className="min-h-0 flex-1">
          {onCreate && !loadingFile && (!inspectError || showStart) ? (
            <ArtifactStart
              locale={locale}
              onClose={onClose}
              startContent={startContent}
              onBack={hasActive ? onHideStart : undefined}
              onCreate={async (seed) => {
                await onCreate(seed);
                onHideStart();
              }}
            />
          ) : (
            <ArtifactFileStatus
              locale={locale}
              loadingFile={loadingFile}
              inspectError={inspectError}
              onClose={onClose}
            />
          )}
        </div>
      </div>
    </ArtifactFrame>
  );
}

export function ArtifactRuntimeErrorBanner({
  runtimeErrors,
  isVi,
  onAskAiFix,
}: {
  runtimeErrors: string[];
  isVi: boolean;
  onAskAiFix?: () => void;
}) {
  if (runtimeErrors.length === 0) return null;
  return (
    <div
      className="flex items-center justify-between gap-2 border-b px-3 py-1.5 text-[11px] shrink-0"
      style={{
        backgroundColor: "var(--danger-soft)",
        borderColor: "var(--danger)",
        color: "var(--danger)",
      }}
    >
      <div className="flex items-center gap-1.5 min-w-0">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate font-mono">
          {runtimeErrors[runtimeErrors.length - 1]}
        </span>
      </div>
      {onAskAiFix && (
        <button
          type="button"
          onClick={onAskAiFix}
          className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-semibold cursor-pointer shrink-0"
          style={{
            borderColor: "var(--danger)",
            backgroundColor: "var(--bg-primary)",
            color: "var(--danger)",
          }}
        >
          <Sparkles className="h-3 w-3" />
          <span>{isVi ? "Nhờ AI sửa" : "Ask AI to fix"}</span>
        </button>
      )}
    </div>
  );
}

export function ArtifactMainViewport({
  active,
  siblingVersions,
  tab,
  draftCode,
  isDirty,
  locale,
  strictCsp,
  isDark,
  viewport,
  loadingFile,
  isVi,
  onChangeCode,
  onRestoreVersion,
  onSaveShortcut,
}: {
  active: VersionedStudioArtifact;
  siblingVersions: VersionedStudioArtifact[];
  tab: "preview" | "edit" | "diff";
  draftCode: string;
  isDirty: boolean;
  locale: "vi" | "en";
  strictCsp: boolean;
  isDark: boolean;
  viewport: ArtifactViewportPreset;
  loadingFile: boolean;
  isVi: boolean;
  onChangeCode: (next: string) => void;
  onRestoreVersion: (code: string) => void;
  onSaveShortcut: () => void;
}) {
  return (
    <div data-artifact-content className="relative flex-1 min-h-0 overflow-hidden">
      {loadingFile && (
        <div
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 backdrop-blur-[1px]"
          style={{ backgroundColor: "color-mix(in srgb, var(--bg-primary) 75%, transparent)" }}
        >
          <Loader2 className="h-6 w-6 animate-spin" style={{ color: "var(--accent)" }} />
          <span className="text-xs font-medium" style={{ color: "var(--text-secondary)" }}>
            {isVi ? "Đang tải tệp..." : "Loading file..."}
          </span>
        </div>
      )}
      {tab === "edit" ? (
        <ArtifactCodeEditor
          key={active.id}
          value={draftCode}
          language={active.codeLang}
          locale={locale}
          kind={active.kind}
          readOnly={Boolean(active.isStreaming)}
          onChange={onChangeCode}
          onSaveShortcut={onSaveShortcut}
        />
      ) : tab === "diff" ? (
        <ArtifactDiffView
          key={active.id}
          onRestore={onRestoreVersion}
          versions={siblingVersions}
          active={active}
          draftCode={draftCode}
          isDirty={isDirty}
          locale={locale}
        />
      ) : (
        <ArtifactLivePreview
          key={active.id}
          artifact={active}
          code={draftCode}
          locale={locale}
          strictCsp={strictCsp}
          isDark={isDark}
          viewport={viewport}
          onChangeCode={onChangeCode}
          onSaveShortcut={onSaveShortcut}
        />
      )}
    </div>
  );
}

export function saveArtifactRevisionAction(params: {
  active: VersionedStudioArtifact;
  draftCode: string;
  isDirty: boolean;
  savingRevision: boolean;
  errorLabel: string;
  onSaveRevision?: (artifact: VersionedStudioArtifact, nextCode: string) => Promise<VersionedStudioArtifact | null>;
  clearDraft: (code: string) => void;
  setError: (msg: string) => void;
  setSavingRevision: (b: boolean) => void;
  setSavedRevisionOk: (b: boolean) => void;
}): Promise<void> {
  const {
    active, draftCode, isDirty, savingRevision, errorLabel,
    onSaveRevision, clearDraft, setError, setSavingRevision, setSavedRevisionOk,
  } = params;
  if (!onSaveRevision || !isDirty || savingRevision) return Promise.resolve();
  setError("");
  setSavingRevision(true);
  return onSaveRevision(active, draftCode)
    .then((saved) => {
      if (saved) {
        clearDraft(draftCode);
        setSavedRevisionOk(true);
        setTimeout(() => setSavedRevisionOk(false), 1800);
      } else {
        setError(errorLabel);
      }
    })
    .catch(() => setError(errorLabel))
    .finally(() => setSavingRevision(false));
}
