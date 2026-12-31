"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import type { HighlightItem, NoteItem } from "@/contracts";
import type { TranslationKey } from "@/lib/i18n/translations";
import {
  extractHeadings,
  maskCodeRegions,
  normalizeNoteKey,
  resolveNoteBlock,
  slugifyHeading,
} from "@/lib/notes/wikilink-parser";
import type { ObsidianEditorHandle } from "../editor/ObsidianEditor";
import { UndoDeleteToast } from "../UndoDeleteToast";
import { QuickSwitcherModal } from "./QuickSwitcherModal";
import { VaultImportExportModal } from "./VaultImportExportModal";
import {
  VaultSettingsModal,
  type VaultSettingsTabId,
} from "./settings/VaultSettingsModal";
import type { useVaultState } from "../../hooks/useVaultState";

export function buildHighlightQuoteSnippet(hl: HighlightItem): string {
  const docTitle = hl.documentTitle || "Document";
  return [
    "",
    `> ${hl.selectedText.replace(/\n/g, "\n> ")}`,
    hl.note.trim() ? `> — ${hl.note.trim()}` : "",
    `> [[doc:${hl.documentId}|${docTitle}]] · ${hl.unitLabel || `Section ${hl.unitIndex}`}`,
    "",
  ]
    .filter(Boolean)
    .join("\n");
}

export function replaceFirstUnlinkedMention(
  content: string,
  matchedTerm: string,
  targetTitle: string
): string | null {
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
  const masked = maskCodeRegions(content)
    .replace(/!?\[\[[^\[\]\n]*\]\]/g, (s) => " ".repeat(s.length))
    .replace(/!?\[[^\]]*\]\([^)]*\)/g, (s) => " ".repeat(s.length))
    .replace(/https?:\/\/\S+/g, (s) => " ".repeat(s.length));

  const match = wordRe.exec(masked);
  if (!match || match.index === undefined) return null;

  const nextContent =
    content.slice(0, match.index) +
    replacement +
    content.slice(match.index + match[0].length);
  return nextContent === content ? null : nextContent;
}

export function useVaultGlobalShortcuts(
  switcherRef: React.RefObject<React.Dispatch<React.SetStateAction<boolean>> | null>,
  navigateBack: () => void,
  navigateForward: () => void
) {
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
  }, [switcherRef, navigateBack, navigateForward]);
}

export function usePendingHeadingScroll(params: {
  pendingHeading: { noteId: string; heading?: string; line?: number } | null;
  activeNote: NoteItem | null;
  primaryEditorRef: React.RefObject<ObsidianEditorHandle | null>;
  onBlockMissing: () => void;
  onClear: () => void;
}) {
  const { pendingHeading, activeNote, primaryEditorRef, onBlockMissing, onClear } =
    params;

  useEffect(() => {
    if (!pendingHeading || !activeNote || activeNote.id !== pendingHeading.noteId) {
      return;
    }
    const { heading, line } = pendingHeading;
    const isBlock = heading?.startsWith("^");
    const block =
      isBlock && heading ? resolveNoteBlock(activeNote.content, heading) : null;
    const found =
      heading && !isBlock
        ? extractHeadings(activeNote.content).find(
            (h) =>
              normalizeNoteKey(h.text) === normalizeNoteKey(heading) ||
              h.slug === slugifyHeading(heading)
          )
        : undefined;
    const target = line ?? block?.line ?? found?.line;
    if (!target) {
      if (isBlock) onBlockMissing();
      onClear();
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
      onClear();
    };
    frame = requestAnimationFrame(jump);
    return () => cancelAnimationFrame(frame);
  }, [pendingHeading, activeNote, primaryEditorRef, onBlockMissing, onClear]);
}

export function VaultWorkspaceOverlays({
  switcherRef,
  vault,
  runSafe,
  handleOpenDocument,
  importExportOpen,
  setImportExportOpen,
  settingsOpen,
  settingsTab,
  setSettingsOpen,
  trashCount,
  syncConflictCount,
  onVaultSettingsMutated,
  vaultError,
  setVaultError,
  t,
}: {
  switcherRef: React.RefObject<React.Dispatch<React.SetStateAction<boolean>> | null>;
  vault: ReturnType<typeof useVaultState>;
  runSafe: <T>(
    fn: () => Promise<T>,
    fallbackVi: string,
    fallbackEn: string
  ) => Promise<T | null>;
  handleOpenDocument: (docId: string) => void;
  importExportOpen: boolean;
  setImportExportOpen: (open: boolean) => void;
  settingsOpen: boolean;
  settingsTab: VaultSettingsTabId;
  setSettingsOpen: (open: boolean) => void;
  trashCount: number;
  syncConflictCount: number;
  onVaultSettingsMutated: () => void;
  vaultError: string | null;
  setVaultError: (err: string | null) => void;
  t: (key: TranslationKey) => string;
}) {
  return (
    <>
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

      <VaultImportExportModal
        open={importExportOpen}
        onClose={() => setImportExportOpen(false)}
        onImported={onVaultSettingsMutated}
      />

      <VaultSettingsModal
        open={settingsOpen}
        initialTab={settingsTab}
        trashCount={trashCount}
        conflictCount={syncConflictCount}
        onClose={() => setSettingsOpen(false)}
        onVaultMutated={onVaultSettingsMutated}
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
          {vaultError ? (
            <button
              type="button"
              aria-label={t("aiDismissResult")}
              onClick={() => setVaultError(null)}
              className="shrink-0 cursor-pointer hover:opacity-75"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              className="shrink-0 cursor-pointer underline"
              disabled={vault.loading}
              onClick={() => void vault.loadVault()}
            >
              {t("errorBoundaryRetry")}
            </button>
          )}
        </div>
      )}

      <UndoDeleteToast
        pendingDelete={vault.pendingDelete}
        onUndo={vault.undoDelete}
        className="fixed bottom-4 left-1/2 z-50 w-full max-w-sm -translate-x-1/2"
      />
    </>
  );
}
