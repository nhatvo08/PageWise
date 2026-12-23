"use client";

import {FlashcardDialog} from "./FlashcardDialog";
import React from "react";
import { AlertCircle, BookmarkPlus, Check, Copy, Loader2, MapPin } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { CourseChatMessage, CourseDetail, CourseOverview, CrossDocCitation } from "../schemas";
import { CourseCitationMarkdown } from "./CourseCitationMarkdown";
import { NotebookOverviewCard } from "./NotebookOverviewCard";

interface CourseConversationProps {
  errorMsg: string | null;
  loadingSessions: boolean;
  messages: CourseChatMessage[];
  course: CourseDetail;
  selectedDocIds: string[];
  onOverviewUpdated: (overview: CourseOverview) => void;
  sendMessage: (promptText?: string) => Promise<void>;
  onInspectCitation: (citation: CrossDocCitation) => void;
  pinnedIds: Set<string>;
  handlePinMessage: (msg: CourseChatMessage, msgIdx: number) => Promise<void>;
  t: ReturnType<typeof useApp>["t"];
  setCopiedId: React.Dispatch<React.SetStateAction<string | null>>;
  copiedId: string | null;
  scrollEndRef: React.RefObject<HTMLDivElement | null>;
}

export function CourseConversation({
  errorMsg, loadingSessions, messages, course, selectedDocIds, onOverviewUpdated, sendMessage,
  onInspectCitation, pinnedIds, handlePinMessage, t, setCopiedId, copiedId, scrollEndRef,
}: CourseConversationProps) {
  const [card,edit]=React.useState<{msg:CourseChatMessage;q:string}|null>(null);
  return (
    <div className="flex-1 overflow-y-auto p-4 space-y-4">
      {card&&<FlashcardDialog courseId={course.id} docId={card.msg.citations?.[0]?.documentId||selectedDocIds[0]} unit={card.msg.citations?.[0]?.unitIndex||1} front={card.q} back={card.msg.content} close={()=>edit(null)} saved={()=>window.dispatchEvent(new Event("pw-indexed"))}/>}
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

      {loadingSessions ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : messages.length === 0 ? (
        <NotebookOverviewCard
          course={course}
          selectedDocIds={selectedDocIds}
          onOverviewUpdated={onOverviewUpdated}
          onSelectPrompt={(q) => void sendMessage(q)}
        />
      ) : (
        messages.map((msg, msgIdx) => (
          <div
            key={msg.id}
            className={`flex flex-col ${
              msg.role === "user" ? "items-end" : "items-start"
            }`}
          >
            <div
              className="max-w-[94%] rounded-2xl px-4 py-3 text-sm"
              style={
                msg.role === "user"
                  ? {
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-foreground)",
                    }
                  : {
                      backgroundColor: "var(--bg-primary)",
                      border: "1px solid var(--border-subtle)",
                    }
              }
            >
              {msg.role === "user" ? (
                <p className="whitespace-pre-wrap text-[13.5px]">
                  {msg.content}
                </p>
              ) : msg.content ? (
                <CourseCitationMarkdown
                  content={msg.content}
                  citations={msg.citations}
                  onInspectCitation={onInspectCitation}
                  className="reader-prose text-[13.5px]"
                />
              ) : (
                <Loader2 className="h-4 w-4 animate-spin" />
              )}

              {msg.role === "assistant" && msg.content && (
                <div
                  className="mt-3 pt-2.5 border-t space-y-2"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  {msg.citations && msg.citations.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {msg.citations.map((c, idx) => (
                        <button
                          key={`${c.documentId}-${c.unitIndex}-${idx}`}
                          type="button"
                          onClick={() => onInspectCitation(c)}
                          title={c.snippet}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-80"
                          style={{
                            backgroundColor: "var(--accent-soft)",
                            color: "var(--accent)",
                          }}
                        >
                          <span className="font-bold">
                            [{c.index ?? idx + 1}]
                          </span>
                          <MapPin className="h-3 w-3 shrink-0" />
                          <span className="truncate max-w-[180px]">
                            {c.documentTitle} · {c.unitLabel}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1">{msg.followups?.map(q=><button key={q} className="rounded-lg bg-[var(--accent-soft)] p-2 text-left text-xs text-[var(--accent)]" onClick={()=>sendMessage(q)}>{q}</button>)}</div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <button className="rounded-lg border border-[var(--border-subtle)] px-2 py-1" onClick={()=>edit({msg,q:messages[msgIdx-1]?.content||""})}>{t("nbSaveCard")}</button>
                    <button
                      type="button"
                      disabled={pinnedIds.has(msg.id)}
                      onClick={() => void handlePinMessage(msg, msgIdx)}
                      className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium cursor-pointer hover:opacity-85 disabled:opacity-60"
                      style={{
                        backgroundColor: pinnedIds.has(msg.id)
                          ? "var(--accent-soft)"
                          : "var(--bg-elevated)",
                        borderColor: "var(--border-subtle)",
                        color: pinnedIds.has(msg.id)
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      {pinnedIds.has(msg.id) ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <BookmarkPlus className="h-3 w-3" />
                      )}
                      <span>
                        {pinnedIds.has(msg.id)
                          ? t("nbPinnedToStudio")
                          : t("nbPinToStudio")}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(msg.content);
                        setCopiedId(msg.id);
                        setTimeout(() => setCopiedId(null), 1500);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 font-medium cursor-pointer hover:opacity-85"
                      style={{
                        backgroundColor: "var(--bg-elevated)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      {copiedId === msg.id ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span>{copiedId === msg.id ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ))
      )}
      <div ref={scrollEndRef} />
    </div>
  );
}
