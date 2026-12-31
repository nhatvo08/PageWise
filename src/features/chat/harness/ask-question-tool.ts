import { tool } from "ai";
import { z } from "zod";
import type { AskQuestionPrompt } from "@/core";
import { createId } from "@/lib/utils";

export interface BuildAskUserQuestionToolOptions {
  runId: string;
  locale: "vi" | "en";
  onQuestionPaused: (prompt: AskQuestionPrompt) => Promise<void> | void;
}

/**
 * Interactive mid-turn clarification tool (Claude Code `AskUserQuestion` / Antigravity `ask_question` parity).
 * Pauses the agent loop cleanly, renders an inline interactive card in chat, and resumes the exact
 * in-flight loop with the user's structured selections.
 */
export function buildAskUserQuestionTool(opts: BuildAskUserQuestionToolOptions) {
  const isVi = opts.locale === "vi";
  return {
    ask_user_question: tool({
      description: isVi
        ? "Tạm dừng lượt chạy để hiển thị thẻ trắc nghiệm tương tác cho người dùng (1–4 câu hỏi; riêng khi phỏng vấn `/grill-me`, hỏi TỪNG CÂU MỘT theo nhánh quyết định). Luôn đặt phương án bạn đề xuất ở vị trí đầu tiên và gán `recommendedIndex: 0`. Dùng khi đang phỏng vấn `/grill-me` hoặc khi có điểm mơ hồ quan trọng ảnh hưởng đến kết quả."
        : "Pause execution to show an interactive multiple-choice card to the user (1–4 questions; during `/grill-me` interviews, ask ONE focused question at a time walking the decision tree). Always put your recommended option first with `recommendedIndex: 0`. Use for `/grill-me` interviews or high-impact ambiguities before proceeding.",
      inputSchema: z.object({
        title: z.string().trim().max(140).optional(),
        questions: z
          .array(
            z.object({
              id: z.string().min(1).max(60).optional(),
              question: z.string().trim().min(4).max(360),
              options: z.array(z.string().trim().min(1).max(240)).min(2).max(6),
              multiSelect: z.boolean().optional().default(false),
              recommendedIndex: z.number().int().min(0).max(5).optional(),
              allowOther: z.boolean().optional().default(true),
            })
          )
          .min(1)
          .max(4),
      }),
      execute: async ({ title, questions }) => {
        const prompt: AskQuestionPrompt = {
          id: createId("qst"),
          runId: opts.runId,
          title,
          questions: questions.map((q, idx) => ({
            id: q.id || `q_${idx + 1}`,
            question: q.question,
            options: q.options,
            multiSelect: Boolean(q.multiSelect),
            recommendedIndex:
              typeof q.recommendedIndex === "number" &&
              q.recommendedIndex < q.options.length
                ? q.recommendedIndex
                : undefined,
            allowOther: q.allowOther !== false,
          })),
        };
        await opts.onQuestionPaused(prompt);
        return {
          ok: true,
          pausedForQuestion: true,
          questionId: prompt.id,
          message: isVi
            ? "Đã gửi câu hỏi làm rõ tới người dùng. Dừng tại đây và chờ câu trả lời."
            : "Clarification question sent to user. Stop here and await the user's answer.",
        };
      },
    }),
  };
}
