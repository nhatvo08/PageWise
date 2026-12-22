"use client";

import { useEffect, useState } from "react";
import type { ArtifactConsoleEntry } from "../components/ArtifactConsoleDrawer";

export function useArtifactConsole(id?: string) {
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [consoleEntries, setConsoleEntries] = useState<ArtifactConsoleEntry[]>([]);
  const [runtimeErrors, setRuntimeErrors] = useState<string[]>([]);
  useEffect(() => {
    setConsoleOpen(false);
    setConsoleEntries([]);
    setRuntimeErrors([]);
  }, [id]);

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      const data = e.data as
        | {
            __pwArtifactEvent?: boolean;
            __pwArtifactError?: boolean;
            artifactId?: string;
            level?: "log" | "warn" | "error";
            message?: string;
            ts?: number;
          }
        | undefined;
      if (
        (!data?.__pwArtifactEvent && !data?.__pwArtifactError) ||
        typeof data.message !== "string" || !data.message ||
        !id ||
        data.artifactId !== id
      ) {
        return;
      }
      const level =
        data.level === "warn" || data.level === "error"
          ? data.level
          : data.__pwArtifactError
            ? "error"
            : "log";
      setConsoleEntries((prev) => [
        ...prev.slice(-79),
        { level, message: data.message!, ts: data.ts ?? Date.now() },
      ]);
      if (level === "error") {
        setRuntimeErrors((prev) =>
          prev.includes(data.message!) ? prev : [...prev.slice(-3), data.message!]
        );
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [id]);

  return { consoleOpen, setConsoleOpen, consoleEntries, setConsoleEntries, runtimeErrors, setRuntimeErrors };
}
