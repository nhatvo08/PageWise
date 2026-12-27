"use client";

import {
  Maximize2, Copy, Scissors, Trash2, Group, Ungroup, Lock, Unlock, ArrowUpToLine,
  ArrowDownToLine, Sparkles, FilePlus2, Pencil, Database, Table2, Paintbrush,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { JsonCanvasNode } from "@/contracts";
import type { CanvasContextMenuState } from "./CanvasContextMenu";

interface NodeMenuProps {
  menu: CanvasContextMenuState;
  selectedCount: number;
  run: (fn: () => void) => void;
  onEditNode: (nodeId: string) => void;
  t: ReturnType<typeof useApp>["t"];
  onAutosizeNode: ((node: JsonCanvasNode) => void) | undefined;
  onConvertTextToNote: (node: JsonCanvasNode) => void;
  onEditTable: (() => void) | undefined;
  locale: "vi" | "en";
  onEditMetadata: (() => void) | undefined;
  onCopy: () => void;
  onCut: (() => void) | undefined;
  onDuplicate: () => void;
  onCopyStyle: (() => void) | undefined;
  hasCopiedStyle: boolean | undefined;
  onPasteStyle: (() => void) | undefined;
  onGroupSelection: () => void;
  onGroupLogical: (() => void) | undefined;
  hasLogicalGroup: boolean | undefined;
  onUngroupLogical: (() => void) | undefined;
  onToggleLock: () => void;
  onReorderZ: (dir: "front" | "back" | "forward" | "backward") => void;
  onOpenAi: () => void;
  onDelete: () => void;
}

const MENU_BTN_CLASS =
  "flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 hover:bg-[var(--bg-hover)] cursor-pointer";

function NodeSingleActions({
  node,
  run,
  t,
  locale,
  onEditNode,
  onAutosizeNode,
  onConvertTextToNote,
  onEditTable,
  onEditMetadata,
}: {
  node: JsonCanvasNode;
  run: (fn: () => void) => void;
  t: ReturnType<typeof useApp>["t"];
  locale: "vi" | "en";
  onEditNode: (nodeId: string) => void;
  onAutosizeNode: ((node: JsonCanvasNode) => void) | undefined;
  onConvertTextToNote: (node: JsonCanvasNode) => void;
  onEditTable: (() => void) | undefined;
  onEditMetadata: (() => void) | undefined;
}) {
  const canEdit = node.type === "text" || (node.type === "file" && Boolean(node.pwNoteId));

  return (
    <>
      {canEdit && (
        <button type="button" onClick={() => run(() => onEditNode(node.id))} className={MENU_BTN_CLASS}>
          <Pencil className="h-3.5 w-3.5 opacity-75" />
          <span>{t("canvasEditCard")}</span>
        </button>
      )}
      {onAutosizeNode && node.type !== "group" && (
        <button type="button" onClick={() => run(() => onAutosizeNode(node))} className={MENU_BTN_CLASS}>
          <Maximize2 className="h-3.5 w-3.5 opacity-75" />
          <span>{t("canvasAutosize")}</span>
        </button>
      )}
      {node.type === "text" && (
        <button type="button" onClick={() => run(() => onConvertTextToNote(node))} className={MENU_BTN_CLASS}>
          <FilePlus2 className="h-3.5 w-3.5 opacity-75" />
          <span>{t("canvasConvertToVaultNote")}</span>
        </button>
      )}
      {onEditTable && node.pwTableData && (
        <button type="button" onClick={() => run(onEditTable)} className={MENU_BTN_CLASS}>
          <Table2 className="h-3.5 w-3.5 opacity-75" />
          <span>{locale === "vi" ? "Chỉnh sửa bảng" : "Edit Table"}</span>
        </button>
      )}
      {onEditMetadata && (
        <button type="button" onClick={() => run(onEditMetadata)} className={MENU_BTN_CLASS}>
          <Database className="h-3.5 w-3.5 opacity-75" />
          <span>{locale === "vi" ? "Dữ liệu & Tags (Ctrl+M)" : "Data & Tags (Ctrl+M)"}</span>
        </button>
      )}
    </>
  );
}

function NodeClipboardAndGroupActions({
  selectedCount,
  run,
  t,
  locale,
  onCopy,
  onCut,
  onDuplicate,
  onCopyStyle,
  hasCopiedStyle,
  onPasteStyle,
  onGroupSelection,
  onGroupLogical,
  hasLogicalGroup,
  onUngroupLogical,
}: Pick<
  NodeMenuProps,
  | "selectedCount"
  | "run"
  | "t"
  | "locale"
  | "onCopy"
  | "onCut"
  | "onDuplicate"
  | "onCopyStyle"
  | "hasCopiedStyle"
  | "onPasteStyle"
  | "onGroupSelection"
  | "onGroupLogical"
  | "hasLogicalGroup"
  | "onUngroupLogical"
>) {
  const showStyleRow = Boolean(onCopyStyle || (hasCopiedStyle && onPasteStyle));

  return (
    <>
      <button type="button" onClick={() => run(onCopy)} className={MENU_BTN_CLASS}>
        <Copy className="h-3.5 w-3.5 opacity-75" />
        <span>{t("canvasCopy")}</span>
      </button>
      {onCut && (
        <button type="button" onClick={() => run(onCut)} className={MENU_BTN_CLASS}>
          <Scissors className="h-3.5 w-3.5 opacity-75" />
          <span>{locale === "vi" ? "Cắt (Ctrl+X)" : "Cut (Ctrl+X)"}</span>
        </button>
      )}
      <button type="button" onClick={() => run(onDuplicate)} className={MENU_BTN_CLASS}>
        <Copy className="h-3.5 w-3.5 opacity-75" />
        <span>{t("canvasDuplicate")}</span>
      </button>
      {showStyleRow && (
        <div className="flex gap-1 px-1 py-0.5">
          {onCopyStyle && (
            <button
              type="button"
              onClick={() => run(onCopyStyle)}
              className="flex flex-1 items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[10.5px] hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <Paintbrush className="h-3 w-3 opacity-75" />
              <span>{locale === "vi" ? "Chép kiểu" : "Copy Style"}</span>
            </button>
          )}
          {hasCopiedStyle && onPasteStyle && (
            <button
              type="button"
              onClick={() => run(onPasteStyle)}
              className="flex flex-1 items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[10.5px] hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: "var(--accent)", color: "var(--accent)" }}
            >
              <span>{locale === "vi" ? "Dán kiểu" : "Paste Style"}</span>
            </button>
          )}
        </div>
      )}
      {selectedCount >= 2 && (
        <button type="button" onClick={() => run(onGroupSelection)} className={MENU_BTN_CLASS}>
          <Group className="h-3.5 w-3.5 opacity-75" />
          <span>{t("canvasGroupSelected")}</span>
        </button>
      )}
      {selectedCount >= 2 && onGroupLogical && (
        <button type="button" onClick={() => run(onGroupLogical)} className={MENU_BTN_CLASS}>
          <Group className="h-3.5 w-3.5 opacity-75" />
          <span>{locale === "vi" ? "Nhóm logic (Ctrl+G)" : "Logical Group (Ctrl+G)"}</span>
        </button>
      )}
      {hasLogicalGroup && onUngroupLogical && (
        <button type="button" onClick={() => run(onUngroupLogical)} className={MENU_BTN_CLASS}>
          <Ungroup className="h-3.5 w-3.5 opacity-75" />
          <span>{locale === "vi" ? "Tách nhóm logic" : "Ungroup Logical"}</span>
        </button>
      )}
    </>
  );
}

export function NodeMenu({
  menu, selectedCount, run, onEditNode, t, onAutosizeNode, onConvertTextToNote, onEditTable,
  locale, onEditMetadata, onCopy, onCut, onDuplicate, onCopyStyle, hasCopiedStyle,
  onPasteStyle, onGroupSelection, onGroupLogical, hasLogicalGroup, onUngroupLogical,
  onToggleLock, onReorderZ, onOpenAi, onDelete,
}: NodeMenuProps) {
  if (menu.target.kind !== "node") return null;
  const node = menu.target.node;

  return (
    <>
      {selectedCount <= 1 && (
        <NodeSingleActions
          node={node}
          run={run}
          t={t}
          locale={locale}
          onEditNode={onEditNode}
          onAutosizeNode={onAutosizeNode}
          onConvertTextToNote={onConvertTextToNote}
          onEditTable={onEditTable}
          onEditMetadata={onEditMetadata}
        />
      )}

      <NodeClipboardAndGroupActions
        selectedCount={selectedCount}
        run={run}
        t={t}
        locale={locale}
        onCopy={onCopy}
        onCut={onCut}
        onDuplicate={onDuplicate}
        onCopyStyle={onCopyStyle}
        hasCopiedStyle={hasCopiedStyle}
        onPasteStyle={onPasteStyle}
        onGroupSelection={onGroupSelection}
        onGroupLogical={onGroupLogical}
        hasLogicalGroup={hasLogicalGroup}
        onUngroupLogical={onUngroupLogical}
      />

      <button type="button" onClick={() => run(onToggleLock)} className={MENU_BTN_CLASS}>
        {node.pwLocked ? (
          <Unlock className="h-3.5 w-3.5 opacity-75" />
        ) : (
          <Lock className="h-3.5 w-3.5 opacity-75" />
        )}
        <span>{node.pwLocked ? t("canvasUnlock") : t("canvasLock")}</span>
      </button>

      <button type="button" onClick={() => run(() => onReorderZ("front"))} className={MENU_BTN_CLASS}>
        <ArrowUpToLine className="h-3.5 w-3.5 opacity-75" />
        <span>{t("canvasBringFront")}</span>
      </button>
      <button type="button" onClick={() => run(() => onReorderZ("back"))} className={MENU_BTN_CLASS}>
        <ArrowDownToLine className="h-3.5 w-3.5 opacity-75" />
        <span>{t("canvasSendBack")}</span>
      </button>

      <div className="my-1 border-t" style={{ borderColor: "var(--border-subtle)" }} />
      <button
        type="button"
        onClick={() => run(onOpenAi)}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
        style={{ color: "var(--accent)" }}
      >
        <Sparkles className="h-3.5 w-3.5" />
        <span>{t("canvasAiMenu")}</span>
      </button>

      <div className="my-1 border-t" style={{ borderColor: "var(--border-subtle)" }} />
      <button
        type="button"
        onClick={() => run(onDelete)}
        className={MENU_BTN_CLASS}
        style={{ color: "var(--danger)" }}
      >
        <Trash2 className="h-3.5 w-3.5" />
        <span>{t("delete")}</span>
      </button>
    </>
  );
}
