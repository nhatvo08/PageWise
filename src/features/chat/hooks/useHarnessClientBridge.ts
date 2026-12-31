"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  subscribeHarnessAutoResume,
  subscribeTurnRewound,
  subscribeWorkspaceNavigate,
} from "../harness-events";

/**
 * Connects a chat surface (Standalone, Reader, or Course) to:
 * 1. True Pause -> Execute -> Auto-Resume continuation turns
 * 2. Unified Turn Rewind notifications (refresh session + restore composer prompt)
 * 3. Cross-app internal workspace route navigation triggered by `navigate_workspace_route`
 */
export function useHarnessClientBridge(args: {
  sessionId: string | null;
  streaming: boolean;
  onAutoResume: (prompt: string) => void;
  onTurnRewound?: (detail: { checkpointId: string; restoredPrompt?: string }) => void;
}) {
  const router = useRouter();
  const { sessionId, streaming, onAutoResume, onTurnRewound } = args;

  useEffect(() => {
    return subscribeHarnessAutoResume((detail) => {
      if (streaming) return;
      if (detail.sessionId && sessionId && detail.sessionId !== sessionId) return;
      onAutoResume(detail.prompt);
    });
  }, [onAutoResume, sessionId, streaming]);

  useEffect(() => {
    if (!onTurnRewound) return;
    return subscribeTurnRewound((detail) => {
      if (sessionId && detail.sessionId !== sessionId) return;
      onTurnRewound({
        checkpointId: detail.checkpointId,
        restoredPrompt: detail.restoredPrompt,
      });
    });
  }, [onTurnRewound, sessionId]);

  useEffect(() => {
    return subscribeWorkspaceNavigate((detail) => {
      router.push(detail.route);
    });
  }, [router]);
}
