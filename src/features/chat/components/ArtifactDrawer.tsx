"use client";

import React, { useMemo } from "react";
import {
  ArtifactStudioShell,
  type ArtifactStudioShellProps,
  buildVersionedStudioArtifacts,
  type StudioArtifact,
  type VersionedStudioArtifact,
} from "@/features/artifacts";
import type { CanvasArtifact } from "./ArtifactPreviewCard";

export interface VersionedArtifact extends CanvasArtifact {
  version: number;
  totalVersions: number;
}

/**
 * Legacy helper preserved for backward compatibility.
 */
export function buildVersionedArtifacts(
  raw: CanvasArtifact[]
): VersionedArtifact[] {
  const counts = new Map<string, number>();
  const keyOf = (a: CanvasArtifact) =>
    `${a.language}:${a.title.trim().toLowerCase()}`;
  for (const a of raw) {
    const k = keyOf(a);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const seen = new Map<string, number>();
  return raw.map((a) => {
    const k = keyOf(a);
    const v = (seen.get(k) ?? 0) + 1;
    seen.set(k, v);
    return {
      ...a,
      version: v,
      totalVersions: counts.get(k) ?? 1,
    };
  });
}

function isVersionedStudioArtifact(
  item: CanvasArtifact | VersionedStudioArtifact
): item is VersionedStudioArtifact {
  return "artifactKey" in item && "kind" in item && "version" in item;
}

function toStudioArtifact(a: CanvasArtifact): StudioArtifact {
  return {
    id: a.id,
    artifactKey: `${a.language}:${a.title.trim().toLowerCase()}`,
    title: a.title,
    kind: a.language,
    codeLang: a.codeLang,
    code: a.code,
    source: "ai",
  };
}

export interface ArtifactDrawerProps {
  inline?: boolean;
  startContent?: React.ReactNode;
  artifacts: Array<CanvasArtifact | VersionedStudioArtifact>;
  activeArtifactId: string | null;
  locale: "vi" | "en";
  isDark?: boolean;
  loadingFile?: boolean;
  inspectError?: string | null;
  /** Layout mode: slide-over drawer over Studio pane, or pinned inline column. */
  pinnedColumn?: boolean;
  canPinColumn?: boolean;
  onTogglePinColumn?: () => void;
  onSelectArtifact: (id: string) => void;
  draftStore?: ArtifactStudioShellProps["draftStore"];
  onCreate?: ArtifactStudioShellProps["onCreate"];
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

export const ArtifactDrawer = React.memo(function ArtifactDrawer({
  inline,
  startContent,
  artifacts,
  activeArtifactId,
  locale,
  isDark = false,
  loadingFile = false,
  inspectError = null,
  pinnedColumn = false,
  canPinColumn = false,
  onTogglePinColumn,
  onSelectArtifact,
  draftStore,
  onCreate,
  onClose,
  onAskAiFixError,
  onRefineArtifact,
  onSaveToNote,
  onSaveRevision,
}: ArtifactDrawerProps) {
  const studioArtifacts = useMemo<VersionedStudioArtifact[]>(() => {
    if (artifacts.length === 0) return [];
    if (artifacts.every(isVersionedStudioArtifact)) {
      return artifacts;
    }
    return buildVersionedStudioArtifacts(
      artifacts.map((item) =>
        isVersionedStudioArtifact(item) ? item : toStudioArtifact(item)
      )
    );
  }, [artifacts]);

  return (
    <ArtifactStudioShell
      artifacts={studioArtifacts}
      activeArtifactId={activeArtifactId}
      locale={locale}
      isDark={isDark}
      mode={inline ? "inline" : pinnedColumn ? "pinned" : "drawer"}
      startContent={startContent}
      loadingFile={loadingFile}
      inspectError={inspectError}
      canPinColumn={canPinColumn}
      onTogglePinColumn={onTogglePinColumn}
      onSelectArtifact={onSelectArtifact}
      draftStore={draftStore}
      onCreate={onCreate}
      onClose={onClose}
      onAskAiFixError={onAskAiFixError}
      onRefineArtifact={onRefineArtifact}
      onSaveToNote={onSaveToNote}
      onSaveRevision={onSaveRevision}
    />
  );
});
