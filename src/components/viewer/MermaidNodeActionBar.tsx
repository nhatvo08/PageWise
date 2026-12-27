"use client";

import { useEffect, useState } from "react";
import {
  Check,
  FileText,
  Layers,
  Loader2,
  MapPin,
  MessageSquare,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { TranslationKey } from "@/lib/i18n/translations";

export interface SelectedMapNode {
  id: string | null;
  label: string;
  level: number;
  unitIndex: number | null;
}

interface MermaidNodeActionBarProps {
  node: SelectedMapNode;
  locale: "vi" | "en";
  t: (key: TranslationKey) => string;
  canEditTree: boolean;
  aiBusy: boolean;
  onRenameNode?: (nodeId: string, nextLabel: string) => void;
  onAddChildNode?: (parentId: string, childLabel: string) => void;
  onDeleteNode?: (nodeId: string) => void;
  onAiExpandNode?: (label: string) => void;
  onOpenWikiLink?: (label: string) => void;
  onNavigateUnit?: (unitIndex: number) => void;
  onAskTutor?: (label: string, unitIndex: number | null) => void;
  onCreateFlashcard?: (label: string, unitIndex: number | null) => void;
  onClose: () => void;
}

function NodeTreeEditButtons({
  node,
  t,
  onStartRename,
  onStartAddChild,
  onDeleteNode,
  onClose,
}: {
  node: SelectedMapNode;
  t: (key: TranslationKey) => string;
  onStartRename: () => void;
  onStartAddChild: () => void;
  onDeleteNode?: (nodeId: string) => void;
  onClose: () => void;
}) {
  return (
    <>
      <button
        type="button"
        onClick={onStartRename}
        className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-85"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      >
        <Pencil className="h-3 w-3" />
        <span>{t("mapRenameNode")}</span>
      </button>

      <button
        type="button"
        onClick={onStartAddChild}
        className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-85"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-primary)",
        }}
      >
        <Plus className="h-3 w-3" />
        <span>{t("mapAddChildNode")}</span>
      </button>

      {node.level > 0 && onDeleteNode && node.id && (
        <button
          type="button"
          onClick={() => {
            onDeleteNode(node.id!);
            onClose();
          }}
          className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-85"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
            color: "var(--danger)",
          }}
          title={t("mapDeleteBranch")}
        >
          <Trash2 className="h-3 w-3" />
        </button>
      )}
    </>
  );
}

function NodeEditDraftForm({
  draft,
  t,
  onChangeDraft,
  onSubmit,
  onCancel,
}: {
  draft: string;
  t: (key: TranslationKey) => string;
  onChangeDraft: (value: string) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="flex items-center gap-1.5">
      <input
        type="text"
        value={draft}
        onChange={(e) => onChangeDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onSubmit();
          } else if (e.key === "Escape") {
            onCancel();
          }
        }}
        placeholder={t("mapNodeNamePlaceholder")}
        className="flex-1 rounded-lg border px-2.5 py-1 text-xs outline-none"
        style={{
          backgroundColor: "var(--bg-primary)",
          borderColor: "var(--accent)",
          color: "var(--text-primary)",
        }}
        autoFocus
      />
      <button
        type="button"
        onClick={onSubmit}
        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
        style={{
          backgroundColor: "var(--accent)",
          color: "var(--accent-foreground)",
        }}
      >
        <Check className="h-3 w-3" />
        <span>{t("save")}</span>
      </button>
      <button
        type="button"
        onClick={onCancel}
        className="rounded-lg border px-2 py-1 text-[11px] cursor-pointer"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
          color: "var(--text-secondary)",
        }}
      >
        {t("cancel")}
      </button>
    </div>
  );
}

export function MermaidNodeActionBar({
  node,
  locale,
  t,
  canEditTree,
  aiBusy,
  onRenameNode,
  onAddChildNode,
  onDeleteNode,
  onAiExpandNode,
  onOpenWikiLink,
  onNavigateUnit,
  onAskTutor,
  onCreateFlashcard,
  onClose,
}: MermaidNodeActionBarProps) {
  const [editMode, setEditMode] = useState<"none" | "rename" | "add_child">("none");
  const [draft, setDraft] = useState("");

  useEffect(() => {
    setEditMode("none");
    setDraft("");
  }, [node.id, node.label]);

  const submitEdit = () => {
    const clean = draft.trim();
    if (!clean || !node.id) {
      setEditMode("none");
      return;
    }
    if (editMode === "rename") {
      onRenameNode?.(node.id, clean);
    } else if (editMode === "add_child") {
      onAddChildNode?.(node.id, clean);
    }
    setEditMode("none");
    setDraft("");
  };

  return (
    <div
      className="border-b px-3 py-2 text-xs space-y-2"
      style={{
        backgroundColor: "var(--accent-soft)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className="font-semibold truncate max-w-[240px]"
          style={{ color: "var(--text-primary)" }}
          title={node.label}
        >
          {node.label}
        </span>

        <div className="flex flex-wrap items-center gap-1">
          {canEditTree && node.id && (
            <NodeTreeEditButtons
              node={node}
              t={t}
              onStartRename={() => {
                setEditMode("rename");
                setDraft(node.label);
              }}
              onStartAddChild={() => {
                setEditMode("add_child");
                setDraft("");
              }}
              onDeleteNode={onDeleteNode}
              onClose={onClose}
            />
          )}

          {onAiExpandNode && (
            <button
              type="button"
              disabled={aiBusy}
              onClick={() => onAiExpandNode(node.label)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {aiBusy ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <Sparkles className="h-3 w-3" />
              )}
              <span>{t("mapAiExpandBranch")}</span>
            </button>
          )}

          {onOpenWikiLink && (
            <button
              type="button"
              onClick={() => onOpenWikiLink(node.label)}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--accent)",
              }}
              title={`[[${node.label}]]`}
            >
              <FileText className="h-3 w-3" />
              <span>{t("mapOpenWikiNote")}</span>
            </button>
          )}

          {node.unitIndex && onNavigateUnit && (
            <button
              type="button"
              onClick={() => onNavigateUnit(node.unitIndex!)}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--accent)",
                color: "var(--accent)",
              }}
            >
              <MapPin className="h-3 w-3" />
              <span>
                {locale === "vi"
                  ? `Mục ${node.unitIndex}`
                  : `#${node.unitIndex}`}
              </span>
            </button>
          )}

          {onAskTutor && (
            <button
              type="button"
              onClick={() => onAskTutor(node.label, node.unitIndex)}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <MessageSquare className="h-3 w-3" />
              <span>{t("mapAskTutor")}</span>
            </button>
          )}

          {onCreateFlashcard && (
            <button
              type="button"
              onClick={() => onCreateFlashcard(node.label, node.unitIndex)}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <Layers className="h-3 w-3" />
              <span>{t("actionFlashcard")}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-0.5 cursor-pointer opacity-70 hover:opacity-100"
            aria-label={locale === "vi" ? "Đóng" : "Close"}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {editMode !== "none" && (
        <NodeEditDraftForm
          draft={draft}
          t={t}
          onChangeDraft={setDraft}
          onSubmit={submitEdit}
          onCancel={() => setEditMode("none")}
        />
      )}
    </div>
  );
}
