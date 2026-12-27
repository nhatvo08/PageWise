"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { translations } from "@/lib/i18n/translations";
import { downloadArtifact } from "../download";
import type { ArtifactSeed } from "../templates";
import { ArtifactTabs, useArtifactTabState } from "./ArtifactTabs";
import { ArtifactFrame } from "./ArtifactFrame";
import { useArtifactDrafts } from "../hooks/useArtifactDrafts";
import type { VersionedStudioArtifact } from "../schemas";
import { ArtifactConsoleDrawer } from "./ArtifactConsoleDrawer";
import { useArtifactConsole } from "../hooks/useArtifactConsole";
import { type ArtifactViewportPreset } from "./ArtifactPreviewBody";
import { ArtifactRefineBar } from "./ArtifactRefineBar";
import { OfficeQaBanner } from "./OfficeQaBanner";
import { ArtifactToolbar } from "./ArtifactToolbar";
import {
  ArtifactEmptyOrStartFrame,
  ArtifactMainViewport,
  ArtifactRuntimeErrorBanner,
  handleArtifactPanelKeyDown,
  openArtifactInNewTab,
  saveArtifactRevisionAction,
} from "./ArtifactStudioShellParts";

export type ArtifactStudioMode = "split" | "drawer" | "pinned" | "inline";

export interface ArtifactStudioShellProps {
  startContent?: React.ReactNode;
  draftStore?: Parameters<typeof useArtifactDrafts>[1];
  artifacts: VersionedStudioArtifact[];
  activeArtifactId: string | null;
  locale: "vi" | "en";
  isDark?: boolean;
  mode?: ArtifactStudioMode;
  loadingFile?: boolean;
  inspectError?: string | null;
  canPinColumn?: boolean;
  onTogglePinColumn?: () => void;
  onSelectArtifact: (id: string) => void;
  onCreate?: (seed: ArtifactSeed) => Promise<void>;
  onClose: () => void;
  onAskAiFixError?: (
    artifact: VersionedStudioArtifact,
    errorMessage: string
  ) => void;
  onRefineArtifact?: (
    artifact: VersionedStudioArtifact,
    instruction: string,
    latestCode: string
  ) => void;
  onSaveToNote?: (
    artifact: VersionedStudioArtifact,
    code: string
  ) => Promise<boolean>;
  onSaveRevision?: (
    artifact: VersionedStudioArtifact,
    nextCode: string
  ) => Promise<VersionedStudioArtifact | null>;
}

export const ArtifactStudioShell = React.memo(function ArtifactStudioShell({
  startContent,
  artifacts,
  draftStore,
  activeArtifactId,
  locale,
  isDark = false,
  mode = "split",
  loadingFile = false,
  inspectError = null,
  canPinColumn = false,
  onTogglePinColumn,
  onSelectArtifact,
  onClose,
  onCreate,
  onAskAiFixError,
  onRefineArtifact,
  onSaveToNote,
  onSaveRevision,
}: ArtifactStudioShellProps) {
  const isVi = locale === "vi";
  const [tab, setTab] = useState<"preview" | "edit" | "diff">("preview");
  const [fullscreen, setFullscreen] = useState(false);
  const [strictCsp, setStrictCsp] = useState(false);
  const [viewport, setViewport] = useState<ArtifactViewportPreset>("desktop");
  const [copied, setCopied] = useState(false);
  const [savedNote, setSavedNote] = useState(false);
  const [savingRevision, setSavingRevision] = useState(false);
  const [savedRevisionOk, setSavedRevisionOk] = useState(false);
  const [showStart, setShowStart] = useState(false);
  const [error, setError] = useState("");
  const t = translations[locale];

  const active = useMemo(
    () =>
      artifacts.find((a) => a.id === activeArtifactId) ??
      artifacts[artifacts.length - 1] ??
      null,
    [artifacts, activeArtifactId]
  );

  const { current, edit: setDraftCode, move, clear, dirtyIds } = useArtifactDrafts(active, draftStore);
  const draftCode = current.code;
  const activeId = active?.id;
  const { consoleOpen, setConsoleOpen, consoleEntries, setConsoleEntries, runtimeErrors, setRuntimeErrors } = useArtifactConsole(activeId);
  const close = useCallback(() => {
    if (draftStore || !dirtyIds.size || window.confirm(t.studioCloseDrafts)) onClose();
  }, [dirtyIds.size, draftStore, onClose, t]);

  useEffect(() => { setError(""); setShowStart(false); }, [active?.id]);

  const activeKind = active?.kind;
  useEffect(() => {
    if (activeId && activeKind) setTab(activeKind === "code" ? "edit" : "preview");
  }, [activeId, activeKind]);

  const isDirty = Boolean(active && !active.isStreaming && draftCode !== active.code);
  const siblingVersions = useMemo(
    () => (active ? artifacts.filter((a) => a.artifactKey === active.artifactKey) : []),
    [active, artifacts]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.defaultPrevented && e.key === "Escape") {
        if (showStart) setShowStart(false);
        else if (fullscreen) setFullscreen(false);
        else if (mode === "drawer" || mode === "inline") close();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fullscreen, mode, close, showStart]);

  const tabState = useArtifactTabState();
  const tabs = artifacts.length > 0 && (
    <ArtifactTabs
      tabState={tabState}
      artifacts={artifacts}
      active={active}
      locale={locale}
      dirtyIds={dirtyIds}
      start={showStart}
      onNew={onCreate ? () => setShowStart(true) : undefined}
      onSelect={(id) => { setShowStart(false); onSelectArtifact(id); }}
    />
  );

  if (!active || showStart) {
    return (
      <ArtifactEmptyOrStartFrame
        mode={mode}
        locale={locale}
        fullscreen={fullscreen}
        showStart={showStart}
        loadingFile={loadingFile}
        inspectError={inspectError}
        hasActive={Boolean(active)}
        tabs={tabs}
        startContent={startContent}
        onExitFullscreen={() => (showStart ? setShowStart(false) : setFullscreen(false))}
        onHideStart={() => setShowStart(false)}
        onClose={close}
        onCreate={onCreate}
      />
    );
  }

  const handleSaveRevisionClick = () =>
    saveArtifactRevisionAction({
      active,
      draftCode,
      isDirty,
      savingRevision,
      errorLabel: t.studioSaveError,
      onSaveRevision,
      clearDraft: clear,
      setError,
      setSavingRevision,
      setSavedRevisionOk,
    });

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(draftCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setError(t.studioCopyError);
    }
  };

  const handleDownload = () => {
    setError("");
    void downloadArtifact(active, draftCode).catch(() => setError(t.studioDownloadError));
  };

  const handleSaveNoteClick = async () => {
    if (!onSaveToNote) return;
    if (await onSaveToNote(active, draftCode)) {
      setSavedNote(true);
      setTimeout(() => setSavedNote(false), 2000);
    }
  };

  const previousVersion = siblingVersions.find((v) => v.version === active.version - 1);

  return (
    <ArtifactFrame mode={mode} locale={locale} fullscreen={fullscreen} onExitFullscreen={() => setFullscreen(false)} onClose={close}>
      <div
        className="flex h-full min-w-0 flex-col border-l shadow-xl"
        onKeyDownCapture={(e) => handleArtifactPanelKeyDown(e, () => void handleSaveRevisionClick(), move)}
        style={{ backgroundColor: "var(--bg-elevated)", borderColor: "var(--border-strong)" }}
      >
        {tabs}
        <ArtifactToolbar
          artifacts={artifacts.filter((a) => a.kind === active.kind)}
          active={active}
          siblingCount={siblingVersions.length}
          tab={tab}
          locale={locale}
          mode={mode}
          fullscreen={fullscreen}
          strictCsp={strictCsp}
          viewport={viewport}
          consoleOpen={consoleOpen}
          consoleCount={consoleEntries.length}
          consoleHasError={runtimeErrors.length > 0}
          isDirty={isDirty}
          savingRevision={savingRevision}
          savedRevisionOk={savedRevisionOk}
          copied={copied}
          savedNote={savedNote}
          canPinColumn={canPinColumn}
          canSaveRevision={Boolean(onSaveRevision)}
          canSaveToNote={Boolean(onSaveToNote && active.kind !== "audio")}
          onSelectArtifact={onSelectArtifact}
          onChangeTab={setTab}
          onSaveRevision={() => void handleSaveRevisionClick()}
          dirtyIds={dirtyIds}
          onUndo={current.past.length ? () => move(true) : undefined}
          onRedo={current.future.length ? () => move(false) : undefined}
          onDiscardDraft={() => { if (window.confirm(t.studioResetDraft)) clear(); }}
          onToggleStrictCsp={() => setStrictCsp((v) => !v)}
          onChangeViewport={setViewport}
          onToggleConsole={() => setConsoleOpen((v) => !v)}
          onOpenNewTab={() => openArtifactInNewTab({ active, draftCode, strictCsp, isDark })}
          onCopy={handleCopy}
          onDownload={handleDownload}
          onSaveToNote={() => void handleSaveNoteClick()}
          onTogglePinColumn={onTogglePinColumn}
          onToggleFullscreen={() => setFullscreen((v) => !v)}
          onClose={close}
        />

        {(error || inspectError) && (
          <p role="alert" className="px-3 py-2 text-xs text-[var(--danger)]">{error || inspectError}</p>
        )}
        <ArtifactRuntimeErrorBanner
          runtimeErrors={runtimeErrors}
          isVi={isVi}
          onAskAiFix={onAskAiFixError ? () => onAskAiFixError({ ...active, code: draftCode }, runtimeErrors.join("\n")) : undefined}
        />

        <ArtifactMainViewport
          active={active}
          siblingVersions={siblingVersions}
          tab={tab}
          draftCode={draftCode}
          isDirty={isDirty}
          locale={locale}
          strictCsp={strictCsp}
          isDark={isDark}
          viewport={viewport}
          loadingFile={loadingFile}
          isVi={isVi}
          onChangeCode={setDraftCode}
          onRestoreVersion={(restored) => { setDraftCode(restored); setTab(active.kind === "code" ? "edit" : "preview"); }}
          onSaveShortcut={() => void handleSaveRevisionClick()}
        />

        <OfficeQaBanner
          artifact={active}
          draftCode={draftCode}
          previousVersion={previousVersion}
          locale={locale}
          onOpenDiff={() => setTab("diff")}
          onRevertPrevious={() => { if (previousVersion) setDraftCode(previousVersion.code); }}
          onAskAiFixQa={onRefineArtifact ? (prompt) => onRefineArtifact(active, prompt, draftCode) : undefined}
        />

        {consoleOpen && (
          <ArtifactConsoleDrawer
            entries={consoleEntries}
            locale={locale}
            onClear={() => { setConsoleEntries([]); setRuntimeErrors([]); }}
            onClose={() => setConsoleOpen(false)}
            onAskAiFixErrors={
              onAskAiFixError && runtimeErrors.length > 0
                ? () => onAskAiFixError({ ...active, code: draftCode }, runtimeErrors.join("\n"))
                : undefined
            }
          />
        )}

        {onRefineArtifact && !active.isStreaming && !["audio", "zip", "image", "pdf"].includes(active.kind) && (
          <ArtifactRefineBar
            key={active.id}
            artifact={active}
            draftCode={draftCode}
            isDirty={isDirty}
            locale={locale}
            onRefine={onRefineArtifact}
          />
        )}
      </div>
    </ArtifactFrame>
  );
});
