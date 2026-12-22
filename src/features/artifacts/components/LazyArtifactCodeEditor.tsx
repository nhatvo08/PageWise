"use client";

import dynamic from "next/dynamic";

export const LazyArtifactCodeEditor = dynamic(
  () => import("./ArtifactCodeEditor").then((m) => m.ArtifactCodeEditor),
  {
    ssr: false,
    loading: () => (
      <div
        className="flex h-full min-h-[200px] flex-col gap-2.5 p-4 animate-pulse"
        style={{ backgroundColor: "var(--bg-primary)" }}
        aria-busy="true"
      >
        <div
          className="h-4 w-2/3 rounded"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        />
        <div
          className="h-4 w-5/6 rounded"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        />
        <div
          className="h-4 w-1/2 rounded"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        />
      </div>
    ),
  }
);
