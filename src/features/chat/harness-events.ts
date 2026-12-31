"use client";

export interface HarnessAutoResumeDetail {
  runId: string;
  sessionId?: string | null;
  prompt: string;
}

export interface HarnessStatefulResumeDetail {
  runId: string;
  sessionId?: string | null;
  assistantMessageId?: string;
  endpoint: string;
  body: Record<string, unknown>;
  fallbackPrompt?: string;
  /** Optional already-opened NDJSON continuation Response to consume in-place */
  response?: Response;
  /** Optional question part update to reflect immediately in client state */
  answeredQuestion?: {
    partId: string;
    runId: string;
    status: "answered" | "dismissed";
    answers: Record<string, string[]>;
  };
}

export interface HarnessTurnRewoundDetail {
  sessionId: string;
  checkpointId: string;
  restoredPrompt?: string;
}

export interface WorkspaceNavigateDetail {
  route: string;
  label?: string;
}

const AUTO_RESUME_EVENT = "pagewise:harness-auto-resume";
const STATEFUL_RESUME_EVENT = "pagewise:harness-stateful-resume";
const TURN_REWOUND_EVENT = "pagewise:harness-turn-rewound";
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

export function dispatchHarnessStatefulResume(detail: HarnessStatefulResumeDetail): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<HarnessStatefulResumeDetail>(STATEFUL_RESUME_EVENT, { detail })
  );
}

export function subscribeHarnessStatefulResume(
  handler: (detail: HarnessStatefulResumeDetail) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = (ev: Event) => {
    const detail = (ev as CustomEvent<HarnessStatefulResumeDetail>).detail;
    if (detail?.runId && detail?.endpoint) handler(detail);
  };
  window.addEventListener(STATEFUL_RESUME_EVENT, listener);
  return () => window.removeEventListener(STATEFUL_RESUME_EVENT, listener);
}

export function dispatchTurnRewound(detail: HarnessTurnRewoundDetail): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<HarnessTurnRewoundDetail>(TURN_REWOUND_EVENT, { detail }));
}

export function subscribeTurnRewound(
  handler: (detail: HarnessTurnRewoundDetail) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = (ev: Event) => {
    const detail = (ev as CustomEvent<HarnessTurnRewoundDetail>).detail;
    if (detail?.sessionId) handler(detail);
  };
  window.addEventListener(TURN_REWOUND_EVENT, listener);
  return () => window.removeEventListener(TURN_REWOUND_EVENT, listener);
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
