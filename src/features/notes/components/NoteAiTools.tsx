"use client";

import { useRouter } from "next/navigation";
import { useApp } from "@/components/providers/AppProvider";
import type { NoteItem } from "@/contracts";
import { replaceNoteSelection } from "../lib/selection";
import { NoteAiResultPanel } from "./NoteAiResultPanel";
import { type ObsidianEditorHandle } from "./editor/LazyObsidianEditor";
import type { NoteAiResultState } from "../schemas";
import { useNoteState } from "./useNoteState";

interface NoteAiToolsProps {
  hasAiBanner: boolean;
  aiError: string | null;
  aiFlashcardMsg: string | null;
  aiResult: NoteAiResultState | null;
  content: string;
  creatingGapCards: boolean;
  undoReplaceBackup: string | null;
  markDirty: () => void;
  obsidianEditorRef: React.RefObject<ObsidianEditorHandle | null>;
  setContent: React.Dispatch<React.SetStateAction<string>>;
  setUndoReplaceBackup: React.Dispatch<React.SetStateAction<string | null>>;
  setAiError: React.Dispatch<React.SetStateAction<string | null>>;
  setAiFlashcardMsg: React.Dispatch<React.SetStateAction<string | null>>;
  setAiResult: React.Dispatch<React.SetStateAction<NoteAiResultState | null>>;
  locale: "vi" | "en";
  latestStateRef: ReturnType<typeof useNoteState>["latestStateRef"];
  t: ReturnType<typeof useApp>["t"];
  handleCreateGapFlashcards: (feedbackMarkdown: string) => Promise<void>;
  onAskTutor: ((prompt: string, unitIndex: number, overrideScope?: 'unit' | 'book') => void) | undefined;
  handleSocraticDrillGaps: (feedbackMarkdown: string) => void;
  onNavigate: (unitIndex: number) => void;
  resolveVaultNote: (targetTitle: string) => NoteItem | null;
  handleOpenWikiLinkFromReader: (targetTitle: string, heading?: string) => Promise<void>;
  router: ReturnType<typeof useRouter>;
}

export function NoteAiTools({
  hasAiBanner, aiError, aiFlashcardMsg, aiResult, content, creatingGapCards,
  undoReplaceBackup, markDirty, obsidianEditorRef, setContent, setUndoReplaceBackup,
  setAiError, setAiFlashcardMsg, setAiResult, locale, latestStateRef, t,
  handleCreateGapFlashcards, onAskTutor, handleSocraticDrillGaps, onNavigate,
  resolveVaultNote, handleOpenWikiLinkFromReader, router,
}: NoteAiToolsProps) {
  return (
    <>
      {hasAiBanner && (
        <div
          className="border-b px-3 py-2 max-h-64 overflow-y-auto shrink-0"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <NoteAiResultPanel
            aiError={aiError}
            aiFlashcardMsg={aiFlashcardMsg}
            aiResult={aiResult}
            originalContent={content}
            creatingGapCards={creatingGapCards}
            undoReplaceAvailable={undoReplaceBackup !== null}
            onUndoReplace={() => {
              if (undoReplaceBackup === null) return;
              markDirty();
              if (obsidianEditorRef.current) {
                obsidianEditorRef.current.replaceContent(undoReplaceBackup);
              } else {
                setContent(undoReplaceBackup);
              }
              setUndoReplaceBackup(null);
            }}
            onDismissError={() => setAiError(null)}
            onDismissFlashcardMsg={() => setAiFlashcardMsg(null)}
            onDismissResult={() => setAiResult(null)}
            onAppendResult={(res) => {
              markDirty();
              const feynmanHeader =
                locale === "vi" ? "Kiểm tra Feynman" : "Feynman Check";
              const prefix =
                res.action === "feynman_check"
                  ? `\n\n---\n### ${feynmanHeader}${typeof res.score === "number" ? ` (${res.score}/100)` : ""}\n`
                  : "\n\n---\n";
              const next = `${content.trimEnd()}${prefix}${res.markdown}`;
              if (obsidianEditorRef.current) {
                obsidianEditorRef.current.replaceContent(next);
              } else {
                setContent(next);
              }
              setAiResult(null);
            }}
            onReplaceResult={(md) => {
              setUndoReplaceBackup(content);
              markDirty();
              if (obsidianEditorRef.current) {
                obsidianEditorRef.current.replaceContent(md);
              } else {
                setContent(md);
              }
              setAiResult(null);
            }}
            onReplaceSelection={(selected, md) => {
              const cur = latestStateRef.current.content;
              const next = replaceNoteSelection(cur, aiResult, selected, md);
              if (next === null) {
                setAiError(t("noteSelectionChanged"));
                return;
              }
              setUndoReplaceBackup(cur);
              markDirty();
              if (obsidianEditorRef.current) {
                obsidianEditorRef.current.replaceContent(next);
              } else {
                setContent(next);
              }
              setAiResult(null);
            }}
            onCreateGapFlashcards={(md) => void handleCreateGapFlashcards(md)}
            onSocraticDrillGaps={
              onAskTutor ? handleSocraticDrillGaps : undefined
            }
            onNavigate={onNavigate}
            resolveNote={resolveVaultNote}
            onOpenWikiLink={handleOpenWikiLinkFromReader}
            onOpenDocument={(docId) => router.push(`/reader/${docId}`)}
          />
        </div>
      )}
    </>
  );
}
