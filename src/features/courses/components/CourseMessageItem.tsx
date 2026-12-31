"use client";

import React, { useMemo } from "react";
import { Loader2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import {
  AgenticTimeline,
  ApprovalPromptCard,
  ArtifactPreviewCard,
  AskQuestionCard,
  ChatActionCard,
  CodeExecutionBlock,
  GeneratedFileCard,
  InteractivePlanCard,
  TaskPlanCard,
  WebSourcesBar,
  detectArtifactsInMarkdown,
  hasTimelineParts,
  type ChatActionCardPart,
  type ChatApprovalPromptPart,
  type ChatAskQuestionPart,
  type ChatCodeExecutionPart,
  type ChatGeneratedFilePart,
  type ChatInteractivePlanPart,
  type ChatSourcesPart,
  type ChatTaskPlanPart,
} from "@/features/chat";
import type { CourseChatMessage, CrossDocCitation } from "../schemas";
import { CourseCitationMarkdown } from "./CourseCitationMarkdown";
import {
  AssistantMessageFooter,
  BranchNavigator,
  UserCourseMessage,
} from "./CourseMessageItemParts";

interface CourseMessageItemProps {
  msg: CourseChatMessage;
  msgIdx: number;
  isLast: boolean;
  streaming: boolean;
  autoApproveSafeWrites?: boolean;
  pinned: boolean;
  copied: boolean;
  onInspectCitation: (citation: CrossDocCitation) => void;
  onPinMessage: (msg: CourseChatMessage, msgIdx: number) => void;
  onSaveFlashcard: (msg: CourseChatMessage, msgIdx: number) => void;
  onCopy: (msg: CourseChatMessage) => void;
  onSelectFollowup: (q: string) => void;
  onRegenerate?: () => void;
  onEditMessage?: (messageId: string, newContent: string) => void;
  onSwitchBranch?: (targetMessageId: string) => void;
  onCourseStudioSaved?: (itemId?: string) => void;
}

export const CourseMessageItem = React.memo(function CourseMessageItem({
  msg,
  msgIdx,
  isLast,
  streaming,
  autoApproveSafeWrites,
  pinned,
  copied,
  onInspectCitation,
  onPinMessage,
  onSaveFlashcard,
  onCopy,
  onSelectFollowup,
  onRegenerate,
  onEditMessage,
  onSwitchBranch,
  onCourseStudioSaved,
}: CourseMessageItemProps) {
  const { locale } = useApp();
  const isActiveStream = streaming && isLast && msg.role === "assistant";
  const parts = useMemo(() => msg.parts ?? [], [msg.parts]);

  const {
    taskPlan,
    codeParts,
    generatedFiles,
    actionCards,
    approvalParts,
    questionParts,
    planProposalParts,
    sourcesPart,
    showTimeline,
  } = useMemo(() => {
    const tp = parts.find((p): p is ChatTaskPlanPart => p.type === "task-plan");
    const code = parts.filter((p): p is ChatCodeExecutionPart => p.type === "code-execution");
    const files = parts.filter((p): p is ChatGeneratedFilePart => p.type === "generated-file");
    const cards = parts.filter((p): p is ChatActionCardPart => p.type === "action-card");
    const approvals = parts.filter((p): p is ChatApprovalPromptPart => p.type === "approval-prompt");
    const questions = parts.filter((p): p is ChatAskQuestionPart => p.type === "ask-question");
    const plans = parts.filter((p): p is ChatInteractivePlanPart => p.type === "plan-proposal");
    const srcs = parts.find((p): p is ChatSourcesPart => p.type === "sources");
    return {
      taskPlan: tp,
      codeParts: code,
      generatedFiles: files,
      actionCards: cards,
      approvalParts: approvals,
      questionParts: questions,
      planProposalParts: plans,
      sourcesPart: srcs,
      showTimeline: hasTimelineParts(parts),
    };
  }, [parts]);

  const detectedArtifacts = useMemo(() => {
    if (msg.role !== "assistant" || !msg.content || isActiveStream) return [];
    return detectArtifactsInMarkdown(msg.content);
  }, [msg.role, msg.content, isActiveStream]);

  const branchNav = (
    <BranchNavigator
      messageId={msg.id}
      siblingIds={msg.siblingIds}
      streaming={streaming}
      onSwitchBranch={onSwitchBranch}
    />
  );

  if (msg.role === "user") {
    return (
      <UserCourseMessage
        msg={msg}
        streaming={streaming}
        branchNav={branchNav}
        onEditMessage={onEditMessage}
      />
    );
  }

  return (
    <div className="group flex flex-col items-start">
      <div
        className="w-full max-w-[96%] rounded-2xl px-4 py-3 text-sm"
        style={{
          backgroundColor: "var(--bg-primary)",
          border: "1px solid var(--border-subtle)",
        }}
      >
        {showTimeline && (
          <AgenticTimeline
            parts={parts}
            isStreaming={isActiveStream}
            hasFinalAnswer={Boolean(msg.content.trim())}
            locale={locale}
          />
        )}

        {taskPlan && <TaskPlanCard part={taskPlan} />}

        {msg.content ? (
          <CourseCitationMarkdown
            content={msg.content}
            citations={msg.citations}
            webSources={sourcesPart?.sources}
            onInspectCitation={onInspectCitation}
            className="reader-prose text-[13.5px]"
          />
        ) : !showTimeline ? (
          <div className="flex items-center gap-2 text-xs py-1" style={{ color: "var(--text-muted)" }}>
            <Loader2 className="h-4 w-4 animate-spin" style={{ color: "var(--accent)" }} />
            <span>{locale === "vi" ? "Đang phân tích tài liệu khóa học..." : "Analyzing course sources..."}</span>
          </div>
        ) : null}

        {codeParts.map((cp) => (
          <CodeExecutionBlock key={cp.id} part={cp} locale={locale} />
        ))}
        {generatedFiles.map((gf) => (
          <GeneratedFileCard key={gf.id} part={gf} locale={locale} />
        ))}
        {detectedArtifacts.map((art, i) => (
          <ArtifactPreviewCard key={`${msg.id}-art-${i}`} artifact={art} locale={locale} />
        ))}
        {sourcesPart && (
          <WebSourcesBar
            sources={sourcesPart.sources}
            searchQueries={sourcesPart.searchQueries}
            locale={locale}
          />
        )}

        {actionCards.map((card) => (
          <ChatActionCard
            key={card.id}
            part={card}
            locale={locale}
            messageId={msg.id}
            streaming={isActiveStream}
            autoApproveSafeWrites={autoApproveSafeWrites}
            onCourseStudioSaved={onCourseStudioSaved}
          />
        ))}
        {approvalParts.map((ap) => (
          <ApprovalPromptCard key={ap.id} part={ap} locale={locale} />
        ))}
        {questionParts.map((qp) => (
          <AskQuestionCard key={qp.id} part={qp} locale={locale} />
        ))}
        {planProposalParts.map((pp) => (
          <InteractivePlanCard key={pp.id} part={pp} locale={locale} />
        ))}

        {msg.content && !isActiveStream && (
          <AssistantMessageFooter
            msg={msg}
            msgIdx={msgIdx}
            isLast={isLast}
            pinned={pinned}
            copied={copied}
            branchNav={branchNav}
            onInspectCitation={onInspectCitation}
            onPinMessage={onPinMessage}
            onSaveFlashcard={onSaveFlashcard}
            onCopy={onCopy}
            onSelectFollowup={onSelectFollowup}
            onRegenerate={onRegenerate}
          />
        )}
      </div>
    </div>
  );
});
