import { enCommon } from "@/lib/i18n/locales/en/common";
import { viCommon } from "@/lib/i18n/locales/vi/common";

type Scope = "unit" | "book" | "selection";
export type VideoTask = "timeline" | "exercise" | "question";

// Ordinary chat and explicit requests to use tools keep the normal reader pipeline.
export function videoTask(message: string, scope: Scope, locale: "vi" | "en"): VideoTask | null {
  const t = locale === "vi" ? viCommon : enCommon;
  if (scope === "selection") return null;
  const allPrefix = "[" + t.videoAiAll + "] ";
  const prefix = scope === "book" ? allPrefix : message.match(/^\[\d[\d:.]* – \d[\d:.]*(?: · [^\n]*)?\] /)?.[0];
  if (!prefix || !message.startsWith(prefix)) return null;
  const task = message.slice(prefix.length);
  if (scope === "book" && task.startsWith(t.videoAiMapPrompt)) return "timeline";
  const shortcuts = [
    t.videoExplainPrompt, t.videoRecallPrompt, t.videoAiTranslatePrompt, t.videoAiTermsPrompt,
    t.videoAiChallengePrompt, t.videoAiMapPrompt, t.videoAiFeedbackPrompt, t.videoCardsTask,
    t.videoDiagramTask, t.videoSlidesTask,
  ];
  if (shortcuts.some(prompt => task.startsWith(prompt))) return "exercise";
  return task.endsWith(t.videoAiGround) ? "question" : null;
}

export function videoLessonRules(scope: Scope, locale: "vi" | "en") {
  const vi = locale === "vi";
  const boundary = scope === "unit"
    ? vi ? "Chỉ căn cứ vào lời thoại trong đoạn đã chọn, kể cả khi đã biết cả video." :
      "Rely only on transcript lines in the selected segment, even if you know this video."
    : vi ? "Dựa vào các đoạn có trong ngữ cảnh. Nói rõ khi ngữ cảnh thiếu phần cần thiết." :
      "Use the supplied segments. Acknowledge gaps in the material.";
  const style = vi
    ? "Ưu tiên định dạng và độ dài người học yêu cầu. Mặc định dưới 120 từ. Dùng đúng mốc đầu dòng, không suy diễn lời người nói. Không thêm mục ôn tập hay mời làm tiếp. Với Artifact, chỉ xuất khối mã đúng định dạng, không thêm trích dẫn ngoài khối."
    : "Respect the requested length and format. Default to under 120 words. Use exact cue timestamps. Do not attribute inferences to the speaker. No extra study sections or offers. For artifacts return just the requested fenced block without extra citations.";
  return "\n\n" + boundary + " " + style;
}
