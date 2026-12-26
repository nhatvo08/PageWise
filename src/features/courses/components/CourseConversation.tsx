"use client";

import React, { useCallback, useRef } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import type { CourseChatMessage, CourseDetail, CourseOverview, CrossDocCitation } from "../schemas";
import { CourseMessageItem } from "./CourseMessageItem";
import { FlashcardDialog } from "./FlashcardDialog";
import { NotebookOverviewCard } from "./NotebookOverviewCard";

interface CourseConversationProps {
  errorMsg: string | null;
  loadingSessions: boolean;
  reconnecting?: boolean;
  streaming: boolean;
  autoApproveSafeWrites?: boolean;
  messages: CourseChatMessage[];
  course: CourseDetail;
  selectedDocIds: string[];
  onOverviewUpdated: (overview: CourseOverview) => void;
  sendMessage: (promptText?: string) => Promise<void>;
  onInspectCitation: (citation: CrossDocCitation) => void;
  pinnedIds: Set<string>;
  handlePinMessage: (msg: CourseChatMessage, msgIdx: number) => Promise<void>;
  setCopiedId: React.Dispatch<React.SetStateAction<string | null>>;
  copiedId: string | null;
  scrollEndRef: React.RefObject<HTMLDivElement | null>;
  onRegenerate?: () => void;
  onEditMessage?: (messageId: string, newContent: string) => void;
  onSwitchBranch?: (targetMessageId: string) => void;
  onCourseStudioSaved?: (itemId?: string) => void;
}

export const CourseConversation = React.memo(function CourseConversation({
  errorMsg,
  loadingSessions,
  reconnecting,
  streaming,
  autoApproveSafeWrites,
  messages,
  course,
  selectedDocIds,
  onOverviewUpdated,
  sendMessage,
  onInspectCitation,
  pinnedIds,
  handlePinMessage,
  setCopiedId,
  copiedId,
  scrollEndRef,
  onRegenerate,
  onEditMessage,
  onSwitchBranch,
  onCourseStudioSaved,
}: CourseConversationProps) {
  const [card, setCard] = React.useState<{ msg: CourseChatMessage; q: string } | null>(null);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;

  const handlePinByItem = useCallback(
    (msg: CourseChatMessage, msgIdx: number) => {
      void handlePinMessage(msg, msgIdx);
    },
    [handlePinMessage]
  );

  const handleSaveFlashcardByItem = useCallback(
    (msg: CourseChatMessage, msgIdx: number) => {
      setCard({ msg, q: messagesRef.current[msgIdx - 1]?.content || "" });
    },
    []
  );

  const handleCopyByItem = useCallback(
    (msg: CourseChatMessage) => {
      void navigator.clipboard.writeText(msg.content);
      setCopiedId(msg.id);
      setTimeout(() => setCopiedId(null), 1500);
    },
    [setCopiedId]
  );

  const handleSelectFollowup = useCallback(
    (q: string) => {
      void sendMessage(q);
    },
    [sendMessage]
  );

  return (
    <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-4">
      {card && (
        <FlashcardDialog
          courseId={course.id}
          docId={card.msg.citations?.[0]?.documentId || selectedDocIds[0]}
          unit={card.msg.citations?.[0]?.unitIndex || 1}
          front={card.q}
          back={card.msg.content}
          close={() => setCard(null)}
          saved={() => window.dispatchEvent(new Event("pw-indexed"))}
        />
      )}

      {errorMsg && (
        <div
          className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs"
          style={{
            backgroundColor: "var(--danger-soft)",
            color: "var(--danger)",
          }}
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {reconnecting && (
        <div
          className="flex items-center gap-2 rounded-xl px-3 py-1.5 text-[11px]"
          style={{
            backgroundColor: "var(--accent-soft)",
            color: "var(--accent)",
          }}
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
          <span>Reconnecting to background run...</span>
        </div>
      )}

      {loadingSessions ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : messages.length === 0 ? (
        <NotebookOverviewCard
          course={course}
          selectedDocIds={selectedDocIds}
          onOverviewUpdated={onOverviewUpdated}
          onSelectPrompt={handleSelectFollowup}
        />
      ) : (
        messages.map((msg, msgIdx) => (
          <CourseMessageItem
            key={msg.id}
            msg={msg}
            msgIdx={msgIdx}
            isLast={msgIdx === messages.length - 1}
            streaming={streaming}
            autoApproveSafeWrites={autoApproveSafeWrites}
            pinned={pinnedIds.has(msg.id)}
            copied={copiedId === msg.id}
            onInspectCitation={onInspectCitation}
            onPinMessage={handlePinByItem}
            onSaveFlashcard={handleSaveFlashcardByItem}
            onCopy={handleCopyByItem}
            onSelectFollowup={handleSelectFollowup}
            onRegenerate={onRegenerate}
            onEditMessage={onEditMessage}
            onSwitchBranch={onSwitchBranch}
            onCourseStudioSaved={onCourseStudioSaved}
          />
        ))
      )}
      <div ref={scrollEndRef} />
    </div>
  );
});
