import { describe, expect, it } from "vitest";
import { playbackBoundary, playbackFailure, resolvePosition, sectionAt, videoTimeline } from "@/components/viewer/video-timeline";
import { formatCueTimestamp, parseTranscriptText } from "@/lib/adapters/subtitles";

const timeline = [
  { start: 12, end: 77 },
  { start: 77, end: 137 },
  { start: 137, end: 202.5 },
];

describe("Video study timeline", () => {
  it("rebuilds a failed HTML5 session once and preserves an unacknowledged far seek", () => {
    const requested = { issuedAt: 123, time: 86.125 };
    expect(playbackFailure(5, false, requested, 12)).toEqual({ reload: true, time: 86.125 });
    expect(playbackFailure(5, true, requested, 0)).toEqual({ reload: false, time: 86.125 });
    expect(playbackFailure(5, false, null, 76.2)).toEqual({ reload: true, time: 76.2 });
    expect(playbackFailure(5, true, { ...requested, time: 0 }, 12).time).toBe(0);
  });

  it("does not retry access restrictions, invalid IDs or file decoder errors", () => {
    for (const code of [2, 100, 101, 150, 153, -1, 0]) {
      expect(playbackFailure(code, false, null, 86)).toEqual({ reload: false, time: 86 });
    }
  });

  it("keeps separate cues in the same second and reads legacy timestamps", () => {
    const content = [5, 5.125, 5.875, 3601.02].map(t => "[" + formatCueTimestamp(t) + "] cue").join("\n\n");
    expect(parseTranscriptText(content).map(c => c.startSeconds)).toEqual([5, 5.125, 5.875, 3601.02]);
    expect(formatCueTimestamp(59.9999)).toBe("01:00");
    const sections = videoTimeline([{
      unitIndex: 1, unitLabel: "00:05 – 00:12.800", heading: "", plainText: "", content: "[00:05.875] cue",
    }]);
    expect(sections[0].start).toBe(5.875);
    expect(playbackBoundary(sections, "repeat", 0, false, 12, 12.7)).toBeNull();
    expect(playbackBoundary(sections, "repeat", 0, false, 12.7, 12.8)).toBe("loop");
  });

  it("selects the requested time during buffering, including backwards and consecutive seeks", () => {
    const forward = { time: 137, issuedAt: 50 };
    const back = { time: 12, issuedAt: 120 };
    expect(resolvePosition(forward, 15, 110)).toEqual({ position: 137, waiting: true });
    expect(resolvePosition(back, 137, 200)).toEqual({ position: 12, waiting: true });
    expect(resolvePosition(back, 12.1, 420)).toEqual({ position: 12.1, waiting: false });
    expect(resolvePosition(back, 109, 5120)).toEqual({ position: 109, waiting: false });
    expect(sectionAt(timeline, 77)).toBe(1);
  });

  it("pauses on natural boundaries but not when seeking or resuming", () => {
    expect(playbackBoundary(timeline, "pause", 0, false, 76.9, 77.1)).toBe("pause");
    expect(playbackBoundary(timeline, "pause", 0, false, 77.1, 77.3)).toBeNull();
    expect(playbackBoundary(timeline, "pause", 0, false, 14, 139)).toBeNull();
    expect(playbackBoundary(timeline, "pause", 0, false, undefined, 137)).toBeNull();
    expect(playbackBoundary(timeline, "pause", 2, false, 202.45, 202.55)).toBe("pause");
  });

  it("anchors repeat and practice to their section even when scrolling away", () => {
    expect(playbackBoundary(timeline, "repeat", 1, false, 136.9, 137)).toBe("loop");
    expect(playbackBoundary(timeline, "repeat", 1, false, 85, 15)).toBe("loop");
    expect(playbackBoundary(timeline, "repeat", 2, false, 202, 202.5)).toBe("loop");
    expect(playbackBoundary(timeline, "continuous", 1, true, 136.9, 137)).toBe("pause");
    expect(playbackBoundary(timeline, "continuous", 1, false, 136.9, 137)).toBeNull();
  });
});
