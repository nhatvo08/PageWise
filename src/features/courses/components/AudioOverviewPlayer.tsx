"use client";

import { usePreferences, usePreferenceDefault } from "@/features/settings";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  BookPlus,
  Check,
  Download,
  FileOutput,
  Headphones,
  Loader2,
  MapPin,
  Maximize2,
  MessageSquare,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type {
  AudioOverviewPayload,
  CourseStudioItem,
  CrossDocCitation,
} from "../schemas";

interface AudioOverviewPlayerProps {
  courseId: string;
  item: CourseStudioItem;
  onBack: () => void;
  onExpandFocus?: () => void;
  onDelete: (itemId: string) => Promise<void>;
  onConvertToSource: (itemId: string) => Promise<void>;
  onExportToNotes: (itemId: string) => Promise<void>;
  onInspectCitation: (citation: CrossDocCitation) => void;
  onAskChat: (prompt: string) => void;
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

function formatSeconds(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function AudioOverviewPlayer({
  courseId,
  item,
  onBack,
  onExpandFocus,
  onDelete,
  onConvertToSource,
  onExportToNotes,
  onInspectCitation,
  onAskChat,
}: AudioOverviewPlayerProps) {
  const { locale, t } = useApp();
  const payload = item.payload as unknown as Partial<AudioOverviewPayload>;
  const turns = useMemo(() => payload.turns ?? [], [payload.turns]);
  const hosts = payload.hosts ?? {
    a: locale === "vi" ? "Minh" : "Alex",
    b: locale === "vi" ? "Linh" : "Maya",
  };
  const hasStudioAudio = Boolean(item.audioFilePath);
  const audioUrl = `/api/courses/${encodeURIComponent(courseId)}/studio/${encodeURIComponent(item.id)}/audio`;

  // File audio state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [speed, setSpeed] = usePreferenceDefault(usePreferences().knowledgeWorkspaceSettings.courseDefaultAudioRate);

  // Web Speech fallback state
  const [activeTurnIdx, setActiveTurnIdx] = useState<number>(0);
  const speechRunningRef = useRef(false);
  const speechTokenRef = useRef(0);
  const speedRef = useRef(speed);

  // Action states
  const [converting, setConverting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const stopSpeech = useCallback(() => {
    speechTokenRef.current += 1;
    speechRunningRef.current = false;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setPlaying(false);
  }, []);

  const resetPlayback = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    stopSpeech();
    setCurrentTime(0);
    setDuration(0);
    setActiveTurnIdx(0);
  }, [stopSpeech]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setCurrentTime(0);
    setDuration(0);
    setActiveTurnIdx(0);
    setPlaying(false);
    setActionError(null);
    const audioEl = audioRef.current;
    return () => {
      if (audioEl) {
        audioEl.pause();
      }
      stopSpeech();
    };
  }, [stopSpeech, item.id]);

  useEffect(() => {
    speedRef.current = speed;
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed]);

  const speakTurnAt = useCallback(
    (idx: number) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        return;
      }
      if (idx < 0 || idx >= turns.length) {
        stopSpeech();
        setActiveTurnIdx(0);
        return;
      }
      const turn = turns[idx];
      const token = ++speechTokenRef.current;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(turn.text);
      const targetLang = (payload.locale || locale) === "vi" ? "vi-VN" : "en-US";
      utter.lang = targetLang;
      utter.rate = speedRef.current;
      utter.pitch = turn.speaker === "A" ? 0.95 : 1.12;

      const voices = window.speechSynthesis.getVoices();
      const matching = voices.filter((v) =>
        v.lang.toLowerCase().startsWith(targetLang.slice(0, 2))
      );
      if (matching.length >= 2) {
        utter.voice = turn.speaker === "A" ? matching[0] : matching[1];
      } else if (matching.length === 1) {
        utter.voice = matching[0];
      }

      setActiveTurnIdx(idx);
      utter.onend = () => {
        if (token !== speechTokenRef.current) return;
        if (speechRunningRef.current) {
          speakTurnAt(idx + 1);
        }
      };
      utter.onerror = (e) => {
        if (token !== speechTokenRef.current) return;
        if (e.error === "canceled" || e.error === "interrupted") return;
        speechRunningRef.current = false;
        setPlaying(false);
      };
      window.speechSynthesis.speak(utter);
    },
    [locale, payload.locale, stopSpeech, turns]
  );

  const handleTogglePlay = () => {
    if (hasStudioAudio && audioRef.current) {
      if (playing) {
        audioRef.current.pause();
        setPlaying(false);
      } else {
        audioRef.current.playbackRate = speedRef.current;
        void audioRef.current
          .play()
          .then(() => setPlaying(true))
          .catch(() => setPlaying(false));
      }
      return;
    }

    // Browser Web Speech playback
    if (playing) {
      stopSpeech();
    } else if (turns.length > 0) {
      speechRunningRef.current = true;
      setPlaying(true);
      speakTurnAt(activeTurnIdx);
    }
  };

  const citationByIndex = useMemo(() => {
    const map = new Map<number, CrossDocCitation>();
    item.citations.forEach((c, idx) => map.set(c.index ?? idx + 1, c));
    return map;
  }, [item.citations]);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header Toolbar */}
      <div
        className="flex items-center justify-between gap-2 border-b px-3 py-2"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <button
          type="button"
          onClick={() => {
            resetPlayback();
            onBack();
          }}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium cursor-pointer"
          style={{ backgroundColor: "var(--bg-secondary)" }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Studio</span>
        </button>

        <div className="flex items-center gap-1">
          {hasStudioAudio && (
            <a
              href={`${audioUrl}?download=1`}
              className="rounded-lg p-1.5 hover:opacity-80"
              style={{ color: "var(--text-secondary)" }}
              title="Download Audio"
            >
              <Download className="h-3.5 w-3.5" />
            </a>
          )}
          {onExpandFocus && (
            <button
              type="button"
              onClick={onExpandFocus}
              className="rounded-lg p-1.5 cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
              title={t("nbFocusView")}
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={async () => {
              resetPlayback();
              setActionError(null);
              try {
                await onDelete(item.id);
              } catch (err) {
                setActionError(
                  err instanceof Error
                    ? err.message
                    : "Failed to delete audio overview"
                );
              }
            }}
            className="rounded-lg p-1.5 cursor-pointer"
            style={{ color: "var(--danger)" }}
            title={t("delete")}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Scrollable Content */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {actionError && (
          <div
            className="rounded-xl px-3 py-2 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            {actionError}
          </div>
        )}
        {/* Podcast Player Card */}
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

        {/* Interactive 2-Host Transcript */}
        <div className="space-y-2">
          <div
            className="text-[11px] font-semibold uppercase tracking-wide"
            style={{ color: "var(--text-muted)" }}
          >
            {t("nbAudioTranscript")} ({turns.length})
          </div>

          <div className="space-y-2">
            {turns.map((turn, idx) => {
              const isActive = !hasStudioAudio && playing && activeTurnIdx === idx;
              const speakerName = turn.speaker === "A" ? hosts.a : hosts.b;
              const citation = turn.citationIndex
                ? citationByIndex.get(turn.citationIndex)
                : undefined;

              return (
                <div
                  key={idx}
                  onClick={() => {
                    if (!hasStudioAudio) {
                      setActiveTurnIdx(idx);
                      if (playing) speakTurnAt(idx);
                    }
                  }}
                  className="rounded-xl border p-3 space-y-1.5 text-xs transition-colors"
                  style={{
                    backgroundColor: isActive
                      ? "var(--accent-soft)"
                      : "var(--bg-primary)",
                    borderColor: isActive
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    cursor: hasStudioAudio ? "default" : "pointer",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="font-bold text-[11px]"
                      style={{
                        color:
                          turn.speaker === "A"
                            ? "var(--accent)"
                            : "var(--text-primary)",
                      }}
                    >
                      {speakerName}
                    </span>

                    <div className="flex items-center gap-1.5">
                      {citation && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onInspectCitation(citation);
                          }}
                          className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
                          style={{
                            backgroundColor: "var(--accent-soft)",
                            color: "var(--accent)",
                          }}
                        >
                          <MapPin className="h-2.5 w-2.5" />
                          <span>[{turn.citationIndex}]</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          resetPlayback();
                          onAskChat(
                            locale === "vi"
                              ? `Trong Podcast "${item.title}", ${speakerName} nói: "${turn.text}". Hãy giải thích sâu hơn và cho ví dụ minh họa cụ thể từ nguồn tài liệu.`
                              : `In the Audio Overview "${item.title}", ${speakerName} said: "${turn.text}". Explain this deeper with concrete examples from the sources.`
                          );
                        }}
                        className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] cursor-pointer hover:opacity-80"
                        style={{
                          backgroundColor: "var(--bg-secondary)",
                          color: "var(--text-secondary)",
                        }}
                        title={t("nbAskAboutThis")}
                      >
                        <MessageSquare className="h-2.5 w-2.5" />
                        <span>{t("nbAskAboutThis")}</span>
                      </button>
                    </div>
                  </div>

                  <p className="leading-relaxed">{turn.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
