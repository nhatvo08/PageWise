"use client";

import { usePreferences, usePreferenceDefault } from "@/features/settings";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useApp } from "@/components/providers/AppProvider";
import type { HighlightItem } from "@/contracts";
import { updateNoteApi } from "../../api";
import { fetchVaultTrashApi } from "../../vault-extras-api";
import { useVaultState } from "../../hooks/useVaultState";
import { useVaultAutoSync } from "../../hooks/useVaultAutoSync";
import type { ObsidianEditorHandle } from "../editor/ObsidianEditor";
import { VaultRibbon, type VaultSidebarMode } from "./VaultRibbon";
import type { VaultSettingsTabId } from "./settings/VaultSettingsModal";
import { useVaultUrl } from "./useVaultUrl";
import { createTabRenderer } from "./createTabRenderer";
import { useVaultPanels } from "./useVaultPanels";
import { VaultPanels } from "./VaultPanels";
import {
  buildHighlightQuoteSnippet,
  replaceFirstUnlinkedMention,
  usePendingHeadingScroll,
  useVaultGlobalShortcuts,
  VaultWorkspaceOverlays,
} from "./VaultWorkspaceParts";

function useVaultWorkspaceCallbacks(params: {
  router: ReturnType<typeof useRouter>;
  vault: ReturnType<typeof useVaultState>;
  inspectedNote: ReturnType<typeof useVaultState>["notes"][number] | null;
  splitNote: ReturnType<typeof useVaultState>["notes"][number] | null;
  focusedPane: "primary" | "split";
  primaryEditorRef: React.RefObject<ObsidianEditorHandle | null>;
  splitEditorRef: React.RefObject<ObsidianEditorHandle | null>;
  setSelectedTag: React.Dispatch<React.SetStateAction<string>>;
  setSidebarMode: React.Dispatch<React.SetStateAction<VaultSidebarMode>>;
  setSidebarOpen: (open: boolean) => void;
  setPendingHeading: React.Dispatch<
    React.SetStateAction<{ noteId: string; heading?: string; line?: number } | null>
  >;
}) {
  const {
    router,
    vault,
    inspectedNote,
    splitNote,
    focusedPane,
    primaryEditorRef,
    splitEditorRef,
    setSelectedTag,
    setSidebarMode,
    setSidebarOpen,
    setPendingHeading,
  } = params;

  const handleOpenDocument = useCallback(
    (docId: string) => router.push(`/reader/${docId}`),
    [router]
  );
  const handleNavigateUnit = useCallback(
    (docId: string, unitIndex: number) => router.push(`/reader/${docId}?unit=${unitIndex}`),
    [router]
  );
  const handleClickTag = useCallback(
    (tag: string) => {
      setSelectedTag(tag);
      setSidebarMode("tags");
      setSidebarOpen(true);
    },
    [setSelectedTag, setSidebarMode, setSidebarOpen]
  );

  const handleInsertHighlight = useCallback(
    async (hl: HighlightItem) => {
      const targetNote = inspectedNote;
      if (!targetNote) return;
      const snippet = buildHighlightQuoteSnippet(hl);
      const targetEditor =
        focusedPane === "split" && splitNote ? splitEditorRef.current : primaryEditorRef.current;

      if (targetEditor) {
        targetEditor.insertAtCursor(snippet);
      } else {
        const nextContent = `${targetNote.content.trimEnd()}\n${snippet}`;
        const { note: saved } = await updateNoteApi(targetNote.id, { content: nextContent });
        vault.handleNoteUpdated(saved);
      }
    },
    [inspectedNote, focusedPane, splitNote, primaryEditorRef, splitEditorRef, vault]
  );

  const handleLinkUnlinkedMention = useCallback(
    async (sourceNoteId: string, matchedTerm: string, targetTitle: string) => {
      const src = vault.noteById.get(sourceNoteId);
      if (!src) return;
      const nextContent = replaceFirstUnlinkedMention(src.content, matchedTerm, targetTitle);
      if (!nextContent) return;
      const { note: saved } = await updateNoteApi(sourceNoteId, { content: nextContent });
      vault.handleNoteUpdated(saved);
    },
    [vault]
  );

  const openWikiLinkAndScroll = useCallback(
    async (targetTitle: string, heading?: string) => {
      const opened = await vault.handleOpenOrCreateWikiLink(targetTitle, heading);
      if (heading && opened) setPendingHeading({ noteId: opened.id, heading });
    },
    [setPendingHeading, vault]
  );

  return {
    handleOpenDocument,
    handleNavigateUnit,
    handleClickTag,
    handleInsertHighlight,
    handleLinkUnlinkedMention,
    openWikiLinkAndScroll,
  };
}

export function VaultWorkspace() {
  const { t, locale } = useApp();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [vaultError, setVaultError] = useState<string | null>(null);
  const vault = useVaultState(locale, () => setVaultError(t("noteDeleteFailed")));

  const [sidebarMode, setSidebarMode] = usePreferenceDefault<VaultSidebarMode>(
    usePreferences().vaultSidebar
  );
  const { compact, sidebarOpen, setSidebarOpen, inspectorOpen, toggleInspector, closeDrawer } =
    useVaultPanels(vault.activeTabKey);
  const [selectedTag, setSelectedTag] = useState("");
  const switcherRef = useRef<React.Dispatch<React.SetStateAction<boolean>> | null>(null);
  const openQuickSwitcher = useCallback(() => switcherRef.current?.(true), []);
  const [importExportOpen, setImportExportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<VaultSettingsTabId>("general");
  const [trashCount, setTrashCount] = useState(0);

  const refreshTrashCount = useCallback(() => {
    fetchVaultTrashApi()
      .then((res) => setTrashCount(res.counts.all))
      .catch(() => {});
  }, []);

  useEffect(() => {
    refreshTrashCount();
  }, [refreshTrashCount, vault.notes.length, vault.folders.length, vault.canvases.length]);

  useEffect(() => {
    const requestedSettings = searchParams.get("settings");
    if (
      requestedSettings === "general" ||
      requestedSettings === "trash" ||
      requestedSettings === "sync" ||
      requestedSettings === "storage"
    ) {
      setSettingsTab(requestedSettings);
      setSettingsOpen(true);
    }
  }, [searchParams]);

  const autoSync = useVaultAutoSync(() => {
    void vault.loadVault({ silent: true });
    refreshTrashCount();
  });

  const handleOpenSettings = useCallback((tab: VaultSettingsTabId = "general") => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  }, []);

  const handleVaultSettingsMutated = useCallback(() => {
    void vault.loadVault({ silent: true });
    refreshTrashCount();
    void autoSync.refreshConfig();
  }, [vault, refreshTrashCount, autoSync]);

  const [selectedNoteIds, setSelectedNoteIds] = useState<string[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [urlDocFilter, setUrlDocFilter] = useState<string | undefined>(undefined);
  const [focusedPane, setFocusedPane] = useState<"primary" | "split">("primary");
  useEffect(() => {
    const report = () => setVaultError(t("vaultWriteFailed"));
    window.addEventListener("pw-vault-write-failed", report);
    return () => window.removeEventListener("pw-vault-write-failed", report);
  }, [t]);
  const [outline, setOutline] = useState<{ id: string; content: string } | null>(null);
  const updateOutline = useCallback((id: string, content: string) => {
    setOutline((prev) => (prev?.id === id && prev.content === content ? prev : { id, content }));
  }, []);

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

  useEffect(() => {
    const validIds = new Set(vault.notes.map((n) => n.id));
    setSelectedNoteIds((prev) => {
      const filtered = prev.filter((id) => validIds.has(id));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [vault.notes]);

  const primaryEditorRef = useRef<ObsidianEditorHandle | null>(null);
  const splitEditorRef = useRef<ObsidianEditorHandle | null>(null);
  const initializedFromUrlRef = useRef<string | null>(null);
  const [pendingHeading, setPendingHeading] = useState<{
    noteId: string;
    heading?: string;
    line?: number;
  } | null>(null);

  useVaultUrl({
    vault, initializedFromUrlRef, searchParams, runSafe, router, setUrlDocFilter,
    setPendingHeading,
  });
  useVaultGlobalShortcuts(switcherRef, vault.navigateBack, vault.navigateForward);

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
  const inspectedNote = focusedPane === "split" && splitNote ? splitNote : activeNote;

  useEffect(() => {
    if (!splitTab && focusedPane === "split") setFocusedPane("primary");
  }, [splitTab, focusedPane]);

  const allTagNames = useMemo(() => vault.allTags.map((x) => x.tag), [vault.allTags]);

  const handleSelectSidebar = (mode: VaultSidebarMode) => {
    if (sidebarOpen && sidebarMode === mode) {
      setSidebarOpen(false);
    } else {
      setSidebarMode(mode);
      setSidebarOpen(true);
    }
  };

  const {
    handleOpenDocument,
    handleNavigateUnit,
    handleClickTag,
    handleInsertHighlight,
    handleLinkUnlinkedMention,
    openWikiLinkAndScroll,
  } = useVaultWorkspaceCallbacks({
    router,
    vault,
    inspectedNote,
    splitNote,
    focusedPane,
    primaryEditorRef,
    splitEditorRef,
    setSelectedTag,
    setSidebarMode,
    setSidebarOpen,
    setPendingHeading,
  });

  const reportBlockMissing = useCallback(() => setVaultError(t("vaultBlockMissing")), [t]);
  const clearPendingHeading = useCallback(() => setPendingHeading(null), []);
  usePendingHeadingScroll({
    pendingHeading,
    activeNote,
    primaryEditorRef,
    onBlockMissing: reportBlockMissing,
    onClear: clearPendingHeading,
  });

  const { renderTabContent } = createTabRenderer({
    t, runSafe, vault, openQuickSwitcher, selectedNoteIds, selectedDocIds,
    setSelectedDocIds, setSelectedNoteIds, openWikiLinkAndScroll, handleOpenDocument,
    handleClickTag, splitTab, focusedPane, handleNavigateUnit, allTagNames, primaryEditorRef,
    splitEditorRef, inspectorOpen, inspectedNote, updateOutline,
  });

  return (
    <div className="relative flex flex-1 min-h-0 w-full overflow-hidden">
      <VaultRibbon
        sidebarMode={sidebarMode}
        sidebarOpen={sidebarOpen}
        inspectorOpen={inspectorOpen}
        synthesisActive={activeTab?.kind === "synthesis"}
        trashCount={trashCount}
        syncStatus={autoSync.status}
        syncConflictCount={autoSync.conflictCount}
        onSelectSidebar={handleSelectSidebar}
        onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
        onToggleInspector={toggleInspector}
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
        onOpenQuickSwitcher={openQuickSwitcher}
        onOpenImportExport={() => setImportExportOpen(true)}
        onOpenSettings={handleOpenSettings}
      />

      <div className="relative flex-1 min-w-0 h-full">
        <VaultPanels {...{
          compact, closeDrawer, sidebarOpen, vault, sidebarMode, urlDocFilter, runSafe, setPendingHeading,
          selectedTag, setSelectedTag, inspectedNote, handleInsertHighlight, setFocusedPane,
          splitTab, renderTabContent, activeTab, focusedPane, t, inspectorOpen, outline,
          openWikiLinkAndScroll, handleOpenDocument, handleNavigateUnit,
          handleLinkUnlinkedMention, splitNote, splitEditorRef, primaryEditorRef,
          handleClickTag,
        }} />
      </div>

      <VaultWorkspaceOverlays
        switcherRef={switcherRef}
        vault={vault}
        runSafe={runSafe}
        handleOpenDocument={handleOpenDocument}
        importExportOpen={importExportOpen}
        setImportExportOpen={setImportExportOpen}
        settingsOpen={settingsOpen}
        settingsTab={settingsTab}
        setSettingsOpen={setSettingsOpen}
        trashCount={trashCount}
        syncConflictCount={autoSync.conflictCount}
        onVaultSettingsMutated={handleVaultSettingsMutated}
        vaultError={vaultError}
        setVaultError={setVaultError}
        t={t}
      />
    </div>
  );
}
