"use client";

import React from "react";
import {
  BookPlus, Check, FileOutput, Headphones, Loader2, Pause, Play, SkipBack, SkipForward,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { AudioOverviewPayload, CourseStudioItem } from "../schemas";
import type { AudioDialogueTurn } from "../schemas";

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

interface PlaybackControlsProps {
  hasStudioAudio: boolean;
  t: ReturnType<typeof useApp>["t"];
  item: CourseStudioItem;
  payload: Partial<AudioOverviewPayload>;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  audioUrl: string;
  setCurrentTime: React.Dispatch<React.SetStateAction<number>>;
  setDuration: React.Dispatch<React.SetStateAction<number>>;
  setPlaying: React.Dispatch<React.SetStateAction<boolean>>;
  activeTurnIdx: number;
  setActiveTurnIdx: React.Dispatch<React.SetStateAction<number>>;
  playing: boolean;
  speakTurnAt: (idx: number) => void;
  handleTogglePlay: () => void;
  turns: AudioDialogueTurn[];
  duration: number;
  currentTime: number;
  locale: "vi" | "en";
  speed: number;
  setSpeed: (value: number | ((prev: number) => number)) => void;
  converting: boolean;
  setConverting: React.Dispatch<React.SetStateAction<boolean>>;
  setActionError: React.Dispatch<React.SetStateAction<string | null>>;
  onConvertToSource: (itemId: string) => Promise<void>;
  exporting: boolean;
  setExporting: React.Dispatch<React.SetStateAction<boolean>>;
  onExportToNotes: (itemId: string) => Promise<void>;
}

export function PlaybackControls({
  hasStudioAudio, t, item, payload, audioRef, audioUrl, setCurrentTime, setDuration,
  setPlaying, activeTurnIdx, setActiveTurnIdx, playing, speakTurnAt, handleTogglePlay, turns,
  duration, currentTime, locale, speed, setSpeed, converting, setConverting, setActionError,
  onConvertToSource, exporting, setExporting, onExportToNotes,
}: PlaybackControlsProps) {
  return (
    <div
      className="rounded-2xl border p-4 space-y-3"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1 min-w-0">
          <span
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase"
            style={{
              backgroundColor: "var(--accent-soft)",
              color: "var(--accent)",
            }}
          >
            <Headphones className="h-3 w-3" />
            <span>
              {hasStudioAudio
                ? t("nbAudioStudioVoice")
                : t("nbAudioBrowserVoice")}
            </span>
          </span>
          <h3 className="text-sm font-bold leading-snug">{item.title}</h3>
          {payload.summary && (
            <p
              className="text-xs leading-relaxed"
              style={{ color: "var(--text-secondary)" }}
            >
              {payload.summary}
            </p>
          )}
        </div>
      </div>

      {hasStudioAudio && (
        <audio
          ref={audioRef}
          src={audioUrl}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
          onEnded={() => setPlaying(false)}
        />
      )}

      {/* Transport Controls */}
      <div className="flex items-center gap-2.5 pt-1">
        {!hasStudioAudio && (
          <button
            type="button"
            disabled={activeTurnIdx <= 0}
            onClick={() => {
              const prev = Math.max(0, activeTurnIdx - 1);
              setActiveTurnIdx(prev);
              if (playing) speakTurnAt(prev);
            }}
            className="rounded-full border p-1.5 cursor-pointer disabled:opacity-35"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={handleTogglePlay}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full cursor-pointer shadow-sm"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {playing ? (
            <Pause className="h-4 w-4 fill-current" />
          ) : (
            <Play className="h-4 w-4 fill-current ml-0.5" />
          )}
        </button>

        {!hasStudioAudio && (
          <button
            type="button"
            disabled={activeTurnIdx >= turns.length - 1}
            onClick={() => {
              const next = Math.min(turns.length - 1, activeTurnIdx + 1);
              setActiveTurnIdx(next);
              if (playing) speakTurnAt(next);
            }}
            className="rounded-full border p-1.5 cursor-pointer disabled:opacity-35"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
        )}

        {hasStudioAudio ? (
          <div className="flex-1 space-y-1">
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.1}
              value={currentTime}
              onChange={(e) => {
                const next = Number(e.target.value);
                setCurrentTime(next);
                if (audioRef.current) audioRef.current.currentTime = next;
              }}
              className="w-full cursor-pointer"
            />
            <div
              className="flex justify-between text-[10px]"
              style={{ color: "var(--text-muted)" }}
            >
              <span>{formatSeconds(currentTime)}</span>
              <span>{formatSeconds(duration)}</span>
            </div>
          </div>
        ) : (
          <div className="flex-1 text-[11px]" style={{ color: "var(--text-secondary)" }}>
            {locale === "vi"
              ? `Lượt ${Math.min(activeTurnIdx + 1, turns.length)}/${turns.length}`
              : `Turn ${Math.min(activeTurnIdx + 1, turns.length)}/${turns.length}`}
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            const idx = SPEEDS.indexOf(speed);
            setSpeed(SPEEDS[(idx + 1) % SPEEDS.length]);
          }}
          className="rounded-lg border px-2 py-1 text-[11px] font-bold cursor-pointer"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {speed}x
        </button>
      </div>

      {/* Convert / Export Actions */}
      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t text-[11px]" style={{ borderColor: "var(--border-subtle)" }}>
        <button
          type="button"
          disabled={converting}
          onClick={async () => {
            setConverting(true);
            setActionError(null);
            try {
              await onConvertToSource(item.id);
            } catch (err) {
              setActionError(
                err instanceof Error
                  ? err.message
                  : "Failed to convert to source"
              );
            } finally {
              setConverting(false);
            }
          }}
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium cursor-pointer"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {converting ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : item.convertedDocumentId ? (
            <Check className="h-3 w-3" />
          ) : (
            <BookPlus className="h-3 w-3" />
          )}
          <span>
            {item.convertedDocumentId
              ? t("nbConvertedToSource")
              : t("nbConvertToSource")}
          </span>
        </button>

        <button
          type="button"
          disabled={exporting}
          onClick={async () => {
            setExporting(true);
            setActionError(null);
            try {
              await onExportToNotes(item.id);
            } catch (err) {
              setActionError(
                err instanceof Error
                  ? err.message
                  : "Failed to export to notes"
              );
            } finally {
              setExporting(false);
            }
          }}
          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium cursor-pointer"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          {exporting ? (
            <Loader2 className="h-3 w-3 animate-spin" />
          ) : item.exportedNoteId ? (
            <Check className="h-3 w-3" />
          ) : (
            <FileOutput className="h-3 w-3" />
          )}
          <span>
            {item.exportedNoteId
              ? t("nbExportedToNotes")
              : t("nbExportToNotes")}
          </span>
        </button>
      </div>
    </div>
  );
}
