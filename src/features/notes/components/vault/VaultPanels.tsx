"use client";

import { PanelGroup, Panel, PanelResizeHandle } from "react-resizable-panels";
import { X, Loader2 } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { HighlightItem } from "@/contracts";
import { useVaultState, type VaultTab } from "../../hooks/useVaultState";
import type { ObsidianEditorHandle } from "../editor/ObsidianEditor";
import { type VaultSidebarMode } from "./VaultRibbon";
import { VaultFileTree } from "./VaultFileTree";
import { VaultSearchPanel } from "./VaultSearchPanel";
import { VaultTagTree } from "./VaultTagTree";
import { VaultHighlightsDrawer } from "./VaultHighlightsDrawer";
import { VaultTabBar } from "./VaultTabBar";
import { VaultRightInspector } from "./VaultRightInspector";
import type { NoteItem } from "@/contracts";
import { VAULT_LAYOUT_KEY, VaultGraphView } from "./VaultViews";

interface VaultPanelsProps {
  sidebarOpen: boolean;
  vault: ReturnType<typeof useVaultState>;
  sidebarMode: VaultSidebarMode;
  urlDocFilter: string | undefined;
  runSafe: <T>(fn: () => Promise<T>, fallbackVi: string, fallbackEn: string) => Promise<T | null>;
  setPendingHeading: React.Dispatch<React.SetStateAction<{ noteId: string; heading?: string; line?: number; } | null>>;
  selectedTag: string;
  setSelectedTag: React.Dispatch<React.SetStateAction<string>>;
  inspectedNote: NoteItem | null;
  handleInsertHighlight: (hl: HighlightItem) => Promise<void>;
  setFocusedPane: React.Dispatch<React.SetStateAction<'split' | 'primary'>>;
  splitTab: VaultTab | null;
  renderTabContent: (tab: VaultTab | null, isPrimary: boolean) => React.JSX.Element | null;
  activeTab: VaultTab | null;
  focusedPane: 'split' | 'primary';
  t: ReturnType<typeof useApp>["t"];
  inspectorOpen: boolean;
  outline: { id: string; content: string; } | null;
  openWikiLinkAndScroll: (targetTitle: string, heading?: string) => Promise<void>;
  handleOpenDocument: (docId: string) => void;
  handleNavigateUnit: (docId: string, unitIndex: number) => void;
  handleLinkUnlinkedMention: (sourceNoteId: string, matchedTerm: string, targetTitle: string) => Promise<void>;
  splitNote: NoteItem | null;
  splitEditorRef: React.RefObject<ObsidianEditorHandle | null>;
  primaryEditorRef: React.RefObject<ObsidianEditorHandle | null>;
  handleClickTag: (tag: string) => void;
}

export function VaultPanels({
  sidebarOpen, vault, sidebarMode, urlDocFilter, runSafe, setPendingHeading, selectedTag,
  setSelectedTag, inspectedNote, handleInsertHighlight, setFocusedPane, splitTab,
  renderTabContent, activeTab, focusedPane, t, inspectorOpen, outline, openWikiLinkAndScroll,
  handleOpenDocument, handleNavigateUnit, handleLinkUnlinkedMention, splitNote,
  splitEditorRef, primaryEditorRef, handleClickTag,
}: VaultPanelsProps) {
  return (
    <PanelGroup
      direction="horizontal"
      autoSaveId={VAULT_LAYOUT_KEY}
      className="h-full"
    >
      {/* Left Sidebar Panel */}
      {sidebarOpen && (
        <>
          <Panel
            id="vault-left"
            order={1}
            defaultSize={21}
            minSize={15}
            maxSize={38}
            className="h-full overflow-hidden"
            style={{ backgroundColor: "var(--bg-secondary)" }}
          >
            {vault.loading ? (
              <div className="flex h-full items-center justify-center">
                <Loader2 className="h-5 w-5 animate-spin" />
              </div>
            ) : sidebarMode === "files" ? (
              <VaultFileTree
                folders={vault.folders}
                notes={vault.notes}
                canvases={vault.canvases}
                documents={vault.documents}
                activeTabKey={vault.activeTabKey}
                initialScopeFilter={urlDocFilter}
                onOpenNote={(n) => vault.openNoteTab(n)}
                onOpenCanvas={(c) => vault.openCanvasTab(c)}
                onCreateNote={(fId, dId) =>
                  void runSafe(
                    () =>
                      vault.handleCreateNote({
                        folderId: fId ?? null,
                        documentId: dId ?? null,
                      }),
                    "Không thể tạo ghi chú",
                    "Failed to create note"
                  )
                }
                onCreateFolder={async (name, pId) => {
                  await vault.handleCreateFolder(name, pId ?? null);
                }}
                onRenameFolder={vault.handleRenameFolder}
                onMoveFolder={vault.handleMoveFolder}
                onDeleteFolder={vault.handleDeleteFolder}
                onMoveNoteToFolder={vault.handleMoveNoteToFolder}
                onMoveCanvasToFolder={vault.handleMoveCanvasToFolder}
                onRenameCanvas={vault.handleRenameCanvas}
                onDeleteNote={vault.handleDeleteNote}
                onDeleteCanvas={(id) =>
                  void runSafe(
                    () => vault.handleDeleteCanvas(id),
                    "Không thể xóa Canvas",
                    "Failed to delete canvas"
                  )
                }
                onCreateCanvas={(fId) =>
                  void runSafe(
                    () => vault.handleCreateCanvas(undefined, fId ?? null),
                    "Không thể tạo Canvas",
                    "Failed to create canvas"
                  )
                }
              />
            ) : sidebarMode === "search" ? (
              <VaultSearchPanel
                notes={vault.notes}
                folders={vault.folders}
                excludeNoteId={vault.pendingDeletedNoteId}
                onCanvasCreated={vault.registerAndOpenCanvas}
                onOpenNote={(n, line) => {
                  vault.openNoteTab(n);
                  if (line) setPendingHeading({ noteId: n.id, line });
                }}
              />
            ) : sidebarMode === "tags" ? (
              <VaultTagTree
                notes={vault.notes}
                selectedTag={selectedTag}
                onSelectTag={setSelectedTag}
                onOpenNote={(n) => vault.openNoteTab(n)}
              />
            ) : (
              <VaultHighlightsDrawer
                highlights={vault.highlights}
                documents={vault.documents}
                hasActiveNote={Boolean(inspectedNote)}
                onInsertHighlight={(hl) => void handleInsertHighlight(hl)}
              />
            )}
          </Panel>
          <PanelResizeHandle className="w-1 bg-[var(--border-subtle)] hover:bg-[var(--accent)] transition-colors cursor-col-resize" />
        </>
      )}

      {/* Center Multi-Tab + Split Pane Area */}
      <Panel id="vault-center" order={2} minSize={32} className="h-full overflow-hidden">
        <div className="flex h-full flex-col">
          <VaultTabBar
            tabs={vault.tabs}
            activeTabKey={vault.activeTabKey}
            splitTabKey={vault.splitTabKey}
            canGoBack={vault.canGoBack}
            canGoForward={vault.canGoForward}
            onSelectTab={(key) => {
              setFocusedPane("primary");
              vault.setActiveTabKey(key);
            }}
            onSplitTab={(key) => {
              vault.setSplitTabKey(key);
              setFocusedPane("split");
            }}
            onCloseTab={vault.closeTab}
            onNewNote={() =>
              void runSafe(
                () => vault.handleCreateNote(),
                "Không thể tạo ghi chú",
                "Failed to create note"
              )
            }
            onBack={vault.navigateBack}
            onForward={vault.navigateForward}
          />

          <div className="flex flex-1 min-h-0 overflow-hidden">
            {splitTab ? (
              <PanelGroup direction="horizontal" className="h-full w-full">
                <Panel
                  id="vault-split-primary"
                  order={1}
                  defaultSize={50}
                  minSize={25}
                  className="h-full overflow-hidden"
                >
                  <div
                    className="h-full overflow-hidden"
                    onPointerDownCapture={() => setFocusedPane("primary")}
                    onFocusCapture={() => setFocusedPane("primary")}
                  >
                    {renderTabContent(activeTab, true)}
                  </div>
                </Panel>
                <PanelResizeHandle className="w-1 bg-[var(--border-subtle)] hover:bg-[var(--accent)] transition-colors cursor-col-resize" />
                <Panel
                  id="vault-split-secondary"
                  order={2}
                  defaultSize={50}
                  minSize={25}
                  className="h-full overflow-hidden"
                >
                  <div
                    className="flex h-full flex-col overflow-hidden"
                    onPointerDownCapture={() => setFocusedPane("split")}
                    onFocusCapture={() => setFocusedPane("split")}
                  >
                    <div
                      className="flex items-center justify-between border-b px-3 py-1 text-[11px] shrink-0"
                      style={{
                        backgroundColor:
                          focusedPane === "split"
                            ? "var(--accent-soft)"
                            : "var(--bg-secondary)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <span className="truncate font-semibold">
                        {splitTab.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => vault.setSplitTabKey(null)}
                        className="rounded p-0.5 hover:bg-[var(--bg-hover)] cursor-pointer"
                        title={t("vaultCloseSplit")}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex-1 min-h-0 overflow-hidden">
                      {renderTabContent(splitTab, false)}
                    </div>
                  </div>
                </Panel>
              </PanelGroup>
            ) : (
              <div className="flex-1 min-w-0 h-full overflow-hidden">
                {renderTabContent(activeTab, true)}
              </div>
            )}
          </div>
        </div>
      </Panel>

      {/* Right Inspector Panel */}
      {inspectorOpen && (
        <>
          <PanelResizeHandle className="w-1 bg-[var(--border-subtle)] hover:bg-[var(--accent)] transition-colors cursor-col-resize" />
          <Panel
            id="vault-right"
            order={3}
            defaultSize={22}
            minSize={15}
            maxSize={36}
            className="h-full overflow-hidden"
            style={{ backgroundColor: "var(--bg-secondary)" }}
          >
            <VaultRightInspector
              activeNote={inspectedNote}
              liveContent={outline && inspectedNote?.id === outline.id ? outline.content : undefined}
              refreshSignal={vault.graphVersion}
              onOpenNoteById={(id) => {
                const found = vault.noteById.get(id);
                if (found) vault.openNoteTab(found);
              }}
              onOpenWikiLink={(target, heading) =>
                void openWikiLinkAndScroll(target, heading)
              }
              onOpenDocument={handleOpenDocument}
              onNavigateUnit={handleNavigateUnit}
              onLinkUnlinkedMention={handleLinkUnlinkedMention}
              onJumpToHeadingLine={(line, slug) => {
                const targetRef =
                  focusedPane === "split" && splitNote
                    ? splitEditorRef.current
                    : primaryEditorRef.current;
                targetRef?.scrollToLine(line, slug);
              }}
              renderLocalGraph={(noteId) => (
                <VaultGraphView
                  centerNoteId={noteId}
                  compact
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
              )}
            />
          </Panel>
        </>
      )}
    </PanelGroup>
  );
}
