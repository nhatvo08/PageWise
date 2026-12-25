"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Loader2, Sparkles } from "lucide-react";
import { buildSandboxedArtifactDoc } from "../sandbox";
import { translations } from "@/lib/i18n/translations";
import { downloadArtifact } from "../download";
import type { ArtifactSeed } from "../templates";
import { ArtifactStart } from "./ArtifactStart";
import { ArtifactTabs } from "./ArtifactTabs";
import { ArtifactFrame, ArtifactFileStatus } from "./ArtifactFrame";
import { LazyArtifactCodeEditor as ArtifactCodeEditor } from "./LazyArtifactCodeEditor";
import { useArtifactDrafts } from "../hooks/useArtifactDrafts";
import type { VersionedStudioArtifact } from "../schemas";

import { ArtifactConsoleDrawer } from "./ArtifactConsoleDrawer";
import { useArtifactConsole } from "../hooks/useArtifactConsole";
import { ArtifactDiffView } from "./ArtifactDiffView";
import {
  type ArtifactViewportPreset,
} from "./ArtifactPreviewBody";
import { ArtifactLivePreview } from "./ArtifactLivePreview";
import { ArtifactRefineBar } from "./ArtifactRefineBar";
import { OfficeQaBanner } from "./OfficeQaBanner";
import { ArtifactToolbar } from "./ArtifactToolbar";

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

  useEffect(() => {
    setError("");
    setShowStart(false);
  }, [active?.id]);

  const activeKind = active?.kind;
  useEffect(() => {
    if (!activeId || !activeKind) return;
    if (activeKind === "code") {
      setTab("edit");
    } else {
      setTab("preview");
    }
  }, [activeId, activeKind]);

  const isDirty = Boolean(
    active && !active.isStreaming && draftCode !== active.code
  );

  const siblingVersions = useMemo(() => {
    if (!active) return [];
    return artifacts.filter((a) => a.artifactKey === active.artifactKey);
  }, [active, artifacts]);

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

  const handleSaveRevisionClick = async () => {
    if (!active || !onSaveRevision || !isDirty || savingRevision) return;
    setError("");
    setSavingRevision(true);
    try {
      const saved = await onSaveRevision(active, draftCode);
      if (saved) {
        clear(draftCode);
        setSavedRevisionOk(true);
        setTimeout(() => setSavedRevisionOk(false), 1800);
      } else setError(t.studioSaveError);
    } catch {
      setError(t.studioSaveError);
    } finally {
      setSavingRevision(false);
    }
  };

  const tabs = artifacts.length > 0 && <ArtifactTabs artifacts={artifacts} active={active} locale={locale}
    dirtyIds={dirtyIds} start={showStart} onNew={onCreate ? () => setShowStart(true) : undefined}
    onSelect={id => { setShowStart(false); onSelectArtifact(id); }}/>;
  if (!active || showStart) {
    return (
      <ArtifactFrame mode={mode} locale={locale} fullscreen={fullscreen} onExitFullscreen={() => showStart ? setShowStart(false) : setFullscreen(false)} onClose={close}>
        <div className="flex h-full min-w-0 flex-col">
          {tabs}
          <div className="min-h-0 flex-1">
            {onCreate && !loadingFile && (!inspectError || showStart) ? (
              <ArtifactStart locale={locale} onClose={close} startContent={startContent}
                onBack={active ? () => setShowStart(false) : undefined}
                onCreate={async seed => {
                  await onCreate(seed);
                  setShowStart(false);
                }}
              />
            ) : (
              <ArtifactFileStatus locale={locale} loadingFile={loadingFile} inspectError={inspectError} onClose={close}/>
            )}
          </div>
        </div>
      </ArtifactFrame>
    );
  }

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

  const handleOpenNewTab = () => {
    const html = buildSandboxedArtifactDoc({
      kind: active.kind,
      code: draftCode,
      artifactId: active.id,
      strictCsp,
      isDark,
    });
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.style.cssText = "position:fixed;inset:0;border:none;width:100%;height:100%";
    frame.srcdoc = html;
    const blob = new Blob(["<!doctype html><meta charset=utf-8>", frame.outerHTML], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener,noreferrer");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const handleSaveNoteClick = async () => {
    if (!onSaveToNote) return;
    const ok = await onSaveToNote(active, draftCode);
    if (ok) {
      setSavedNote(true);
      setTimeout(() => setSavedNote(false), 2000);
    }
  };

  const panel = (
    <div
      className="flex h-full min-w-0 flex-col border-l shadow-xl"
      onKeyDownCapture={e => {
        if (!(e.ctrlKey || e.metaKey) || e.altKey || e.nativeEvent.isComposing) return;
        const key = e.key.toLowerCase();
        if (key === "s") {
          e.preventDefault();
          e.stopPropagation();
          void handleSaveRevisionClick();
        } else if (key === "z" || key === "y") {
          const target = e.target as HTMLElement;
          if (target.closest("[data-artifact-content]") && !target.matches("input[type=search], .cm-panel *")) {
            e.preventDefault();
            e.stopPropagation();
            move(key === "z" && !e.shiftKey);
          }
        }
      }}
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      {tabs}
      <ArtifactToolbar
        artifacts={artifacts.filter(a => a.kind === active.kind)}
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
        onOpenNewTab={handleOpenNewTab}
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
      {runtimeErrors.length > 0 && (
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
          {onAskAiFixError && (
            <button
              type="button"
              onClick={() =>
                onAskAiFixError({ ...active, code: draftCode }, runtimeErrors.join("\n"))
              }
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
      )}

      <div data-artifact-content className="relative flex-1 min-h-0 overflow-hidden">
        {loadingFile && (
          <div
            className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 backdrop-blur-[1px]"
            style={{ backgroundColor: "color-mix(in srgb, var(--bg-primary) 75%, transparent)" }}
          >
            <Loader2
              className="h-6 w-6 animate-spin"
              style={{ color: "var(--accent)" }}
            />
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
            onChange={setDraftCode}
            onSaveShortcut={() => void handleSaveRevisionClick()}
          />
        ) : tab === "diff" ? (
          <ArtifactDiffView
            key={active.id}
            onRestore={code => { setDraftCode(code); setTab(active.kind === "code" ? "edit" : "preview"); }}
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
            onChangeCode={setDraftCode}
            onSaveShortcut={() => void handleSaveRevisionClick()}
          />
        )}
      </div>

      <OfficeQaBanner
        artifact={active}
        draftCode={draftCode}
        previousVersion={siblingVersions.find(v => v.version === active.version - 1)}
        locale={locale}
        onOpenDiff={() => setTab("diff")}
        onRevertPrevious={() => {
          const prev = siblingVersions.find(v => v.version === active.version - 1);
          if (prev) setDraftCode(prev.code);
        }}
        onAskAiFixQa={
          onRefineArtifact
            ? prompt => onRefineArtifact(active, prompt, draftCode)
            : undefined
        }
      />

      {consoleOpen && (
        <ArtifactConsoleDrawer
          entries={consoleEntries}
          locale={locale}
          onClear={() => {
            setConsoleEntries([]);
            setRuntimeErrors([]);
          }}
          onClose={() => setConsoleOpen(false)}
          onAskAiFixErrors={
            onAskAiFixError && runtimeErrors.length > 0
              ? () => onAskAiFixError({ ...active, code: draftCode }, runtimeErrors.join("\n"))
              : undefined
          }
        />
      )}

      {onRefineArtifact && !active.isStreaming && !["audio","zip","image","pdf"].includes(active.kind) && (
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
  );

  return <ArtifactFrame mode={mode} locale={locale} fullscreen={fullscreen} onExitFullscreen={() => showStart ? setShowStart(false) : setFullscreen(false)} onClose={close}>{panel}</ArtifactFrame>;
});
