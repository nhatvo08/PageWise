import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import {
  canRunStatefulResume,
  resolveRunPlanDecision,
  resolveRunQuestionAnswer,
  resumeStatefulChatRun,
} from "@/features/chat/server";

const answerSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("question"),
    questionId: z.string().min(1).max(120).optional(),
    answers: z.record(z.string(), z.array(z.string().max(400)).max(10)),
    dismissed: z.boolean().optional().default(false),
    proceedNow: z.boolean().optional().default(false),
    streamContinuation: z.boolean().optional().default(true),
  }),
  z.object({
    kind: z.literal("plan"),
    planId: z.string().min(1).max(120).optional(),
    decision: z.enum(["approve", "reject", "revise"]),
    nextMode: z.enum(["guided", "autonomous"]).optional().default("guided"),
    feedback: z.string().max(2000).optional(),
    streamContinuation: z.boolean().optional().default(true),
  }),
]);

function attachResumeHeaders(
  res: Response,
  checkpoint: { sessionId: string; assistantMessageId: string }
): Response {
  const headers = new Headers(res.headers);
  headers.set("X-Pagewise-Session-Id", checkpoint.sessionId);
  headers.set("X-Pagewise-Assistant-Id", checkpoint.assistantMessageId);
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  });
}

export const POST = withApiHandler(
  async (
    req: Request,
    context: { params: Promise<{ runId: string }> }
  ) => {
    const { runId } = await context.params;
    if (!runId) throw new ApiError(400, "runId is required");
    const parsed = answerSchema.parse(await req.json());

    if (parsed.kind === "question") {
      const resolved = resolveRunQuestionAnswer({
        runId,
        questionId: parsed.questionId,
        answers: parsed.answers,
        dismissed: parsed.dismissed,
      });
      if (!resolved) {
        throw new ApiError(
          409,
          "Run checkpoint is not awaiting a question response or was already resolved."
        );
      }

      const locale = resolved.checkpoint.checkpointPayload?.locale === "en" ? "en" : "vi";
      const hasAnswers = Object.values(parsed.answers).some((vals) => vals.length > 0);
      const continuationNote = parsed.proceedNow
        ? locale === "vi"
          ? `Người dùng muốn kết thúc phần phỏng vấn và tiến hành thực thi ngay.${hasAnswers ? `\nCác lựa chọn kèm theo:\n${resolved.formattedAnswers}` : ""}\nHãy tóm tắt ngắn gọn các quyết định đã thống nhất rồi thực thi ngay yêu cầu ban đầu (không gọi \`ask_user_question\` nữa).`
          : `The user wants to finish the interview and proceed immediately.${hasAnswers ? `\nIncluded selections:\n${resolved.formattedAnswers}` : ""}\nConcisely summarize the agreed decisions and immediately execute the original request without calling \`ask_user_question\` again.`
        : locale === "vi"
          ? `Người dùng đã trả lời:\n${resolved.formattedAnswers}\nNếu bạn đang phỏng vấn làm rõ (như \`/grill-me\`) và vẫn còn nhánh quyết định quan trọng chưa chốt, hãy tiếp tục gọi \`ask_user_question\` cho câu hỏi kế tiếp (từng câu một kèm phương án đề xuất). Nếu mọi quyết định đã rõ, hãy tóm tắt ngắn gọn những điểm đã thống nhất rồi thực thi ngay yêu cầu.`
          : `The user answered:\n${resolved.formattedAnswers}\nIf you are running an interview (such as \`/grill-me\`) and key decision branches remain unresolved, call \`ask_user_question\` for the next single focused question (with a recommended option). Once all decisions are settled, concisely summarize the agreed decisions and immediately execute the request.`;

      if (!parsed.dismissed && parsed.streamContinuation && canRunStatefulResume(resolved.checkpoint)) {
        const streamRes = resumeStatefulChatRun({
          checkpoint: resolved.checkpoint,
          continuationNote,
          abortSignal: req.signal,
        });
        if (streamRes) return attachResumeHeaders(streamRes, resolved.checkpoint);
      }

      return NextResponse.json({
        ok: true,
        checkpoint: resolved.checkpoint,
        autoResumePrompt: parsed.dismissed ? undefined : continuationNote,
      });
    }

    const resolved = resolveRunPlanDecision({
      runId,
      planId: parsed.planId,
      decision: parsed.decision,
      nextMode: parsed.nextMode,
      feedback: parsed.feedback,
    });
    if (!resolved) {
      throw new ApiError(
        409,
        "Run checkpoint is not awaiting plan approval or was already resolved."
      );
    }

    const locale = resolved.checkpoint.checkpointPayload?.locale === "en" ? "en" : "vi";
    const continuationNote =
      parsed.decision === "approve"
        ? locale === "vi"
          ? `Người dùng đã phê duyệt kế hoạch (chế độ thực thi: ${resolved.nextMode})${parsed.feedback ? ` với góp ý bổ sung: ${parsed.feedback}` : ""}. Hãy bắt đầu thực thi từng bước theo kế hoạch ngay bây giờ.`
          : `The user approved the execution plan (mode: ${resolved.nextMode})${parsed.feedback ? ` with feedback: ${parsed.feedback}` : ""}. Begin executing the approved steps now.`
        : parsed.decision === "revise"
          ? locale === "vi"
            ? `Người dùng yêu cầu điều chỉnh lại kế hoạch với góp ý: ${parsed.feedback || "(không có ghi chú)"}. Hãy cập nhật và gọi \`submit_execution_plan\` lại.`
            : `The user requested a plan revision with feedback: ${parsed.feedback || "(none)"}. Update and submit the revised plan via \`submit_execution_plan\`.`
          : "";

    if (
      parsed.decision !== "reject" &&
      parsed.streamContinuation &&
      canRunStatefulResume(resolved.checkpoint)
    ) {
      const streamRes = resumeStatefulChatRun({
        checkpoint: resolved.checkpoint,
        continuationNote,
        executionMode: resolved.nextMode,
        abortSignal: req.signal,
      });
      if (streamRes) return streamRes;
    }

    return NextResponse.json({
      ok: true,
      checkpoint: resolved.checkpoint,
      nextMode: resolved.nextMode,
      autoResumePrompt: parsed.decision === "reject" ? undefined : continuationNote,
    });
  }
);
