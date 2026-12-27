"use client";

import { usePreferences, usePreferenceDefault } from "@/features/settings";
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { MarkdownViewerProps } from "./MarkdownViewer";
import { localVideoPlayer } from "./local-video-player";
import { loadPlayer, type VideoPlayer } from "./youtube-player";
import {
  playbackBoundary, playbackFailure, resolvePosition, sectionAt, videoTimeline, type PendingSeek, type PlaybackMode,
} from "./video-timeline";

type PlaybackProps = Pick<MarkdownViewerProps, "sections" | "navigationRequest" | "currentUnit" | "onUnitChange">;

interface CueSyncState {
  active: HTMLElement | undefined;
  loadingUnit: number | undefined;
  lastRenderedTime: number | undefined;
}

function usePlayerSessionEffect(params: {
  open: boolean;
  videoId: string;
  generation: number;
  localFile: File | null;
  standardEmbed: boolean;
  container: RefObject<HTMLDivElement | null>;
  player: RefObject<VideoPlayer | null>;
  pending: RefObject<PendingSeek | null>;
  position: RefObject<number>;
  playOnReady: RefObject<boolean>;
  sync: RefObject<() => void>;
  retried: RefObject<boolean>;
  initialStart: RefObject<number>;
  setReady: (v: boolean) => void;
  setFailure: (v: number | null) => void;
  setBuffering: (v: boolean) => void;
  setRecovering: (v: boolean) => void;
  setRetryAt: (v: number | null) => void;
  setOpen: (v: boolean) => void;
  setGeneration: React.Dispatch<React.SetStateAction<number>>;
}) {
  const {
    open, videoId, generation, localFile, standardEmbed, container, player, pending, position,
    playOnReady, sync, retried, initialStart, setReady, setFailure, setBuffering, setRecovering,
    setRetryAt, setOpen, setGeneration,
  } = params;

  useEffect(() => {
    if (!open || !container.current) return;
    setReady(false);
    setFailure(null);
    setBuffering(false);
    const root = container.current;
    let disposed = false;
    let instance: VideoPlayer | undefined;
    let bufferTimer: number | undefined;
    let stableTimer: number | undefined;
    const start = pending.current?.time ?? initialStart.current;
    const fail = (code = 0) => {
      if (disposed) return;
      disposed = true;
      const { time, reload } = playbackFailure(code, retried.current, pending.current, position.current);
      player.current = null;
      if (reload && !localFile) {
        // Rebuild the failed media session once, starting at the requested position.
        // Repeating seekTo on a terminal iframe error leaves it stuck in buffering.
        retried.current = true;
        setRecovering(true);
        pending.current = { time, issuedAt: performance.now() };
        setGeneration(n => n + 1);
        return;
      }
      setRecovering(false);
      setFailure(code);
      setRetryAt(time);
      setOpen(false);
    };
    const timeout = window.setTimeout(() => fail(), 20000);
    const onStateChange = () => {
      if (disposed) return;
      clearTimeout(bufferTimer);
      clearTimeout(stableTimer);
      const state = instance?.getPlayerState();
      if (state === 3) {
        bufferTimer = window.setTimeout(() => setBuffering(true), 1800);
      } else setBuffering(false);
      if (state === 1) {
        playOnReady.current = true;
        setRecovering(false);
        stableTimer = window.setTimeout(() => { retried.current = false; }, 3000);
      }
      if (state === 2) playOnReady.current = false;
      sync.current();
    };
    const onReady = () => {
      clearTimeout(timeout);
      if (disposed || !instance) return;
      setReady(true);
      player.current = instance;
      if (pending.current) {
        pending.current.issuedAt = performance.now();
        if (localFile || pending.current.time !== Math.floor(start)) {
          instance.seekTo(pending.current.time, true);
        }
      }
      if (playOnReady.current && !disposed) instance.playVideo();
    };
    if (localFile) {
      instance = localVideoPlayer(root, localFile, onReady, onStateChange, () => fail(-1));
    } else loadPlayer().then(api => {
      if (disposed) return;
      const target = document.createElement("div");
      root.replaceChildren(target);
      instance = new api.Player(target, {
        videoId, host: standardEmbed ? "https://www.youtube.com" : "https://www.youtube-nocookie.com",
        width: "100%", height: "100%",
        playerVars: { start: Math.floor(start), playsinline: 1, origin: window.location.origin },
        events: {
          onError: event => fail(event.data),
          onAutoplayBlocked: () => { if (!disposed) setRecovering(false); },
          onStateChange, onReady,
        },
      });
    }).catch(() => fail());
    return () => {
      disposed = true;
      clearTimeout(stableTimer);
      clearTimeout(bufferTimer);
      clearTimeout(timeout);
      player.current = null;
      instance?.destroy();
      root.replaceChildren();
    };
  }, [
    open, videoId, generation, localFile, standardEmbed, container, player, pending, position,
    playOnReady, sync, retried, initialStart, setReady, setFailure, setBuffering, setRecovering,
    setRetryAt, setOpen, setGeneration,
  ]);
}

function checkPlaybackBoundary(params: {
  video: VideoPlayer | null;
  state: number | undefined;
  playing: boolean;
  waiting: boolean;
  time: number;
  timeline: ReturnType<typeof videoTimeline>;
  mode: PlaybackMode;
  target: number;
  inPractice: boolean;
  previous: RefObject<number | undefined>;
  heldAt: RefObject<number | null>;
  requestSeek: (time: number) => void;
}): boolean {
  const { video, state, playing, waiting, time, timeline, mode, target, inPractice, previous, heldAt, requestSeek } = params;
  if (!video || waiting || (!playing && state !== 0)) {
    previous.current = undefined;
    return false;
  }
  const action = playbackBoundary(timeline, mode, target, inPractice, previous.current, time);
  previous.current = time;
  // A pasted transcript can estimate its final cue past the actual video duration.
  if (action === "loop" || (state === 0 && mode === "repeat" && timeline[target])) {
    requestSeek(timeline[target].start);
    if (state === 0) video.playVideo();
    return true;
  }
  if (action === "pause") {
    heldAt.current = time;
    video.pauseVideo();
    return true;
  }
  return false;
}

function syncTranscriptCue(params: {
  root: HTMLElement;
  time: number;
  requested: PendingSeek | null;
  timeline: ReturnType<typeof videoTimeline>;
  sections: PlaybackProps["sections"];
  currentUnit: number;
  cueState: CueSyncState;
  onUnitChange: PlaybackProps["onUnitChange"];
  setPlaybackNav: (nav: PlaybackProps["navigationRequest"]) => void;
}) {
  const { root, time, requested, timeline, sections, currentUnit, cueState, onUnitChange, setPlaybackNav } = params;
  if (time === cueState.lastRenderedTime && cueState.active?.isConnected) return;
  cueState.lastRenderedTime = time;
  const index = sectionAt(timeline, time);
  const unit = sections[index].unitIndex;
  if (unit !== currentUnit) onUnitChange(unit);
  const section = root.querySelector<HTMLElement>('[data-unit-index="' + unit + '"]');
  if (!section && cueState.loadingUnit !== unit) {
    cueState.loadingUnit = unit;
    setPlaybackNav({ unitIndex: unit, nonce: Date.now() });
  }
  if (section) cueState.loadingUnit = undefined;
  const rows = section?.querySelectorAll<HTMLElement>("[data-cue]");
  const next = rows && Array.from(rows).findLast(row => Number(row.dataset.cue) <= time);
  if (next === cueState.active) return;
  cueState.active?.removeAttribute("aria-current");
  cueState.active = next;
  cueState.active?.setAttribute("aria-current", "true");
  if (cueState.active && root.clientHeight) {
    const bounds = root.getBoundingClientRect();
    const row = cueState.active.getBoundingClientRect();
    // Unit navigation may already have positioned this cue. Do not start
    // a competing scroll or recenter a visible row on every clock tick.
    if (row.top < bounds.top - 1 || row.bottom > bounds.bottom - 8) {
      const instant = requested || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      cueState.active.scrollIntoView({ block: "center", behavior: instant ? "instant" : "smooth" });
    }
  }
}

export function useVideoPlayback(videoId: string, {
  currentUnit = 1, sections, navigationRequest, onUnitChange,
}: PlaybackProps) {
  const timeline = useMemo(() => videoTimeline(sections), [sections]);
  const container = useRef<HTMLDivElement>(null);
  const transcript = useRef<HTMLDivElement>(null);
  const player = useRef<VideoPlayer | null>(null);
  const pending = useRef<PendingSeek | null>(null);
  const position = useRef(timeline[currentUnit - 1]?.start ?? 0);
  const playOnReady = useRef(false);
  const sync = useRef<() => void>(() => {});
  const previous = useRef<number | undefined>(undefined);
  const heldAt = useRef<number | null>(null);
  const loopUnit = useRef(currentUnit);
  const retried = useRef(false);
  const [open, setOpen] = useState(true);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = usePreferenceDefault<PlaybackMode>(usePreferences().videoMode);
  const [practice, setPractice] = useState<number | null>(null);
  const [retryAt, setRetryAt] = useState<number | null>(null);
  const [buffering, setBuffering] = useState(false);
  const [follow, setFollow] = usePreferenceDefault(usePreferences().videoFollow);
  const [playbackNav, setPlaybackNav] = useState<typeof navigationRequest>(null);
  const [recovering, setRecovering] = useState(false);

  const requestSeek = useCallback((time: number) => {
    retried.current = false;
    setRecovering(false);
    position.current = time;
    setRetryAt(null);
    pending.current = { time, issuedAt: performance.now() };
    previous.current = undefined;
    heldAt.current = null;
    loopUnit.current = sectionAt(timeline, time) + 1;
    player.current?.seekTo(time, true);
  }, [timeline]);

  const seek = useCallback((time: number) => {
    playOnReady.current = true;
    requestSeek(time);
    if (currentUnit !== loopUnit.current) onUnitChange(loopUnit.current);
    setFollow(true);
    setOpen(true);
    player.current?.playVideo();
    sync.current();
  }, [currentUnit, onUnitChange, requestSeek, setFollow]);

  function pause() {
    playOnReady.current = false;
    player.current?.pauseVideo();
  }

  const [localFile, setLocalFile] = useState<File | null>(null);
  const [generation, setGeneration] = useState(0);
  const [standardEmbed, setStandardEmbed] = useState(false);
  const [failure, setFailure] = useState<number | null>(null);
  const initialStart = useRef(timeline[currentUnit - 1]?.start ?? 0);

  function changeEmbed(time: number) {
    setStandardEmbed(value => !value);
    switchSource(null, time);
  }

  function switchSource(file: File | null, time: number) {
    player.current = null;
    setLocalFile(file);
    seek(time);
  }

  usePlayerSessionEffect({
    open, videoId, generation, localFile, standardEmbed, container, player, pending, position,
    playOnReady, sync, retried, initialStart, setReady, setFailure, setBuffering, setRecovering,
    setRetryAt, setOpen, setGeneration,
  });

  useEffect(() => {
    setPlaybackNav(null);
    if (!navigationRequest) return;
    setPractice(null);
    requestSeek(timeline[navigationRequest.unitIndex - 1]?.start ?? 0);
  }, [navigationRequest, timeline, requestSeek]);

  useEffect(() => {
    if (!open || !timeline.length) return;
    const root = transcript.current;
    const cueState: CueSyncState = { active: undefined, loadingUnit: undefined, lastRenderedTime: undefined };
    const update = () => {
      const video = player.current;
      const state = video?.getPlayerState();
      const playing = state === 1;
      const requested = pending.current;
      if (!requested && state !== 1 && state !== 2 && state !== 3 && state !== 0) return;
      const { position: time, waiting } = resolvePosition(requested,
        video?.getCurrentTime() ?? 0, video ? performance.now() : 0);
      if (!Number.isFinite(time)) return;
      if (state !== 0 || time > 0) position.current = time;
      if (requested && !waiting && video && (playing || state === 2)) pending.current = null;

      // A natural pause belongs to the section just completed. A manual scrub releases it.
      if (heldAt.current !== null) {
        if (!playing && Math.abs(time - heldAt.current) < 0.5) return;
        heldAt.current = null;
      }
      const target = (practice ?? loopUnit.current) - 1;
      const stopped = checkPlaybackBoundary({
        video, state, playing, waiting, time, timeline, mode, target,
        inPractice: practice !== null, previous, heldAt, requestSeek,
      });
      if (stopped) return;

      if (practice !== null || !follow || !root || window.getSelection()?.isCollapsed === false) return;
      syncTranscriptCue({
        root, time, requested, timeline, sections, currentUnit, cueState, onUnitChange, setPlaybackNav,
      });
    };
    sync.current = update;
    update();
    const timer = window.setInterval(update, 120);
    return () => {
      sync.current = () => {};
      clearInterval(timer);
      cueState.active?.removeAttribute("aria-current");
    };
  }, [open, follow, mode, practice, timeline, sections, currentUnit, onUnitChange, requestSeek]);

  return {
    localFile, switchSource, failure, recovering, standardEmbed, changeEmbed,
    container, transcript, open, setOpen, ready, retryAt, buffering, position, follow, setFollow, mode, setMode,
    practice, setPractice, playbackNav, seek, pause, timeline,
  };
}
