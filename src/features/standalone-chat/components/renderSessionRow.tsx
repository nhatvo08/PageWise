"use client";

import React from "react";
import { BookOpen, Check, Loader2, MoreHorizontal, Pencil, Pin, Trash2 } from "lucide-react";
import type { ChatProjectItem, StandaloneSessionItem } from "../types";

interface RenderSessionRowArgs {
  s: StandaloneSessionItem;
  active: boolean;
  draftPreview?: string;
  isRenaming: boolean;
  onSelectSession: (sessionId: string) => void;
  renameDraft: string;
  setRenameDraft: React.Dispatch<React.SetStateAction<string>>;
  onRenameSession: (sessionId: string, title: string) => void;
  setRenamingId: React.Dispatch<React.SetStateAction<string | null>>;
  isRunning: boolean;
  locale: 'vi' | 'en';
  menuOpen: boolean;
  menuRef: React.RefObject<HTMLDivElement | null>;
  setMenuSessionId: React.Dispatch<React.SetStateAction<string | null>>;
  onTogglePin: (sessionId: string, pinned: boolean) => void;
  projects: ChatProjectItem[];
  onMoveToProject: (sessionId: string, projectId: string | null) => void;
  onDeleteSession: (sessionId: string) => void;
}

export function renderSessionRow({
  s, active, draftPreview, isRenaming, onSelectSession, renameDraft, setRenameDraft, onRenameSession,
  setRenamingId, isRunning, locale, menuOpen, menuRef, setMenuSessionId, onTogglePin,
  projects, onMoveToProject, onDeleteSession,
}: RenderSessionRowArgs) {
  return (
    <div
      key={s.id}
      className="group relative flex items-center gap-1.5 rounded-xl px-2.5 py-2 text-[12.5px] transition-colors cursor-pointer hover:bg-[var(--bg-elevated)]"
      style={{
        backgroundColor: active ? "var(--bg-elevated)" : undefined,
        color: active ? "var(--text-primary)" : "var(--text-secondary)",
      }}
      onClick={() => {
        if (!isRenaming) onSelectSession(s.id);
      }}
    >
      {isRenaming ? (
        <input
          autoFocus
          value={renameDraft}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setRenameDraft(e.target.value)}
          onBlur={() => {
            if (renameDraft.trim()) onRenameSession(s.id, renameDraft.trim());
            setRenamingId(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              if (renameDraft.trim())
                onRenameSession(s.id, renameDraft.trim());
              setRenamingId(null);
            } else if (e.key === "Escape") {
              setRenamingId(null);
            }
          }}
          className="w-full rounded-lg border px-2 py-0.5 text-xs outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--accent)",
            color: "var(--text-primary)",
          }}
        />
      ) : (
        <>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              {isRunning && (
                <Loader2
                  className="h-3 w-3 shrink-0 animate-spin"
                  style={{ color: "var(--accent)" }}
                  aria-label={
                    locale === "vi" ? "Đang phản hồi" : "Generating"
                  }
                />
              )}
              <div
                className={`truncate ${active ? "font-semibold" : "font-normal"}`}
              >
                {s.title}
              </div>
              {draftPreview && (
                <span
                  data-testid="session-draft-badge"
                  title={`${locale === "vi" ? "Bản nháp" : "Draft"}: ${draftPreview}`}
                  className="inline-flex items-center rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold shrink-0"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  {locale === "vi" ? "Bản nháp" : "Draft"}
                </span>
              )}
              {s.settings?.isBriefing && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold shrink-0"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                >
                  {s.settings.hasUnreadBriefing && (
                    <span
                      className="inline-block h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: "var(--accent)" }}
                    />
                  )}
                  Briefing
                </span>
              )}
            </div>
            {draftPreview && (
              <div
                className="truncate text-[10.5px] mt-0.5 italic"
                style={{ color: "var(--text-muted)" }}
                title={draftPreview}
              >
                {draftPreview}
              </div>
            )}
            {s.documentTitle && (
              <div
                className="truncate text-[10.5px] flex items-center gap-1 mt-0.5"
                style={{ color: "var(--text-muted)" }}
              >
                <BookOpen className="h-2.5 w-2.5 shrink-0" />
                <span className="truncate">{s.documentTitle}</span>
              </div>
            )}
          </div>

          {s.kind === "standalone" && (
            <div
              className="relative shrink-0"
              ref={menuOpen ? menuRef : undefined}
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setMenuSessionId(menuOpen ? null : s.id)}
                className={`rounded-lg p-1 cursor-pointer transition-opacity hover:bg-[var(--bg-secondary)] ${
                  menuOpen
                    ? "opacity-100"
                    : "opacity-0 group-hover:opacity-100 focus:opacity-100"
                }`}
                style={{ color: "var(--text-muted)" }}
                title={locale === "vi" ? "Tùy chọn" : "Options"}
              >
                <MoreHorizontal className="h-3.5 w-3.5" />
              </button>

              {menuOpen && (
                <div
                  className="absolute right-0 top-full mt-1 z-40 w-48 rounded-xl border p-1 shadow-xl space-y-0.5 text-xs"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onTogglePin(s.id, !s.isPinned);
                      setMenuSessionId(null);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)]"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Pin className="h-3.5 w-3.5 opacity-70" />
                    <span>
                      {s.isPinned
                        ? locale === "vi"
                          ? "Bỏ ghim"
                          : "Unpin"
                        : locale === "vi"
                          ? "Ghim lên đầu"
                          : "Pin to top"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setRenamingId(s.id);
                      setRenameDraft(s.title);
                      setMenuSessionId(null);
                    }}
                    className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--bg-secondary)]"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Pencil className="h-3.5 w-3.5 opacity-70" />
                    <span>{locale === "vi" ? "Đổi tên" : "Rename"}</span>
                  </button>

                  {projects.length > 0 && (
                    <div
                      className="my-1 border-t pt-1 space-y-0.5"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div
                        className="px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {locale === "vi" ? "Dự án" : "Project"}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onMoveToProject(s.id, null);
                          setMenuSessionId(null);
                        }}
                        className="w-full flex items-center justify-between rounded-lg px-2.5 py-1 text-left text-[11.5px] cursor-pointer hover:bg-[var(--bg-secondary)]"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        <span>{locale === "vi" ? "Không có" : "None"}</span>
                        {!s.projectId && <Check className="h-3 w-3" />}
                      </button>
                      {projects.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            onMoveToProject(s.id, p.id);
                            setMenuSessionId(null);
                          }}
                          className="w-full flex items-center justify-between gap-1.5 rounded-lg px-2.5 py-1 text-left text-[11.5px] cursor-pointer hover:bg-[var(--bg-secondary)]"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          <span className="truncate">{p.name}</span>
                          {s.projectId === p.id && (
                            <Check className="h-3 w-3 shrink-0" />
                          )}
                        </button>
                      ))}
                    </div>
                  )}

                  <div
                    className="my-1 border-t pt-1"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMenuSessionId(null);
                        onDeleteSession(s.id);
                      }}
                      className="w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-left cursor-pointer hover:bg-[var(--danger-soft)]"
                      style={{ color: "var(--danger)" }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{locale === "vi" ? "Xóa hội thoại" : "Delete"}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
