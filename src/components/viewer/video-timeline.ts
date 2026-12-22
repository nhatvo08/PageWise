import type { RenderedSection } from "@/lib/adapters/types";
import { parseTimestampToSeconds } from "@/lib/adapters/subtitles";

export type PlaybackMode = "continuous" | "pause" | "repeat";
export type PendingSeek = { time: number; issuedAt: number };

// Only a transient HTML5 error is eligible for a fresh YouTube player.
// Unavailable videos and embedding restrictions need an explicit user action.
export function playbackFailure(code: number, retried: boolean, requested: PendingSeek | null, position: number) {
  return { reload: code === 5 && !retried, time: requested?.time ?? position };
}

export function videoTimeline(sections: RenderedSection[]) {
  return sections.map(section => {
    const parts = section.unitLabel.split(" ");
    const first = /^\[([\d:.]+)\]/.exec(section.content)?.[1];
    return {
      start: parseTimestampToSeconds(first ?? parts[0]),
      end: parseTimestampToSeconds(parts.at(-1) ?? ""),
    };
  });
}

type Timeline = ReturnType<typeof videoTimeline>;
export function sectionAt(timeline: Timeline, time: number) {
  return Math.max(0, timeline.findLastIndex(section => section.start <= time));
}

// IFrame API can report the old clock for several ticks after seekTo.
// Keep the requested row selected until YouTube acknowledges the seek.
export function resolvePosition(pending: PendingSeek | null, time: number, now: number) {
  if (pending && now - pending.issuedAt < 4000 &&
    (time < pending.time - 0.05 || time > pending.time + 1)) {
    return { position: pending.time, waiting: true };
  }
  return { position: time, waiting: false };
}

export function playbackBoundary(
  timeline: Timeline, mode: PlaybackMode, target: number, practicing: boolean,
  previous: number | undefined, time: number
): "loop" | "pause" | null {
  const segment = timeline[target];
  if (!segment) return null;
  const end = timeline[target + 1]?.start ?? segment.end;
  if (mode === "repeat" || practicing) {
    if (end > segment.start && (time >= end || time < segment.start - 0.2)) {
      return mode === "repeat" ? "loop" : "pause";
    }
    return null;
  }
  if (mode !== "pause" || previous === undefined || time <= previous || time - previous > 0.8) return null;
  const index = sectionAt(timeline, previous);
  const boundary = timeline[index + 1]?.start ?? timeline[index].end;
  return previous < boundary && time >= boundary ? "pause" : null;
}
