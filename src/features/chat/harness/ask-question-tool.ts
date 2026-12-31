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
        ? "Tạm dừng lượt chạy để hỏi người dùng 1–4 câu hỏi trắc nghiệm ngắn nhằm làm rõ yêu cầu quan trọng trước khi tiếp tục. Chỉ dùng khi thật sự có điểm mơ hồ ảnh hưởng lớn đến kết quả."
        : "Pause execution to ask the user 1–4 structured multiple-choice questions to clarify high-impact ambiguities before proceeding. Only use when a real ambiguity affects the outcome.",
      inputSchema: z.object({
        title: z.string().trim().max(140).optional(),
        questions: z
          .array(
            z.object({
              id: z.string().min(1).max(60).optional(),
              question: z.string().trim().min(4).max(320),
              options: z.array(z.string().trim().min(1).max(200)).min(2).max(6),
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
