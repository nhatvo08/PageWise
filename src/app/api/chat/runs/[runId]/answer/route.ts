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
      const continuationNote =
        locale === "vi"
          ? `Người dùng đã trả lời câu hỏi làm rõ:\n${resolved.formattedAnswers}\nHãy tiếp tục hoàn tất yêu cầu dựa trên các lựa chọn này.`
          : `The user answered your clarification questions:\n${resolved.formattedAnswers}\nContinue completing the task using these selections.`;

      if (!parsed.dismissed && parsed.streamContinuation && canRunStatefulResume(resolved.checkpoint)) {
        const streamRes = resumeStatefulChatRun({
          checkpoint: resolved.checkpoint,
          continuationNote,
          abortSignal: req.signal,
        });
        if (streamRes) return streamRes;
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
