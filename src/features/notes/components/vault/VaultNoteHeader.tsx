"use client";

import { Pin, Copy, Check, Trash2, FileText, Columns2, AlertCircle, ChevronDown, Clock, BookmarkPlus } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { NOTE_TEMPLATES, type NoteTemplate } from "@/lib/learning/note-templates";
import type { CustomNoteTemplateItem, NoteCategory, NoteItem } from "@/contracts";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import { NoteAiMenu } from "../NoteAiMenu";
import { NoteDownloadMenu } from "../NoteDownloadMenu";
import { AnchoredMenu } from "../AnchoredMenu";
import type { NoteAiAction } from "../../schemas";

interface VaultNoteHeaderProps {
  readOnly: boolean;
  title: string;
  markDirty: () => void;
  setTitle: React.Dispatch<React.SetStateAction<string>>;
  persist: (leaving?: boolean) => Promise<void>;
  t: ReturnType<typeof useApp>["t"];
  saveState: "idle" | "saving" | "saved" | "error";
  locale: "vi" | "en";
  templatesTriggerRef: React.RefObject<HTMLButtonElement | null>;
  setShowTemplates: React.Dispatch<React.SetStateAction<boolean>>;
  setShowAiMenu: React.Dispatch<React.SetStateAction<boolean>>;
  showTemplates: boolean;
  content: string;
  applyTemplate: (tpl: NoteTemplate) => void;
  customTemplates?: CustomNoteTemplateItem[];
  onApplyCustomTemplate?: (tpl: CustomNoteTemplateItem) => void;
  onSaveAsTemplate?: () => void;
  onOpenHistory?: () => void;
  showAiMenu: boolean;
  aiLoading: string | null;
  documentId: string | null;
  handleRunAi: (action: NoteAiAction) => Promise<void>;
  setIsPinned: React.Dispatch<React.SetStateAction<boolean>>;
  isPinned: boolean;
  canSplit: boolean;
  onSplitRight: (() => void) | undefined;
  note: NoteItem;
  snapshot: () => { title: string; content: string; documentId: string | null; folderId: string | null; category: NoteCategory; tags: string[]; aliases: string[]; properties: Record<string, string>; isPinned: boolean; unitIndex: number | null; unitLabel: string; };
  documents: VaultDocSummary[];
  handleCopy: () => void;
  copied: boolean;
  onDeleteNote: (note: NoteItem) => void;
}

export function VaultNoteHeader({
  readOnly, title, markDirty, setTitle, persist, t, saveState, locale, templatesTriggerRef,
  setShowTemplates, setShowAiMenu, showTemplates, content, applyTemplate,
  customTemplates = [], onApplyCustomTemplate, onSaveAsTemplate, onOpenHistory, showAiMenu,
  aiLoading, documentId, handleRunAi, setIsPinned, isPinned, canSplit, onSplitRight, note,
  snapshot, documents, handleCopy, copied, onDeleteNote,
}: VaultNoteHeaderProps) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 shrink-0"
      style={{
        backgroundColor: "var(--bg-primary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-1 min-w-[180px] items-center gap-2">
        <input
          type="text"
          readOnly={readOnly}
          value={title}
          onChange={(e) => {
            markDirty();
            setTitle(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void persist();
              e.currentTarget.blur();
            }
          }}
          onBlur={() => void persist()}
          placeholder={t("noteTitlePlaceholder")}
          className="w-full bg-transparent text-lg font-bold tracking-tight outline-none placeholder:opacity-45"
          style={{ color: "var(--text-primary)" }}
        />
        {saveState === "error" ? (
          <button
            type="button"
            onClick={() => void persist()}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold shrink-0 cursor-pointer"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
            title={locale === "vi" ? "Lưu thất bại — bấm thử lại" : "Save failed — click to retry"}
          >
            <AlertCircle className="h-3 w-3" />
            <span>{locale === "vi" ? "Thử lại" : "Retry"}</span>
          </button>
        ) : (
          <span
            className="text-[10px] shrink-0"
            style={{ color: "var(--text-muted)" }}
          >
            {saveState === "saving"
              ? t("autoSaving")
              : saveState === "saved"
                ? t("autoSaved")
                : ""}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1 min-w-0">
        {!readOnly && (
          <>
            <div className="relative">
              <button
                ref={templatesTriggerRef}
                type="button"
                onClick={() => {
                  setShowTemplates((v) => !v);
                  setShowAiMenu(false);
                }}
                aria-expanded={showTemplates}
                aria-haspopup="menu"
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer hover:opacity-85 transition-colors"
                style={{
                  backgroundColor: showTemplates
                    ? "var(--accent-soft)"
                    : "var(--bg-elevated)",
                  borderColor: showTemplates
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: showTemplates
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                <FileText className="h-3 w-3 shrink-0" />
                <span className="hidden md:inline">{t("chooseTemplate")}</span>
                <ChevronDown
                  className={`h-3 w-3 shrink-0 transition-transform ${
                    showTemplates ? "rotate-180" : ""
                  }`}
                />
              </button>
              <AnchoredMenu
                open={showTemplates}
                anchorRef={templatesTriggerRef}
                onClose={() => setShowTemplates(false)}
                align="right"
                width={260}
              >
                {(content.trim()
                  ? NOTE_TEMPLATES.filter((tpl) => tpl.id !== "blank")
                  : NOTE_TEMPLATES
                ).map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    role="menuitem"
                    onClick={() => applyTemplate(tpl)}
                    className="w-full rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-secondary)] cursor-pointer transition-colors"
                  >
                    <div className="text-xs font-semibold">
                      {tpl.label[locale]}
                    </div>
                    <div
                      className="text-[10px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {tpl.description[locale]}
                    </div>
                  </button>
                ))}
                {customTemplates.length > 0 && (
                  <>
                    <div
                      className="my-1 border-t px-2 pt-1.5 text-[10px] font-bold uppercase tracking-wider"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-muted)",
                      }}
                    >
                      {locale === "vi" ? "Mẫu của bạn" : "Your templates"}
                    </div>
                    {customTemplates.map((ct) => (
                      <button
                        key={ct.id}
                        type="button"
                        role="menuitem"
                        onClick={() => onApplyCustomTemplate?.(ct)}
                        className="w-full rounded-lg px-2.5 py-1.5 text-left hover:bg-[var(--bg-secondary)] cursor-pointer transition-colors"
                      >
                        <div className="text-xs font-semibold truncate">{ct.name}</div>
                        {ct.description && (
                          <div
                            className="text-[10px] truncate"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {ct.description}
                          </div>
                        )}
                      </button>
                    ))}
                  </>
                )}
                {onSaveAsTemplate && content.trim() && (
                  <div
                    className="mt-1 border-t pt-1"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={onSaveAsTemplate}
                      className="flex w-full items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold cursor-pointer hover:bg-[var(--bg-secondary)]"
                      style={{ color: "var(--accent)" }}
                    >
                      <BookmarkPlus className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {locale === "vi"
                          ? "Lưu ghi chú này thành bản mẫu"
                          : "Save current note as template"}
                      </span>
                    </button>
                  </div>
                )}
              </AnchoredMenu>
            </div>

            <NoteAiMenu
              open={showAiMenu}
              loadingAction={aiLoading}
              hasDocument={Boolean(documentId)}
              hasContent={Boolean(content.trim())}
              className="relative"
              onToggle={() => {
                setShowAiMenu((v) => !v);
                setShowTemplates(false);
              }}
              onClose={() => setShowAiMenu(false)}
              onRunAction={(action) => void handleRunAi(action)}
            />

            <button
              type="button"
              onClick={() => {
                markDirty();
                setIsPinned((p) => !p);
              }}
              className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
              style={{
                backgroundColor: isPinned
                  ? "var(--accent-soft)"
                  : "var(--bg-elevated)",
                borderColor: isPinned ? "var(--accent)" : "var(--border-subtle)",
                color: isPinned ? "var(--accent)" : "var(--text-secondary)",
              }}
              title={isPinned ? t("unpinNote") : t("pinNote")}
              aria-label={isPinned ? t("unpinNote") : t("pinNote")}
            >
              <Pin className="h-3.5 w-3.5" />
            </button>
          </>
        )}

        {canSplit && onSplitRight && (
          <button
            type="button"
            onClick={onSplitRight}
            className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={t("vaultSplitRight")}
            aria-label={t("vaultSplitRight")}
          >
            <Columns2 className="h-3.5 w-3.5" />
          </button>
        )}

        {!readOnly && onOpenHistory && (
          <button
            type="button"
            onClick={onOpenHistory}
            className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title={locale === "vi" ? "Lịch sử phiên bản & Khôi phục" : "Version History & Restore"}
            aria-label={locale === "vi" ? "Lịch sử phiên bản" : "Version History"}
          >
            <Clock className="h-3.5 w-3.5" />
          </button>
        )}

        <NoteDownloadMenu note={{
          ...note, ...snapshot(),
          documentTitle: documents.find((doc) => doc.id === documentId)?.title,
        }} />
        <button
          type="button"
          onClick={handleCopy}
          className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
          title={copied ? t("copied") : t("copyMarkdown")}
          aria-label={t("copyMarkdown")}
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-green-600" />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
        </button>

        {!readOnly && (
          <button
            type="button"
            onClick={() => {
              onDeleteNote({ ...note, ...snapshot(), updatedAt: Date.now() });
            }}
            className="rounded-lg border p-1.5 cursor-pointer hover:opacity-80"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--danger)",
            }}
            title={t("delete")}
            aria-label={t("delete")}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
