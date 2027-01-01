"use client";

import type React from "react";
import {
  Bold,
  CheckSquare,
  Code,
  Code2,
  Columns2,
  Eye,
  Heading2,
  ImagePlus,
  Italic,
  Link2,
  List,
  Loader2,
  MapPin,
  MessageSquareQuote,
  Paperclip,
  Quote,
  Sigma,
  Sparkles,
} from "lucide-react";
import type { EditorView } from "@codemirror/view";
import type { Locale, TranslationKey } from "@/lib/i18n/translations";
import { toggleBlockPrefix, toggleWrap } from "./cm-keymap";
import type { ObsidianViewMode } from "./ObsidianEditor";

interface ObsidianEditorToolbarProps {
  t: (key: TranslationKey) => string;
  locale: Locale;
  readOnly: boolean;
  compact: boolean;
  viewMode: ObsidianViewMode;
  effectiveViewMode: ObsidianViewMode;
  uploadingImage: boolean;
  uploadError: string | null;
  currentUnit?: number;
  currentUnitLabel?: string;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  attachmentInputRef: React.RefObject<HTMLInputElement | null>;
  onSelectMode: (mode: ObsidianViewMode) => void;
  onRunInEditorView: (fn: (view: EditorView) => void) => void;
  onInsertBlockSnippet: (snippet: string, cursorOffset?: number) => void;
  onInsertAtCursor: (
    before: string,
    after?: string,
    placeholder?: string,
    triggerAutocomplete?: boolean
  ) => void;
  onUploadFiles: (files: File[], forceAttachment?: boolean) => void;
}

function ObsidianUploadButtons({
  t,
  locale,
  viewMode,
  uploadingImage,
  fileInputRef,
  attachmentInputRef,
  onSelectMode,
  onUploadFiles,
}: {
  t: (key: TranslationKey) => string;
  locale: Locale;
  viewMode: ObsidianViewMode;
  uploadingImage: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  attachmentInputRef: React.RefObject<HTMLInputElement | null>;
  onSelectMode: (mode: ObsidianViewMode) => void;
  onUploadFiles: (files: File[], forceAttachment?: boolean) => void;
}) {
  const triggerInput = (ref: React.RefObject<HTMLInputElement | null>) => {
    if (viewMode === "reading") {
      onSelectMode("live");
      requestAnimationFrame(() => ref.current?.click());
    } else {
      ref.current?.click();
    }
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        multiple
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length > 0) onUploadFiles(files);
          e.target.value = "";
        }}
        className="hidden"
      />
      <button
        type="button"
        disabled={uploadingImage}
        onClick={() => triggerInput(fileInputRef)}
        className="rounded-md p-1.5 cursor-pointer hover:bg-[var(--bg-elevated)] transition-colors disabled:opacity-50"
        style={{ color: "var(--text-secondary)" }}
        title={uploadingImage ? t("uploadingImage") : t("insertImage")}
        aria-label={t("insertImage")}
      >
        {uploadingImage ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <ImagePlus className="h-3.5 w-3.5" />
        )}
      </button>

      <input
        ref={attachmentInputRef}
        type="file"
        accept=".pdf,.docx,.pptx,.xlsx,.xls,.csv,.tsv,.md,.markdown,.txt,.html,.htm,.epub,.json,.yaml,.yml,.py,.ts,.tsx,.js,.jsx,.sql,.css,.java,.go,.rs,.c,.cpp,.mp3,.wav,.m4a,.ogg,.mp4,.webm,.mov,.png,.jpg,.jpeg,.webp,.gif,.svg"
        multiple
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length > 0) onUploadFiles(files, true);
          e.target.value = "";
        }}
        className="hidden"
      />
      <button
        type="button"
        disabled={uploadingImage}
        onClick={() => triggerInput(attachmentInputRef)}
        className="rounded-md p-1.5 cursor-pointer hover:bg-[var(--bg-elevated)] transition-colors disabled:opacity-50"
        style={{ color: "var(--accent)" }}
        title={
          locale === "vi"
            ? "Đính kèm tài liệu từ máy (PDF, Word, Excel, PPT, Code, Audio/Video...)"
            : "Attach local document (PDF, DOCX, Excel, PPTX, Code, Audio/Video...)"
        }
        aria-label={locale === "vi" ? "Đính kèm tài liệu" : "Attach document"}
      >
        <Paperclip className="h-3.5 w-3.5" />
      </button>
    </>
  );
}

export function ObsidianEditorToolbar({
  t,
  locale,
  readOnly,
  compact,
  viewMode,
  effectiveViewMode,
  uploadingImage,
  uploadError,
  currentUnit,
  currentUnitLabel,
  fileInputRef,
  attachmentInputRef,
  onSelectMode,
  onRunInEditorView,
  onInsertBlockSnippet,
  onInsertAtCursor,
  onUploadFiles,
}: ObsidianEditorToolbarProps) {
  const tools = [
    {
      icon: Bold,
      title: t("editorBold"),
      run: () => onRunInEditorView((view) => toggleWrap(view, "**")),
    },
    {
      icon: Italic,
      title: t("editorItalic"),
      run: () => onRunInEditorView((view) => toggleWrap(view, "*")),
    },
    {
      icon: Heading2,
      title: t("editorHeading"),
      run: () => onRunInEditorView((view) => toggleBlockPrefix(view, "## ")),
    },
    {
      icon: List,
      title: t("editorBulletList"),
      run: () => onRunInEditorView((view) => toggleBlockPrefix(view, "- ")),
    },
    {
      icon: CheckSquare,
      title: t("editorChecklist"),
      run: () => onRunInEditorView((view) => toggleBlockPrefix(view, "- [ ] ")),
    },
    {
      icon: Quote,
      title: t("editorQuote"),
      run: () => onRunInEditorView((view) => toggleBlockPrefix(view, "> ")),
    },
    {
      icon: MessageSquareQuote,
      title: t("editorCallout"),
      run: () => {
        const label = locale === "vi" ? "Ghi chú nổi bật" : "Key takeaway";
        onInsertBlockSnippet(`> [!tip] ${label}\n> `);
      },
    },
    {
      icon: Code,
      title: t("editorCode"),
      run: () => onRunInEditorView((view) => toggleWrap(view, "`")),
    },
    {
      icon: Sigma,
      title: t("editorMath"),
      run: () => onRunInEditorView((view) => toggleWrap(view, "$")),
    },
    {
      icon: Link2,
      title: t("editorWikilink"),
      run: () => onInsertAtCursor("[[", "", "", true),
    },
  ];

  const modeButtons: Array<{
    id: ObsidianViewMode;
    icon: typeof Sparkles;
    label: string;
  }> = readOnly
    ? [{ id: "reading", icon: Eye, label: t("editorModeReading") }]
    : [
        { id: "live", icon: Sparkles, label: t("editorModeLive") },
        { id: "source", icon: Code2, label: t("editorModeSource") },
        ...(compact
          ? []
          : [
              {
                id: "split" as const,
                icon: Columns2,
                label: t("editorModeSplit"),
              },
            ]),
        {
          id: "reading",
          icon: Eye,
          label: t("editorModeReading"),
        },
      ];

  return (
    <div
      className="flex flex-wrap items-center justify-between gap-1.5 border-b px-2.5 py-1.5 shrink-0"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-center gap-0.5">
        {!readOnly &&
          tools.map((tool) => {
            const Icon = tool.icon;
            return (
              <button
                key={tool.title}
                type="button"
                onClick={tool.run}
                className="rounded-md p-1.5 cursor-pointer hover:bg-[var(--bg-elevated)] transition-colors"
                style={{ color: "var(--text-secondary)" }}
                title={tool.title}
                aria-label={tool.title}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            );
          })}

        {!readOnly && (
          <ObsidianUploadButtons
            t={t}
            locale={locale}
            viewMode={viewMode}
            uploadingImage={uploadingImage}
            fileInputRef={fileInputRef}
            attachmentInputRef={attachmentInputRef}
            onSelectMode={onSelectMode}
            onUploadFiles={onUploadFiles}
          />
        )}

        {uploadError && (
          <span
            className="ml-1 text-[11px] font-medium"
            style={{ color: "var(--danger)" }}
          >
            {uploadError}
          </span>
        )}

        {!readOnly && currentUnit !== undefined && currentUnitLabel && (
          <button
            type="button"
            onClick={() =>
              onInsertAtCursor(
                ` [[unit:${currentUnit}|${currentUnitLabel}]] `,
                "",
                ""
              )
            }
            className="ml-1 inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
              color: "var(--accent)",
            }}
            title={`[[unit:${currentUnit}|${currentUnitLabel}]]`}
          >
            <MapPin className="h-3 w-3" />
            <span className="hidden sm:inline truncate max-w-[120px]">
              {currentUnitLabel}
            </span>
          </button>
        )}
      </div>

      <div
        className="inline-flex items-center rounded-lg border p-0.5 text-[11px]"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {modeButtons.map((btn) => {
          const Icon = btn.icon;
          const active = effectiveViewMode === btn.id;
          return (
            <button
              key={btn.id}
              type="button"
              onClick={() => onSelectMode(btn.id)}
              title={btn.label}
              aria-label={btn.label}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? "var(--accent-soft)" : "transparent",
                color: active ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <Icon className="h-3 w-3" />
              <span>{btn.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
