"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  subscribeHarnessAutoResume,
  subscribeWorkspaceNavigate,
} from "../harness-events";

/**
 * Connects a chat surface (Standalone, Reader, or Course) to:
 * 1. True Pause -> Execute -> Auto-Resume continuation turns
 * 2. Cross-app internal workspace route navigation triggered by `navigate_workspace_route`
 */
export function useHarnessClientBridge(args: {
  sessionId: string | null;
  streaming: boolean;
  onAutoResume: (prompt: string) => void;
}) {
  const router = useRouter();
  const { sessionId, streaming, onAutoResume } = args;

  useEffect(() => {
    return subscribeHarnessAutoResume((detail) => {
      if (streaming) return;
      if (detail.sessionId && sessionId && detail.sessionId !== sessionId) return;
      onAutoResume(detail.prompt);
    });
  }, [onAutoResume, sessionId, streaming]);

  useEffect(() => {
    return subscribeWorkspaceNavigate((detail) => {
      router.push(detail.route);
    });
  }, [router]);
}
