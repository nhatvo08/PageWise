"use client";

import dynamic from "next/dynamic";
import { forwardRef } from "react";
import type {
  ObsidianEditorHandle,
  ObsidianEditorProps,
  ObsidianViewMode,
} from "./ObsidianEditor";

const DynamicObsidianEditor = dynamic(
  () => import("./ObsidianEditor").then((m) => m.ObsidianEditor),
  {
    ssr: false,
    loading: () => (
      <div
        className="flex h-full min-h-[200px] flex-col gap-3 p-4 animate-pulse"
        style={{ backgroundColor: "var(--bg-primary)" }}
        aria-busy="true"
      >
        <div
          className="h-7 w-full rounded-lg"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        />
        <div
          className="h-4 w-3/4 rounded"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        />
        <div
          className="h-4 w-11/12 rounded"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        />
        <div
          className="h-4 w-2/3 rounded"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        />
      </div>
    ),
  }
);

export const LazyObsidianEditor = forwardRef<
  ObsidianEditorHandle,
  ObsidianEditorProps
>(function LazyObsidianEditor(props, ref) {
  return <DynamicObsidianEditor {...props} editorRef={ref} />;
});

export type { ObsidianEditorHandle, ObsidianEditorProps, ObsidianViewMode };
