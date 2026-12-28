"use client";

export interface HarnessAutoResumeDetail {
  runId: string;
  sessionId?: string | null;
  prompt: string;
}

export interface WorkspaceNavigateDetail {
  route: string;
  label?: string;
}

const AUTO_RESUME_EVENT = "pagewise:harness-auto-resume";
const NAVIGATE_EVENT = "pagewise:workspace-navigate";

export function dispatchHarnessAutoResume(detail: HarnessAutoResumeDetail): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<HarnessAutoResumeDetail>(AUTO_RESUME_EVENT, { detail }));
}

export function subscribeHarnessAutoResume(
  handler: (detail: HarnessAutoResumeDetail) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = (ev: Event) => {
    const detail = (ev as CustomEvent<HarnessAutoResumeDetail>).detail;
    if (detail?.prompt) handler(detail);
  };
  window.addEventListener(AUTO_RESUME_EVENT, listener);
  return () => window.removeEventListener(AUTO_RESUME_EVENT, listener);
}

export function dispatchWorkspaceNavigate(detail: WorkspaceNavigateDetail): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<WorkspaceNavigateDetail>(NAVIGATE_EVENT, { detail }));
}

export function subscribeWorkspaceNavigate(
  handler: (detail: WorkspaceNavigateDetail) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = (ev: Event) => {
    const detail = (ev as CustomEvent<WorkspaceNavigateDetail>).detail;
    if (detail?.route && detail.route.startsWith("/") && !detail.route.startsWith("//")) {
      handler(detail);
    }
  };
  window.addEventListener(NAVIGATE_EVENT, listener);
  return () => window.removeEventListener(NAVIGATE_EVENT, listener);
}
