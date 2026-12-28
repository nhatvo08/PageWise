"use client";

export interface SandboxChangedDetail {
  sessionId?: string | null;
  reason?: string;
}

export interface OpenSandboxDetail {
  sessionId?: string | null;
  entryFile?: string;
  mode?: "ide" | "notebook";
  outputTab?: "console" | "preview" | "charts" | "sql" | "terminal" | "history";
}

const CHANGED_EVENT = "pagewise:sandbox-changed";
const OPEN_EVENT = "pagewise:sandbox-open";

export function dispatchSandboxChanged(detail: SandboxChangedDetail = {}): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<SandboxChangedDetail>(CHANGED_EVENT, { detail }));
}

export function dispatchOpenSandbox(detail: OpenSandboxDetail = {}): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<OpenSandboxDetail>(OPEN_EVENT, { detail }));
}

export function subscribeSandboxChanged(
  handler: (detail: SandboxChangedDetail) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = (ev: Event) => {
    handler((ev as CustomEvent<SandboxChangedDetail>).detail ?? {});
  };
  window.addEventListener(CHANGED_EVENT, listener);
  return () => window.removeEventListener(CHANGED_EVENT, listener);
}

export function subscribeOpenSandbox(
  handler: (detail: OpenSandboxDetail) => void
): () => void {
  if (typeof window === "undefined") return () => {};
  const listener = (ev: Event) => {
    handler((ev as CustomEvent<OpenSandboxDetail>).detail ?? {});
  };
  window.addEventListener(OPEN_EVENT, listener);
  return () => window.removeEventListener(OPEN_EVENT, listener);
}
