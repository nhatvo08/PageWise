"use client";

import React, { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { translations } from "@/lib/i18n/translations";
import {
  buildArtifactRefinePrompt,
  type useArtifactStudio,
  type VersionedStudioArtifact,
} from "@/features/artifacts";
import type { useChatSession } from "../hooks/useChatSession";
import type { useWorkspaceFiles } from "../hooks/useWorkspaceFiles";
import type { AIChatPanelProps } from "./AIChatPanel";
import { StudyMaterials } from "./StudyMaterials";

const ArtifactDrawer = dynamic(
  () => import("./ArtifactDrawer").then((m) => m.ArtifactDrawer),
  { ssr: false }
);
const SandboxDrawer = dynamic(
  () => import("@/features/sandbox").then((m) => m.SandboxDrawer),
  { ssr: false }
);

export function usePanelLayoutAndShortcut(
  panelRef: React.RefObject<HTMLDivElement | null>,
  videoStudy: boolean,
  composerInputRef: React.RefObject<HTMLTextAreaElement | null>,
  setArtifactDrawerOpen: React.Dispatch<React.SetStateAction<boolean>>
) {
  const [canPinColumn, setCanPinColumn] = useState(false);

  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || videoStudy || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) =>
      setCanPinColumn(entry.contentRect.width >= 960)
    );
    observer.observe(panel);
    return () => observer.disconnect();
  }, [panelRef, videoStudy]);

  useEffect(() => {
    let frame = 0;
    const onKey = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "l" &&
        panelRef.current?.getClientRects().length
      ) {
        event.preventDefault();
        setArtifactDrawerOpen(false);
        frame = requestAnimationFrame(() => composerInputRef.current?.focus());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
    };
  }, [composerInputRef, panelRef, setArtifactDrawerOpen]);

  return canPinColumn;
}

export function useArtifactPanelActions({
  locale,
  currentUnit,
  onSaveToNote,
  sendMessage,
  stickToBottomRef,
  scrollIfNearBottom,
}: {
  locale: "vi" | "en";
  currentUnit: number;
  onSaveToNote: AIChatPanelProps["onSaveToNote"];
  sendMessage: ReturnType<typeof useChatSession>["sendMessage"];
  stickToBottomRef: React.RefObject<boolean>;
  scrollIfNearBottom: () => void;
}) {
  const handleAskAiFixError = useCallback(
    (art: VersionedStudioArtifact, errorMessage: string) => {
      const prompt = buildArtifactRefinePrompt({
        artifact: art,
        instruction: translations[locale].studioRuntimeFix + "\n" + errorMessage,
        latestCode: art.code,
        locale,
      });
      stickToBottomRef.current = true;
      void sendMessage(prompt, { preserveDraft: true, onStreamChunk: scrollIfNearBottom });
    },
    [locale, scrollIfNearBottom, sendMessage, stickToBottomRef]
  );

  const handleRefineArtifact = useCallback(
    (art: VersionedStudioArtifact, instruction: string, latestCode: string) => {
      const prompt = buildArtifactRefinePrompt({
        artifact: art,
        instruction,
        latestCode,
        locale,
      });
      stickToBottomRef.current = true;
      void sendMessage(prompt, { preserveDraft: true, onStreamChunk: scrollIfNearBottom });
    },
    [locale, scrollIfNearBottom, sendMessage, stickToBottomRef]
  );

  const handleSaveArtifactToNote = useCallback(
    async (art: VersionedStudioArtifact, code: string): Promise<boolean> => {
      if (!onSaveToNote) return false;
      const saved = await onSaveToNote({
        title: art.title || "AI Artifact",
        content:
          art.kind === "markdown" ? code : `\`\`\`${art.codeLang}\n${code}\n\`\`\``,
        unitIndex: currentUnit,
        sourceType: "ai_chat",
        tags: ["artifact", art.kind],
      });
      return Boolean(saved);
    },
    [currentUnit, onSaveToNote]
  );

  return { handleAskAiFixError, handleRefineArtifact, handleSaveArtifactToNote };
}

export function AIChatPanelDrawers(props: {
  videoStudy: boolean;
  hasTranscript: boolean;
  currentUnit: number;
  currentUnitLabel?: string;
  locale: "vi" | "en";
  theme: string;
  chat: ReturnType<typeof useChatSession>;
  artifactStudio: ReturnType<typeof useArtifactStudio>;
  workspaceFiles: ReturnType<typeof useWorkspaceFiles>;
  sandboxOpen: boolean;
  showPinnedArtifact: boolean;
  showPinnedSandbox: boolean;
  canPinColumn: boolean;
  stickToBottomRef: React.RefObject<boolean>;
  scrollIfNearBottom: () => void;
  onSetPinnedArtifactColumn: (next: boolean) => void;
  onCloseSandbox: () => void;
  onAskAiFixError: (art: VersionedStudioArtifact, errorMessage: string) => void;
  onRefineArtifact: (
    art: VersionedStudioArtifact,
    instruction: string,
    latestCode: string
  ) => void;
  onSaveToNote?: (art: VersionedStudioArtifact, code: string) => Promise<boolean>;
}) {
  const {
    videoStudy,
    hasTranscript,
    currentUnit,
    currentUnitLabel,
    locale,
    theme,
    chat,
    artifactStudio,
    workspaceFiles,
    sandboxOpen,
    showPinnedArtifact,
    showPinnedSandbox,
    canPinColumn,
    stickToBottomRef,
    scrollIfNearBottom,
  } = props;

  return (
    <>
      {artifactStudio.open && (
        <ArtifactDrawer
          artifacts={artifactStudio.artifacts}
          activeArtifactId={artifactStudio.activeArtifactId}
          locale={locale}
          isDark={theme === "dark"}
          loadingFile={artifactStudio.loadingFile}
          inspectError={artifactStudio.inspectError}
          inline={!showPinnedArtifact}
          startContent={
            (!videoStudy || hasTranscript) && (
              <StudyMaterials
                video={videoStudy}
                range={currentUnitLabel}
                unit={currentUnit}
                busy={chat.streaming || !chat.activeSessionId}
                enabled={chat.providers.length > 0}
                generate={(prompt) => {
                  artifactStudio.setOpen(false);
                  stickToBottomRef.current = true;
                  void chat.sendMessage(prompt, {
                    overrideScope: "unit",
                    overrideUnit: currentUnit,
                    overrideSelection: null,
                    overrideImage: null,
                    preserveDraft: true,
                    onStreamChunk: scrollIfNearBottom,
                  });
                }}
              />
            )
          }
          pinnedColumn={showPinnedArtifact}
          canPinColumn={!videoStudy && canPinColumn}
          onTogglePinColumn={() => props.onSetPinnedArtifactColumn(!showPinnedArtifact)}
          draftStore={artifactStudio.draftStore}
          onCreate={artifactStudio.createArtifact}
          onSelectArtifact={artifactStudio.openArtifactById}
          onClose={() => artifactStudio.setOpen(false)}
          onAskAiFixError={props.onAskAiFixError}
          onRefineArtifact={props.onRefineArtifact}
          onSaveToNote={props.onSaveToNote}
          onSaveRevision={artifactStudio.saveUserRevision}
        />
      )}

      {sandboxOpen && !artifactStudio.open && (
        <SandboxDrawer
          sessionId={chat.activeSessionId || null}
          locale={locale}
          isDark={theme === "dark"}
          mode={showPinnedSandbox ? "pinned" : "inline"}
          ensureSession={chat.handleCreateSession}
          onFilesMutated={() => void workspaceFiles.refresh()}
          onAskAiPrompt={(prompt) => {
            props.onCloseSandbox();
            stickToBottomRef.current = true;
            void chat.sendMessage(prompt, { preserveDraft: true, onStreamChunk: scrollIfNearBottom });
          }}
          onClose={props.onCloseSandbox}
        />
      )}
    </>
  );
}
