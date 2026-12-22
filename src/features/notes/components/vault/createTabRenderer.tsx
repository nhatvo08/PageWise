"use client";

import { FilePlus2, CalendarDays, Share2, LayoutDashboard, Command } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { useVaultState, type VaultTab } from "../../hooks/useVaultState";
import type { ObsidianEditorHandle } from "../editor/ObsidianEditor";
import { VaultNotePane } from "./VaultNotePane";
import type { NoteItem } from "@/contracts";
import { CrossDocSynthesisPanel, VaultGraphView, CanvasWorkspace } from "./VaultViews";

interface CreateTabRendererArgs {
  t: ReturnType<typeof useApp>["t"];
  runSafe: <T>(fn: () => Promise<T>, fallbackVi: string, fallbackEn: string) => Promise<T | null>;
  vault: ReturnType<typeof useVaultState>;
  openQuickSwitcher: () => void;
  selectedNoteIds: string[];
  selectedDocIds: string[];
  setSelectedDocIds: React.Dispatch<React.SetStateAction<string[]>>;
  setSelectedNoteIds: React.Dispatch<React.SetStateAction<string[]>>;
  openWikiLinkAndScroll: (targetTitle: string, heading?: string) => Promise<void>;
  handleOpenDocument: (docId: string) => void;
  handleClickTag: (tag: string) => void;
  splitTab: VaultTab | null;
  focusedPane: 'split' | 'primary';
  handleNavigateUnit: (docId: string, unitIndex: number) => void;
  allTagNames: string[];
  primaryEditorRef: React.RefObject<ObsidianEditorHandle | null>;
  splitEditorRef: React.RefObject<ObsidianEditorHandle | null>;
  inspectorOpen: boolean;
  inspectedNote: NoteItem | null;
  updateOutline: (id: string, content: string) => void;
}

export function createTabRenderer({
  t, runSafe, vault, openQuickSwitcher, selectedNoteIds, selectedDocIds, setSelectedDocIds,
  setSelectedNoteIds, openWikiLinkAndScroll, handleOpenDocument, handleClickTag, splitTab,
  focusedPane, handleNavigateUnit, allTagNames, primaryEditorRef, splitEditorRef,
  inspectorOpen, inspectedNote, updateOutline,
}: CreateTabRendererArgs) {
  const renderTabContent = (tab: VaultTab | null, isPrimary: boolean) => {
    if (!tab) {
      return (
        <div className="flex h-full flex-col items-center justify-center p-8 text-center space-y-4">
          <div className="space-y-1.5 max-w-md">
            <h2 className="text-lg font-bold tracking-tight">
              {t("vaultEmptyStateTitle")}
            </h2>
            <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              {t("vaultEmptyStateDesc")}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() =>
                void runSafe(
                  () => vault.handleCreateNote(),
                  "Không thể tạo ghi chú",
                  "Failed to create note"
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer hover:opacity-90"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>{t("vaultNewStandaloneNote")}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                void runSafe(
                  () => vault.handleOpenDailyNote(),
                  "Không thể mở nhật ký hôm nay",
                  "Failed to open daily note"
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              <span>{t("vaultDailyNote")}</span>
            </button>
            <button
              type="button"
              onClick={() => vault.openGraphTab()}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Share2 className="h-3.5 w-3.5" />
              <span>{t("vaultGraph")}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                void runSafe(
                  () => vault.handleCreateCanvas(),
                  "Không thể tạo Canvas",
                  "Failed to create canvas"
                )
              }
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <LayoutDashboard className="h-3.5 w-3.5" />
              <span>{t("vaultNewCanvas")}</span>
            </button>
            <button
              type="button"
              onClick={openQuickSwitcher}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer hover:opacity-85"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Command className="h-3.5 w-3.5" />
              <span>Ctrl+Shift+K</span>
            </button>
          </div>
        </div>
      );
    }

    if (tab.kind === "synthesis") {
      return (
        <div className="h-full overflow-y-auto p-5">
          <div className="mx-auto max-w-4xl">
            <CrossDocSynthesisPanel
              variant="default"
              docs={vault.documents}
              notes={vault.notes.map((n) => ({
                id: n.id,
                title: n.title,
                hasContent: Boolean(n.content.trim()),
              }))}
              selectedNoteIds={selectedNoteIds}
              selectedDocIds={selectedDocIds}
              onToggleDoc={(docId) =>
                setSelectedDocIds((prev) =>
                  prev.includes(docId)
                    ? prev.filter((x) => x !== docId)
                    : prev.length >= 8
                      ? prev
                      : [...prev, docId]
                )
              }
              onToggleNote={(noteId) =>
                setSelectedNoteIds((prev) =>
                  prev.includes(noteId)
                    ? prev.filter((x) => x !== noteId)
                    : prev.length >= 20
                      ? prev
                      : [...prev, noteId]
                )
              }
              onClearSelection={() => {
                setSelectedNoteIds([]);
                setSelectedDocIds([]);
              }}
              onNoteSaved={(created) => {
                vault.handleNoteUpdated(created);
                vault.openNoteTab(created);
              }}
              onOpenWikiLink={(target, heading) =>
                void openWikiLinkAndScroll(target, heading)
              }
              onOpenDocument={handleOpenDocument}
              onClickTag={handleClickTag}
            />
          </div>
        </div>
      );
    }

    if (tab.kind === "graph") {
      return (
        <VaultGraphView
          refreshSignal={vault.graphVersion}
          onOpenNoteById={(id) => {
            const found = vault.noteById.get(id);
            if (found) vault.openNoteTab(found);
          }}
          onOpenGhostNote={(title) =>
            void vault.handleOpenOrCreateWikiLink(title)
          }
          onOpenDocument={handleOpenDocument}
          onClickTag={handleClickTag}
        />
      );
    }

    if (tab.kind === "canvas" && tab.entityId) {
      const canvasObj = vault.canvases.find((c) => c.id === tab.entityId);
      if (!canvasObj) return null;
      return (
        <CanvasWorkspace
          key={canvasObj.id}
          canvas={canvasObj}
          shortcutsEnabled={!splitTab || isPrimary === (focusedPane === "primary")}
          notes={vault.notes}
          documents={vault.documents}
          highlights={vault.highlights}
          isDeleted={vault.deletingCanvasIds.has(canvasObj.id)}
          onCanvasUpdated={vault.handleCanvasUpdated}
          onNoteUpdated={vault.handleNoteUpdated}
          onNoteCreated={(created) => {
            vault.setNotes((prev) =>
              prev.some((n) => n.id === created.id) ? prev : [created, ...prev]
            );
            vault.bumpGraphVersion();
          }}
          onOpenNote={(n) => vault.openNoteTab(n)}
          onOpenDocument={(docId, unitIndex) =>
            unitIndex != null
              ? handleNavigateUnit(docId, unitIndex)
              : handleOpenDocument(docId)
          }
        />
      );
    }

    if (tab.kind === "note" && tab.entityId) {
      const noteObj = vault.noteById.get(tab.entityId);
      if (!noteObj) return null;
      const isMirrorReadOnly = !isPrimary && vault.activeTabKey === tab.key;
      return (
        <VaultNotePane
          key={noteObj.id}
          note={noteObj}
          shortcutsEnabled={!splitTab || isPrimary === (focusedPane === "primary")}
          allNotes={vault.notes}
          folders={vault.folders}
          documents={vault.documents}
          allTags={allTagNames}
          editorRef={isPrimary ? primaryEditorRef : splitEditorRef}
          readOnly={isMirrorReadOnly}
          isDeleted={vault.pendingDeletedNoteId === noteObj.id}
          canSplit={isPrimary && !splitTab}
          onSplitRight={() => vault.setSplitTabKey(tab.key)}
          onNoteUpdated={vault.handleNoteUpdated}
          onLiveContentChange={inspectorOpen && inspectedNote?.id === noteObj.id ? updateOutline : undefined}
          onDeleteNote={vault.handleDeleteNote}
          resolveNote={vault.resolveNoteByTitle}
          onOpenCanvas={vault.registerAndOpenCanvas}
          onOpenWikiLink={(target, heading) =>
            void openWikiLinkAndScroll(target, heading)
          }
          onOpenDocument={handleOpenDocument}
          onClickTag={handleClickTag}
          onNavigateUnit={handleNavigateUnit}
        />
      );
    }

    return null;
  };

  return { renderTabContent };
}
