"use client";

import { usePreferences, usePreferenceDefault } from "@/features/settings";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { HighlightItem } from "@/contracts";
import { updateNoteApi } from "../../api";
import {
  extractHeadings, maskCodeRegions, resolveNoteBlock, normalizeNoteKey, slugifyHeading,
} from "../../wikilink-parser";
import { useVaultState } from "../../hooks/useVaultState";
import type { ObsidianEditorHandle } from "../editor/ObsidianEditor";
import { UndoDeleteToast } from "../UndoDeleteToast";
import { VaultRibbon, type VaultSidebarMode } from "./VaultRibbon";
import { QuickSwitcherModal } from "./QuickSwitcherModal";
import { VaultImportExportModal } from "./VaultImportExportModal";
import { useVaultUrl } from "./useVaultUrl";
import { createTabRenderer } from "./createTabRenderer";
import { useVaultPanels } from "./useVaultPanels";
import { VaultPanels } from "./VaultPanels";

export function VaultWorkspace() {
  const { t, locale } = useApp();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [vaultError, setVaultError] = useState<string | null>(null);
  const vault = useVaultState(locale, () => setVaultError(t("noteDeleteFailed")));

  const [sidebarMode, setSidebarMode] = usePreferenceDefault<VaultSidebarMode>(usePreferences().vaultSidebar);
  const { compact, sidebarOpen, setSidebarOpen, inspectorOpen, toggleInspector, closeDrawer } =
    useVaultPanels(vault.activeTabKey);
  const [selectedTag, setSelectedTag] = useState("");
  const switcherRef = useRef<React.Dispatch<React.SetStateAction<boolean>> | null>(null);
  const openQuickSwitcher = useCallback(() => switcherRef.current?.(true), []);
  const [importExportOpen, setImportExportOpen] = useState(false);

  // Cross-doc AI selection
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
    setOutline((prev) => prev?.id === id && prev.content === content ? prev : { id, content });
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
  const initializedFromUrlRef = useRef<string | null>(null);
  const [pendingHeading, setPendingHeading] = useState<{
    noteId: string;
    heading?: string;
    line?: number;
  } | null>(null);

  // Open note/canvas/graph/document from URL query params (?noteId=..., ?documentId=..., ?canvasId=..., ?view=graph)
  useVaultUrl({
    vault, initializedFromUrlRef, searchParams, runSafe, router, setUrlDocFilter,
    setPendingHeading,
  });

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
        switcherRef.current?.((v) => !v);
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
  }, [setSidebarMode, setSidebarOpen]);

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

      {/* Quick Switcher (Ctrl+K) */}
      <QuickSwitcherModal
        switcherRef={switcherRef}
        notes={vault.notes}
        canvases={vault.canvases}
        documents={vault.documents}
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

      {(vaultError || vault.loadFailed) && (
        <div
          role="alert"
          className="fixed bottom-16 left-1/2 z-50 flex w-full max-w-md -translate-x-1/2 items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs shadow-lg"
          style={{
            backgroundColor: "var(--danger-soft)",
            borderColor: "var(--danger)",
            color: "var(--danger)",
          }}
        >
          <span className="font-medium">{vaultError || t("vaultLoadFailed")}</span>
          {vaultError ? <button
            type="button"
            aria-label={t("aiDismissResult")}
            onClick={() => setVaultError(null)}
            className="shrink-0 cursor-pointer hover:opacity-75"
          >
            <X className="h-3.5 w-3.5" />
          </button> : (
            <button type="button" className="shrink-0 cursor-pointer underline"
              disabled={vault.loading} onClick={() => void vault.loadVault()}>
              {t("errorBoundaryRetry")}
            </button>
          )}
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
