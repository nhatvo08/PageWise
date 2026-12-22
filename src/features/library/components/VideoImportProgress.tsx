"use client";

import { useApp } from "@/components/providers/AppProvider";
import { formatTimestamp } from "@/lib/adapters/subtitles";
import type { VideoProgress } from "../api";

export function VideoImportProgress({ progress, cancel }: {
  progress: VideoProgress | null;
  cancel: () => void;
}) {
  const { t } = useApp();
  if (!progress) return null;
  const { phase, completed, total } = progress;
  return (
    <div className="space-y-2 rounded-xl bg-accent-soft p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span role="status">
          {t(phase === "lookup" ? "videoLooking" : phase === "saving" ? "videoSaving" : "videoListening")}
          {total > 0 && <span className="ml-1 tabular-nums">{formatTimestamp(completed)} / {formatTimestamp(total)}</span>}
        </span>
        {phase !== "saving" && <button type="button" className="cursor-pointer text-accent underline" onClick={cancel}>
          {t("cancel")}
        </button>}
      </div>
      <progress aria-label={t("videoListening")} className="block h-1.5 w-full accent-accent"
        value={total ? completed : undefined} max={total || 1} />
    </div>
  );
}
