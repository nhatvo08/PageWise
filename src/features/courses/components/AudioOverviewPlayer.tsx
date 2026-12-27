"use client";

import { usePreferences, usePreferenceDefault } from "@/features/settings";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {AudioToolbar} from "./AudioToolbar";
import { MapPin, MessageSquare } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { AudioOverviewPayload, CourseStudioItem, CrossDocCitation } from "../schemas";
import {HostDiscussion,HostReplies} from "./HostDiscussion";
import { PlaybackControls } from "./PlaybackControls";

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

function speakSpeechTurn(params: {
  turn: AudioOverviewPayload["turns"][number];
  targetLang: string;
  rate: number;
  token: number;
  speechTokenRef: React.MutableRefObject<number>;
  speechRunningRef: React.MutableRefObject<boolean>;
  onNext: () => void;
  onStop: () => void;
}) {
  const {
    turn,
    targetLang,
    rate,
    token,
    speechTokenRef,
    speechRunningRef,
    onNext,
    onStop,
  } = params;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(turn.text);
  utter.lang = targetLang;
  utter.rate = rate;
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

  utter.onend = () => {
    if (token !== speechTokenRef.current) return;
    if (speechRunningRef.current) onNext();
  };
  utter.onerror = (e) => {
    if (token !== speechTokenRef.current) return;
    if (e.error === "canceled" || e.error === "interrupted") return;
    speechRunningRef.current = false;
    onStop();
  };
  window.speechSynthesis.speak(utter);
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

  const position =
    hasStudioAudio && duration
      ? Math.min(turns.length - 1, Math.floor((currentTime / duration) * turns.length))
      : activeTurnIdx;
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
    if (audioRef.current) audioRef.current.pause();
    stopSpeech();
    setCurrentTime(0);
    setDuration(0);
    setActiveTurnIdx(0);
  }, [stopSpeech]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.pause();
    setCurrentTime(0);
    setDuration(0);
    setActiveTurnIdx(0);
    setPlaying(false);
    setActionError(null);
    const audioEl = audioRef.current;
    return () => {
      if (audioEl) audioEl.pause();
      stopSpeech();
    };
  }, [stopSpeech, item.id]);

  useEffect(() => {
    speedRef.current = speed;
    if (audioRef.current) audioRef.current.playbackRate = speed;
  }, [speed]);

  const speakTurnAt = useCallback(
    (idx: number) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
      if (idx < 0 || idx >= turns.length) {
        stopSpeech();
        setActiveTurnIdx(0);
        return;
      }
      const token = ++speechTokenRef.current;
      const targetLang = (payload.locale || locale) === "vi" ? "vi-VN" : "en-US";
      setActiveTurnIdx(idx);
      speakSpeechTurn({
        turn: turns[idx],
        targetLang,
        rate: speedRef.current,
        token,
        speechTokenRef,
        speechRunningRef,
        onNext: () => speakTurnAt(idx + 1),
        onStop: () => setPlaying(false),
      });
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
      <AudioToolbar {...{resetPlayback,onBack,hasStudioAudio,audioUrl,onExpandFocus,onDelete,item,setActionError}}/>
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {actionError && (
          <div
            className="rounded-xl px-3 py-2 text-xs"
            style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
          >
            {actionError}
          </div>
        )}
        <PlaybackControls {...{
          hasStudioAudio, t, item, payload, audioRef, audioUrl, setCurrentTime, setDuration,
          setPlaying, activeTurnIdx, setActiveTurnIdx, playing, speakTurnAt, handleTogglePlay,
          turns, duration, currentTime, locale, speed, setSpeed, converting, setConverting,
          setActionError, onConvertToSource, exporting, setExporting, onExportToNotes,
        }} />

        <HostDiscussion
          item={item}
          turn={position}
          pause={() => { if (playing) handleTogglePlay(); }}
          resume={() => { if (!playing) handleTogglePlay(); }}
        />

        <AudioTranscriptSection
          t={t}
          locale={locale}
          item={item}
          turns={turns}
          hosts={hosts}
          playing={playing}
          position={position}
          hasStudioAudio={hasStudioAudio}
          duration={duration}
          audioRef={audioRef}
          citationByIndex={citationByIndex}
          setActiveTurnIdx={setActiveTurnIdx}
          speakTurnAt={speakTurnAt}
          onInspectCitation={onInspectCitation}
          resetPlayback={resetPlayback}
          onAskChat={onAskChat}
        />
      </div>
    </div>
  );
}

function AudioTranscriptSection({
  t,
  locale,
  item,
  turns,
  hosts,
  playing,
  position,
  hasStudioAudio,
  duration,
  audioRef,
  citationByIndex,
  setActiveTurnIdx,
  speakTurnAt,
  onInspectCitation,
  resetPlayback,
  onAskChat,
}: {
  t: ReturnType<typeof useApp>["t"];
  locale: ReturnType<typeof useApp>["locale"];
  item: CourseStudioItem;
  turns: AudioOverviewPayload["turns"];
  hosts: { a: string; b: string };
  playing: boolean;
  position: number;
  hasStudioAudio: boolean;
  duration: number;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  citationByIndex: Map<number, CrossDocCitation>;
  setActiveTurnIdx: (idx: number) => void;
  speakTurnAt: (idx: number) => void;
  onInspectCitation: (citation: CrossDocCitation) => void;
  resetPlayback: () => void;
  onAskChat: (prompt: string) => void;
}) {
  return (
    <div className="space-y-2">
      <div
        className="text-[11px] font-semibold uppercase tracking-wide"
        style={{ color: "var(--text-muted)" }}
      >
        {t("nbAudioTranscript")} ({turns.length})
      </div>

      <div className="space-y-2">
        {turns.map((turn, idx) => {
          const isActive = playing && position === idx;
          const speakerName = turn.speaker === "A" ? hosts.a : hosts.b;
          const citation = turn.citationIndex
            ? citationByIndex.get(turn.citationIndex)
            : undefined;

          return (
            <div
              key={idx}
              onClick={() => {
                if (hasStudioAudio && audioRef.current) {
                  audioRef.current.currentTime = (duration * idx) / turns.length;
                }
                if (!hasStudioAudio) {
                  setActiveTurnIdx(idx);
                  if (playing) speakTurnAt(idx);
                }
              }}
              className="rounded-xl border p-3 space-y-1.5 text-xs transition-colors"
              style={{
                backgroundColor: isActive ? "var(--accent-soft)" : "var(--bg-primary)",
                borderColor: isActive ? "var(--accent)" : "var(--border-subtle)",
                cursor: hasStudioAudio ? "default" : "pointer",
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="font-bold text-[11px]"
                  style={{ color: turn.speaker === "A" ? "var(--accent)" : "var(--text-primary)" }}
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
                      style={{ backgroundColor: "var(--accent-soft)", color: "var(--accent)" }}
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
              <HostReplies item={item} index={idx} inspect={onInspectCitation} />
            </div>
          );
        })}
      </div>
    </div>
  );
}
