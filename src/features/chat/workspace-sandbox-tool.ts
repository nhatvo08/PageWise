import type { ToolSet } from "ai";
import {
  buildSandboxTools,
  buildUnifiedJsBridge,
  type SandboxLiveContext,
} from "@/features/sandbox/server";
import type { ChatGeneratedFilePart } from "./types";

/**
 * Unified Sandbox toolset entry point used by Standalone Chat, Reader Chat,
 * and Course Chat. Delegates to `@/features/sandbox/server` while preserving
 * backward-compatible tool names (`run_workspace_js`, `run_workspace_python`).
 */
export function buildWorkspaceSandboxTool(args: {
  sessionId?: string | null;
  projectId?: string | null;
  locale: "vi" | "en";
}): ToolSet {
  const { sessionId, projectId, locale } = args;
  if (!sessionId) return {};
  const liveHolder: SandboxLiveContext = {};
  return buildSandboxTools({
    sessionId,
    projectId,
    locale,
    live: liveHolder,
  });
}

export function workspaceBridge({
  sessionId,
  projectId,
}: {
  sessionId?: string | null;
  projectId?: string | null;
}) {
  const generatedFiles: ChatGeneratedFilePart[] = [];
  if (!sessionId) {
    return {
      bridge: {
        list: () => [],
        readText: (p: string) => {
          throw new Error(`Workspace file not found: ${p}`);
        },
        writeOutput: () => {
          throw new Error("No active session for workspace output.");
        },
      },
      generatedFiles,
    };
  }
  const { bridge, generatedFiles: created } = buildUnifiedJsBridge({ sessionId, projectId });
  return { bridge, generatedFiles: created };
}
