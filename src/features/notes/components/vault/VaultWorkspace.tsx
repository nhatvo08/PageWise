"use client";

import { usePreferences, usePreferenceDefault } from "@/features/settings";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PanelGroup, Panel, PanelResizeHandle } from "react-resizable-panels";
import {
  FilePlus2,
  CalendarDays,
  Share2,
  LayoutDashboard,
  Command,
  X,
  Loader2,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { HighlightItem } from "@/contracts";
import { updateNoteApi } from "../../api";
import {
  extractHeadings,
  maskCodeRegions,
  resolveNoteBlock,
  normalizeNoteKey,
  slugifyHeading,
} from "../../wikilink-parser";
import { useVaultState, type VaultTab } from "../../hooks/useVaultState";
import dynamic from "next/dynamic";
import type { ObsidianEditorHandle } from "../editor/ObsidianEditor";
import { UndoDeleteToast } from "../UndoDeleteToast";

const CrossDocSynthesisPanel = dynamic(
  () =>
    import("../CrossDocSynthesisPanel").then((m) => m.CrossDocSynthesisPanel),
  {
    ssr: false,
    loading: () => (
      <div
        className="h-full w-full animate-pulse rounded-xl"
        style={{ backgroundColor: "var(--bg-secondary)" }}
      />
    ),
  }
);

const VaultGraphView = dynamic(
  () => import("../graph/VaultGraphView").then((m) => m.VaultGraphView),
  {
    ssr: false,
    loading: () => (
      <div
        className="h-full w-full animate-pulse"
        style={{ backgroundColor: "var(--bg-secondary)" }}
      />
    ),
  }
);

const CanvasWorkspace = dynamic(
  () => import("../canvas/CanvasWorkspace").then((m) => m.CanvasWorkspace),
  {
    ssr: false,
    loading: () => (
      <div
        className="h-full w-full animate-pulse"
        style={{ backgroundColor: "var(--bg-secondary)" }}
      />
    ),
  }
);
import { VaultRibbon, type VaultSidebarMode } from "./VaultRibbon";
import { VaultFileTree } from "./VaultFileTree";
import { VaultSearchPanel } from "./VaultSearchPanel";
import { VaultTagTree } from "./VaultTagTree";
import { VaultHighlightsDrawer } from "./VaultHighlightsDrawer";
import { VaultTabBar } from "./VaultTabBar";
import { VaultNotePane } from "./VaultNotePane";
import { VaultRightInspector } from "./VaultRightInspector";
import { QuickSwitcherModal } from "./QuickSwitcherModal";
import { VaultImportExportModal } from "./VaultImportExportModal";

const VAULT_LAYOUT_KEY = "pw_vault_layout_v1";

export function VaultWorkspace() {
  const { t, locale } = useApp();
  const router = useRouter();
  const searchParams = useSearchParams();
  const vault = useVaultState(locale);

  const [sidebarMode, setSidebarMode] = usePreferenceDefault<VaultSidebarMode>(usePreferences().vaultSidebar);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = usePreferenceDefault(usePreferences().vaultInspector);
  const [selectedTag, setSelectedTag] = useState("");
  const [quickSwitcherOpen, setQuickSwitcherOpen] = useState(false);
  const [importExportOpen, setImportExportOpen] = useState(false);

  // Cross-doc AI selection
  const [selectedNoteIds, setSelectedNoteIds] = useState<string[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [urlDocFilter, setUrlDocFilter] = useState<string | undefined>(undefined);
  const [focusedPane, setFocusedPane] = useState<"primary" | "split">("primary");
  const [vaultError, setVaultError] = useState<string | null>(null);
  useEffect(() => {
    const report = () => setVaultError(t("vaultWriteFailed"));
    window.addEventListener("pw-vault-write-failed", report);
    return () => window.removeEventListener("pw-vault-write-failed", report);
  }, [t]);
  const [liveContentByNoteId, setLiveContentByNoteId] = useState<
    Record<string, string>
  >({});

  const runSafe = useCallback(
    async <T,>(fn: () => Promise<T>, fallbackVi: string, fallbackEn: string) => {
      setVaultError(null);
      try {
        return await fn();
      } catch (err) {
        setVaultError(
          err instanceof Error && err.message
            ? err.message
            : locale === "vi"
              ? fallbackVi
              : fallbackEn
        );
        return null;
      }
    },
    [locale]
  );

  // Prune selectedNoteIds whenever notes are deleted
  useEffect(() => {
    const validIds = new Set(vault.notes.map((n) => n.id));
    setSelectedNoteIds((prev) => {
      const filtered = prev.filter((id) => validIds.has(id));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [vault.notes]);

  const primaryEditorRef = useRef<ObsidianEditorHandle | null>(null);
  const splitEditorRef = useRef<ObsidianEditorHandle | null>(null);
  const initializedFromUrlRef = useRef(false);
  const [pendingHeading, setPendingHeading] = useState<{
    noteId: string;
    heading?: string;
    line?: number;
  } | null>(null);

  // Open note/canvas/graph/document from URL query params (?noteId=..., ?documentId=..., ?canvasId=..., ?view=graph)
  useEffect(() => {
    if (vault.loading || initializedFromUrlRef.current) return;
    initializedFromUrlRef.current = true;

    const noteId = searchParams.get("noteId");
    const docId = searchParams.get("documentId");
    const canvasId = searchParams.get("canvasId");
    const view = searchParams.get("view");
    const shouldCreateNew = searchParams.get("new") === "1";

    if (shouldCreateNew) {
      void runSafe(
        () => vault.handleCreateNote({}),
        "Không thể tạo ghi chú mới.",
        "Failed to create new note."
      );
      router.replace("/notes");
      return;
    }

    if (docId) {
      setUrlDocFilter(docId);
    }

    if (noteId) {
      const target = vault.noteById.get(noteId);
      if (target) {
        vault.openNoteTab(target);
        const anchor = searchParams.get("heading");
        if (anchor) setPendingHeading({ noteId, heading: anchor });
        return;
      }
    }
    if (docId) {
      const firstDocNote = vault.notes.find((n) => n.documentId === docId);
      if (firstDocNote) {
        vault.openNoteTab(firstDocNote);
        return;
      }
    }
    if (canvasId) {
      const target = vault.canvases.find((c) => c.id === canvasId);
      if (target) {
        vault.openCanvasTab(target);
        return;
      }
    }
    if (view === "graph") {
      vault.openGraphTab();
      return;
    }
    if (vault.notes.length > 0 && vault.tabs.length === 0) {
      vault.openNoteTab(vault.notes[0]);
    }
  }, [vault, searchParams, router, runSafe]);

  const { navigateBack, navigateForward } = vault;
  // Global keyboard shortcuts: Ctrl+Shift+K / Ctrl+P Quick Switcher, Alt+Left / Alt+Right History
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        (e.metaKey || e.ctrlKey) &&
        ((e.shiftKey && e.key.toLowerCase() === "k") ||
          (!e.shiftKey && e.key.toLowerCase() === "p"))
      ) {
        e.preventDefault();
        setQuickSwitcherOpen((v) => !v);
      } else if (e.altKey && e.key === "ArrowLeft") {
        e.preventDefault();
        navigateBack();
      } else if (e.altKey && e.key === "ArrowRight") {
        e.preventDefault();
        navigateForward();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [navigateBack, navigateForward]);

  const activeTab = useMemo(
    () => vault.tabs.find((tb) => tb.key === vault.activeTabKey) ?? null,
    [vault.tabs, vault.activeTabKey]
  );
  const splitTab = useMemo(
    () => vault.tabs.find((tb) => tb.key === vault.splitTabKey) ?? null,
    [vault.tabs, vault.splitTabKey]
  );

  const activeNote = useMemo(() => {
    if (activeTab?.kind !== "note" || !activeTab.entityId) return null;
    return vault.noteById.get(activeTab.entityId) ?? null;
  }, [activeTab, vault.noteById]);

  const splitNote = useMemo(() => {
    if (splitTab?.kind !== "note" || !splitTab.entityId) return null;
    return vault.noteById.get(splitTab.entityId) ?? null;
  }, [splitTab, vault.noteById]);

  const inspectedNote =
    focusedPane === "split" && splitNote ? splitNote : activeNote;

  // Reset focus to primary when split closes
  useEffect(() => {
    if (!splitTab && focusedPane === "split") {
      setFocusedPane("primary");
    }
  }, [splitTab, focusedPane]);

  const allTagNames = useMemo(
    () => vault.allTags.map((x) => x.tag),
    [vault.allTags]
  );

  const handleSelectSidebar = (mode: VaultSidebarMode) => {
    if (sidebarOpen && sidebarMode === mode) {
      setSidebarOpen(false);
    } else {
      setSidebarMode(mode);
      setSidebarOpen(true);
    }
  };

  const handleOpenDocument = useCallback(
    (docId: string) => {
      router.push(`/reader/${docId}`);
    },
    [router]
  );

  const handleNavigateUnit = useCallback(
    (docId: string, unitIndex: number) => {
      router.push(`/reader/${docId}?unit=${unitIndex}`);
    },
    [router]
  );

  const handleClickTag = useCallback((tag: string) => {
    setSelectedTag(tag);
    setSidebarMode("tags");
    setSidebarOpen(true);
  }, [setSidebarMode]);

  const handleInsertHighlight = useCallback(
    async (hl: HighlightItem) => {
      const targetNote = inspectedNote;
      if (!targetNote) return;
      const docTitle = hl.documentTitle || "Document";
      const snippet = [
        "",
        `> ${hl.selectedText.replace(/\n/g, "\n> ")}`,
        hl.note.trim() ? `> — ${hl.note.trim()}` : "",
        `> [[doc:${hl.documentId}|${docTitle}]] · ${hl.unitLabel || `Section ${hl.unitIndex}`}`,
        "",
      ]
        .filter(Boolean)
        .join("\n");

      const targetEditor =
        focusedPane === "split" && splitNote
          ? splitEditorRef.current
          : primaryEditorRef.current;

      if (targetEditor) {
        targetEditor.insertAtCursor(snippet);
      } else {
        const nextContent = `${targetNote.content.trimEnd()}\n${snippet}`;
        const { note: saved } = await updateNoteApi(targetNote.id, {
          content: nextContent,
        });
        vault.handleNoteUpdated(saved);
      }
    },
    [inspectedNote, focusedPane, splitNote, vault]
  );

  const handleLinkUnlinkedMention = useCallback(
    async (sourceNoteId: string, matchedTerm: string, targetTitle: string) => {
      const src = vault.noteById.get(sourceNoteId);
      if (!src) return;
      const escaped = matchedTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const wordRe = new RegExp(
        `(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])`,
        "iu"
      );
      const replacement =
        matchedTerm.toLowerCase() === targetTitle.toLowerCase()
          ? `[[${targetTitle}]]`
          : `[[${targetTitle}|${matchedTerm}]]`;

      // Replace ONLY outside fenced code, inline code, existing wikilinks, markdown links, and URLs
      const masked = maskCodeRegions(src.content)
        .replace(/!?\[\[[^\[\]\n]*\]\]/g, (s) => " ".repeat(s.length))
        .replace(/!?\[[^\]]*\]\([^)]*\)/g, (s) => " ".repeat(s.length))
        .replace(/https?:\/\/\S+/g, (s) => " ".repeat(s.length));

      const match = wordRe.exec(masked);
      if (!match || match.index === undefined) return;

      const nextContent =
        src.content.slice(0, match.index) +
        replacement +
        src.content.slice(match.index + match[0].length);
      if (nextContent === src.content) return;
      const { note: saved } = await updateNoteApi(sourceNoteId, {
        content: nextContent,
      });
      vault.handleNoteUpdated(saved);
    },
    [vault]
  );

  const openWikiLinkAndScroll = useCallback(
    async (targetTitle: string, heading?: string) => {
      const opened = await vault.handleOpenOrCreateWikiLink(targetTitle, heading);
      if (heading && opened) {
        setPendingHeading({ noteId: opened.id, heading });
      }
    },
    [vault]
  );

  // Execute heading scroll AFTER the target VaultNotePane & CodeMirror mount
  useEffect(() => {
    if (!pendingHeading || !activeNote || activeNote.id !== pendingHeading.noteId) {
      return;
    }
    const { heading, line } = pendingHeading;
    const isBlock = heading?.startsWith("^");
    const block = isBlock && heading ? resolveNoteBlock(activeNote.content, heading) : null;
    const found = heading && !isBlock ? extractHeadings(activeNote.content).find(
      (h) => normalizeNoteKey(h.text) === normalizeNoteKey(heading) || h.slug === slugifyHeading(heading)
    ) : undefined;
    const target = line ?? block?.line ?? found?.line;
    if (!target) {
      if (isBlock) setVaultError(t("vaultBlockMissing"));
      setPendingHeading(null);
      return;
    }
    // The lazy editor can mount several frames after switching tabs.
    let frame: number;
    let attempts = 0;
    const jump = () => {
      if (!primaryEditorRef.current && ++attempts < 180) {
        frame = requestAnimationFrame(jump);
        return;
      }
      primaryEditorRef.current?.scrollToLine(target, found?.slug);
      setPendingHeading(null);
    };
    frame = requestAnimationFrame(jump);
    return () => cancelAnimationFrame(frame);
  }, [pendingHeading, activeNote, t]);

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
              onClick={() => setQuickSwitcherOpen(true)}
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
            unitIndex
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
          onLiveContentChange={(id, nextContent) =>
            setLiveContentByNoteId((prev) => ({
              ...prev,
              [id]: nextContent,
            }))
          }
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

  return (
    <div className="relative flex flex-1 min-h-0 w-full overflow-hidden">
      <VaultRibbon
        sidebarMode={sidebarMode}
        sidebarOpen={sidebarOpen}
        inspectorOpen={inspectorOpen}
        synthesisActive={activeTab?.kind === "synthesis"}
        onSelectSidebar={handleSelectSidebar}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        onToggleInspector={() => setInspectorOpen((v) => !v)}
        onOpenDailyNote={() =>
          void runSafe(
            () => vault.handleOpenDailyNote(),
            "Không thể mở nhật ký hôm nay",
            "Failed to open daily note"
          )
        }
        onOpenGraph={() => vault.openGraphTab()}
        onOpenSynthesis={() => vault.openSynthesisTab()}
        onCreateCanvas={() =>
          void runSafe(
            () => vault.handleCreateCanvas(),
            "Không thể tạo Canvas",
            "Failed to create canvas"
          )
        }
        onOpenQuickSwitcher={() => setQuickSwitcherOpen(true)}
        onOpenImportExport={() => setImportExportOpen(true)}
      />

      <div className="flex-1 min-w-0 h-full">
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
                  liveContent={
                    inspectedNote
                      ? liveContentByNoteId[inspectedNote.id]
                      : undefined
                  }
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
      </div>

      {/* Quick Switcher (Ctrl+K) */}
      <QuickSwitcherModal
        open={quickSwitcherOpen}
        notes={vault.notes}
        canvases={vault.canvases}
        documents={vault.documents}
        onClose={() => setQuickSwitcherOpen(false)}
        onOpenNote={(n) => vault.openNoteTab(n)}
        onCreateNoteWithTitle={(title) =>
          void runSafe(
            () => vault.handleCreateNote({ title }),
            "Không thể tạo ghi chú",
            "Failed to create note"
          )
        }
        onOpenCanvas={(c) => vault.openCanvasTab(c)}
        onOpenDocument={handleOpenDocument}
        onOpenDailyNote={() =>
          void runSafe(
            () => vault.handleOpenDailyNote(),
            "Không thể mở nhật ký hôm nay",
            "Failed to open daily note"
          )
        }
        onOpenGraph={() => vault.openGraphTab()}
        onCreateCanvas={() =>
          void runSafe(
            () => vault.handleCreateCanvas(),
            "Không thể tạo Canvas",
            "Failed to create canvas"
          )
        }
        onOpenImportExport={() => setImportExportOpen(true)}
      />

      {/* Vault ZIP Import/Export Modal */}
      <VaultImportExportModal
        open={importExportOpen}
        onClose={() => setImportExportOpen(false)}
        onImported={() => void vault.loadVault({ silent: true })}
      />

      {vaultError && (
        <div
          className="fixed bottom-16 left-1/2 z-50 flex w-full max-w-md -translate-x-1/2 items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs shadow-lg"
          style={{
            backgroundColor: "var(--danger-soft)",
            borderColor: "var(--danger)",
            color: "var(--danger)",
          }}
        >
          <span className="truncate font-medium">{vaultError}</span>
          <button
            type="button"
            onClick={() => setVaultError(null)}
            className="shrink-0 cursor-pointer hover:opacity-75"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Undo Delete Toast */}
      <UndoDeleteToast
        pendingDelete={vault.pendingDelete}
        onUndo={vault.undoDelete}
        className="fixed bottom-4 left-1/2 z-50 w-full max-w-sm -translate-x-1/2"
      />
    </div>
  );
}
