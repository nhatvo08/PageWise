import { describe, expect, it } from "vitest";
import { videoTask } from "@/features/chat/server";
import { enCommon } from "@/lib/i18n/locales/en/common";
import { viCommon } from "@/lib/i18n/locales/vi/common";

describe("video tutor scope", () => {
  for (const locale of ["en", "vi"] as const) {
    const t = locale === "vi" ? viCommon : enCommon;
    const range = "[1:00:09 – 1:01:22.900] ";
    const full = "[" + t.videoAiAll + "] ";
    it("keeps " + locale + " segment exercises and artifacts within the selected transcript", () => {
      for (const prompt of [
        t.videoRecallPrompt, t.videoExplainPrompt, t.videoAiFeedbackPrompt, t.videoAiTranslatePrompt,
        t.videoAiMapPrompt, t.videoAiTermsPrompt, t.videoAiChallengePrompt,
        t.videoCardsTask, t.videoDiagramTask, t.videoSlidesTask,
      ]) {
        expect(videoTask(range + prompt + "\n" + t.videoAiGround, "unit", locale)).toBe("exercise");
      }
      expect(videoTask(range + "Why?\n" + t.videoAiGround, "unit", locale)).toBe("question");
    });
    it("uses chronological retrieval only for the " + locale + " full lesson summary", () => {
      expect(videoTask(full + t.videoAiMapPrompt, "book", locale)).toBe("timeline");
      expect(videoTask(full + t.videoAiMapPrompt, "selection", locale)).toBeNull();
      expect(videoTask(t.videoAiMapPrompt, "book", locale)).toBeNull();
      expect(videoTask("[01:00] save a note", "unit", locale)).toBeNull();
    });
  }
});
