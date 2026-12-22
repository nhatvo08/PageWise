"use client";

import React, { useCallback } from "react";
import {
  ArtifactStudioShell,
  type ArtifactStudioShellProps,
  type VersionedStudioArtifact,
} from "@/features/artifacts";
import { saveMessageToNoteVaultApi } from "../api";

interface ArtifactSplitPaneProps {
  artifacts: VersionedStudioArtifact[];
  activeArtifactId: string | null;
  locale: "vi" | "en";
  isDark?: boolean;
  loadingFile?: boolean;
  inspectError?: string | null;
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
  onSaveRevision?: (
    artifact: VersionedStudioArtifact,
    nextCode: string
  ) => Promise<VersionedStudioArtifact | null>;
}

export const ArtifactSplitPane = React.memo(function ArtifactSplitPane({
  artifacts,
  activeArtifactId,
  locale,
  isDark = false,
  loadingFile = false,
  inspectError = null,
  onSelectArtifact,
  draftStore,
  onCreate,
  onClose,
  onAskAiFixError,
  onRefineArtifact,
  onSaveRevision,
}: ArtifactSplitPaneProps) {
  const handleSaveToNote = useCallback(
    async (artifact: VersionedStudioArtifact, code: string) => {
      const md =
        artifact.kind === "markdown"
          ? code
          : `\`\`\`${artifact.codeLang}\n${code}\n\`\`\``;
      const ok = await saveMessageToNoteVaultApi({
        title: artifact.title,
        content: md,
        tags: ["artifact", artifact.kind],
      });
      return Boolean(ok);
    },
    []
  );

  return (
    <ArtifactStudioShell
      artifacts={artifacts}
      activeArtifactId={activeArtifactId}
      locale={locale}
      isDark={isDark}
      mode="split"
      loadingFile={loadingFile}
      inspectError={inspectError}
      onSelectArtifact={onSelectArtifact}
      draftStore={draftStore}
      onCreate={onCreate}
      onClose={onClose}
      onAskAiFixError={onAskAiFixError}
      onRefineArtifact={onRefineArtifact}
      onSaveToNote={handleSaveToNote}
      onSaveRevision={onSaveRevision}
    />
  );
});
