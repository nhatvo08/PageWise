"use client";

import dynamic from "next/dynamic";

export const CrossDocSynthesisPanel = dynamic(
  () =>
    import("../CrossDocSynthesisPanel").then((m) => m.CrossDocSynthesisPanel),
  {
    ssr: false,
    loading: () => (
      <div
        className="h-full w-full animate-pulse rounded-xl"
        style={{ backgroundColor: "var(--bg-secondary)" }}
      />
    ),
  }
);

export const VaultGraphView = dynamic(
  () => import("../graph/VaultGraphView").then((m) => m.VaultGraphView),
  {
    ssr: false,
    loading: () => (
      <div
        className="h-full w-full animate-pulse"
        style={{ backgroundColor: "var(--bg-secondary)" }}
      />
    ),
  }
);

export const CanvasWorkspace = dynamic(
  () => import("../canvas/CanvasWorkspace").then((m) => m.CanvasWorkspace),
  {
    ssr: false,
    loading: () => (
      <div
        className="h-full w-full animate-pulse"
        style={{ backgroundColor: "var(--bg-secondary)" }}
      />
    ),
  }
);

export const VAULT_LAYOUT_KEY = "pw_vault_layout_v1";
