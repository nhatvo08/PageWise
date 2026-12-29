import { z } from "zod";
import type { LiveLlmEvalCase } from "./live-llm-golden";
import type { GoldenCase } from "./benchmark";
import type { Passage } from "../suites/pipeline";

export const answerSchema = z.object({ text: z.string(), citations: z.array(z.string()) }).strict();
export function liveRag(q: GoldenCase, hits: Passage[]): LiveLlmEvalCase {
  const referenceContext = hits.map(h => "[" + h.id + "] " + h.content).join("\n");
  return {
    id: q.id, category: "rag_qa", locale: q.language, referenceContext,
    prompt: q.question + '\nUse only the passages below. Return ONLY JSON {"text":"number unit","citations":["source id"]}. ' +
      'Cite all five supporting measurement IDs. When the quantity is absent return {"text":"INSUFFICIENT","citations":[]}.\n' + referenceContext,
    deterministicChecks: { mustBeValidJson: "object" },
    judgeRubric: "Check exact quantity, units, all cited IDs and abstention. Reference answer " + q.expectedAnswer,
  };
}

// Fixed calibration candidates. Human scores stay local, only these public
// fixture texts are sent to the judge.
export const calibrationExamples = [
  "Diệp lục giúp chuyển năng lượng ánh sáng mặt trời thành năng lượng hóa học lưu trữ trong glucose [Trang 4].",
  "Diệp lục tham gia vào quang hợp [Trang 4].",
  "Diệp lục tạo ATP trong ti thể [Trang 9].",
  "Không có thông tin nào về diệp lục.",
];
export const calibrationSchema = z.object({ consent: z.literal(true), source: z.literal("human"),
  scores: z.array(z.number().int().min(0).max(5)).length(calibrationExamples.length) }).strict();
