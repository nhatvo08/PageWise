"use client";

import React from "react";
import { Pin, Search } from "lucide-react";
import { formatDraftPreview, sessionDraftKey, useChatDraftMap } from "../draft-store";
import type { ChatSessionItem } from "../schemas";

interface SessionPickerProps {
  searchQuery: string;
  setSearchQuery: React.Dispatch<React.SetStateAction<string>>;
  locale: "vi" | "en";
  filteredSessions: ChatSessionItem[];
  activeSessionId: string;
  runningSessionIds: Set<string> | undefined;
  setPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onSelectSession: (id: string) => void;
  onTogglePinSession: ((sessionId: string, pinned: boolean) => void) | undefined;
}

export function SessionPicker({
  searchQuery, setSearchQuery, locale, filteredSessions, activeSessionId, runningSessionIds,
  setPickerOpen, onSelectSession, onTogglePinSession,
}: SessionPickerProps) {
  const draftMap = useChatDraftMap();
  return (
    <div
      className="absolute left-0 right-0 top-full mt-1.5 z-40 min-w-[230px] rounded-xl border shadow-xl overflow-hidden text-xs"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
      }}
    >
      <div
        className="flex items-center gap-1.5 border-b px-2.5 py-1.5"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <Search
          className="h-3.5 w-3.5 shrink-0"
          style={{ color: "var(--text-muted)" }}
        />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={
            locale === "vi" ? "Tìm phiên chat..." : "Search chats..."
          }
          className="w-full bg-transparent text-xs outline-none"
          autoFocus
        />
      </div>
      <div className="max-h-56 overflow-y-auto pw-chat-scroll-subtle p-1 space-y-0.5">
        {filteredSessions.length === 0 ? (
          <div
            className="px-2.5 py-3 text-center text-[11px]"
            style={{ color: "var(--text-muted)" }}
          >
            {locale === "vi"
              ? "Không tìm thấy phiên nào"
              : "No matching chats"}
          </div>
        ) : (
          filteredSessions.map((s) => {
            const isActive = s.id === activeSessionId;
            const isRunning = runningSessionIds?.has(s.id);
            const savedDraft = isActive ? undefined : draftMap[sessionDraftKey(s.id)];
            const draftPreview = savedDraft ? formatDraftPreview(savedDraft) : undefined;
            return (
              <div
                key={s.id}
                className="flex items-center gap-1 rounded-lg px-2 py-1.5 transition-colors"
                style={{
                  backgroundColor: isActive
                    ? "var(--accent-soft)"
                    : "transparent",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setPickerOpen(false);
                    onSelectSession(s.id);
                  }}
                  className="flex flex-1 min-w-0 items-center gap-1.5 text-left cursor-pointer"
                  style={{
                    color: isActive
                      ? "var(--accent)"
                      : "var(--text-primary)",
                  }}
                >
                  {isRunning && (
                    <span
                      className="pw-thinking-dot inline-block h-1.5 w-1.5 rounded-full shrink-0"
                      style={{ backgroundColor: "var(--accent)" }}
                    />
                  )}
                  <span className="truncate font-medium">
                    {s.title}
                  </span>
                  {draftPreview && (
                    <span
                      data-testid="reader-session-draft-badge"
                      title={`${locale === "vi" ? "Bản nháp" : "Draft"}: ${draftPreview}`}
                      className="ml-auto shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      {locale === "vi" ? "Bản nháp" : "Draft"}
                    </span>
                  )}
                </button>
                {onTogglePinSession && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onTogglePinSession(s.id, !s.isPinned);
                    }}
                    className="rounded p-1 cursor-pointer opacity-65 hover:opacity-100 shrink-0"
                    style={
                      s.isPinned
                        ? { color: "var(--accent)", opacity: 1 }
                        : { color: "var(--text-muted)" }
                    }
                    title={
                      s.isPinned
                        ? locale === "vi"
                          ? "Bỏ ghim"
                          : "Unpin"
                        : locale === "vi"
                          ? "Ghim lên đầu"
                          : "Pin to top"
                    }
                  >
                    <Pin className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
