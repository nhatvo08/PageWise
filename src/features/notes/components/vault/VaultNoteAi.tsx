"use client";

import { useApp } from "@/components/providers/AppProvider";
import type { NoteItem } from "@/contracts";
import { replaceNoteSelection } from "../../lib/selection";
import { NoteAiResultPanel } from "../NoteAiResultPanel";
import { type ObsidianEditorHandle } from "../editor/LazyObsidianEditor";
import type { NoteAiResultState } from "../../schemas";

interface VaultNoteAiProps {
  aiError: string | null;
  aiFlashcardMsg: string | null;
  aiResult: NoteAiResultState | null;
  undoReplaceBackup: string | null;
  content: string;
  creatingGapCards: boolean;
  markDirty: () => void;
  editorRef: React.RefObject<ObsidianEditorHandle | null> | undefined;
  setContent: React.Dispatch<React.SetStateAction<string>>;
  setUndoReplaceBackup: React.Dispatch<React.SetStateAction<string | null>>;
  setAiError: React.Dispatch<React.SetStateAction<string | null>>;
  setAiFlashcardMsg: React.Dispatch<React.SetStateAction<string | null>>;
  setAiResult: React.Dispatch<React.SetStateAction<NoteAiResultState | null>>;
  latestRef: React.RefObject<{ content: string; }>;
  t: ReturnType<typeof useApp>["t"];
  documentId: string | null;
  handleCreateGapFlashcards: (feedbackMarkdown: string) => Promise<void>;
  onNavigateUnit: ((docId: string, unitIndex: number) => void) | undefined;
  resolveNote: (title: string) => NoteItem | null;
  onOpenWikiLink: (targetTitle: string, heading?: string) => void;
  onOpenDocument: (docId: string) => void;
  onClickTag: (tag: string) => void;
}

export function VaultNoteAi({
  aiError, aiFlashcardMsg, aiResult, undoReplaceBackup, content, creatingGapCards, markDirty,
  editorRef, setContent, setUndoReplaceBackup, setAiError, setAiFlashcardMsg, setAiResult,
  latestRef, t, documentId, handleCreateGapFlashcards, onNavigateUnit, resolveNote,
  onOpenWikiLink, onOpenDocument, onClickTag,
}: VaultNoteAiProps) {
  return (
    <>
      {(aiError || aiFlashcardMsg || aiResult || undoReplaceBackup !== null) && (
        <div
          className="border-b px-4 py-2 shrink-0 max-h-64 overflow-y-auto"
          style={{ borderColor: "var(--border-subtle)" }}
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
              if (editorRef?.current) {
                editorRef.current.replaceContent(undoReplaceBackup);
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
              const next = `${content.trimEnd()}\n\n---\n${res.markdown}`;
              if (editorRef?.current) {
                editorRef.current.replaceContent(next);
              } else {
                setContent(next);
              }
              setAiResult(null);
            }}
            onReplaceResult={(md) => {
              setUndoReplaceBackup(content);
              markDirty();
              if (editorRef?.current) {
                editorRef.current.replaceContent(md);
              } else {
                setContent(md);
              }
              setAiResult(null);
            }}
            onReplaceSelection={(selected, md) => {
              const cur = latestRef.current.content;
              const next = replaceNoteSelection(cur, aiResult, selected, md);
              if (next === null) {
                setAiError(t("noteSelectionChanged"));
                return;
              }
              setUndoReplaceBackup(cur);
              markDirty();
              if (editorRef?.current) {
                editorRef.current.replaceContent(next);
              } else {
                setContent(next);
              }
              setAiResult(null);
            }}
            onCreateGapFlashcards={
              documentId ? (md) => void handleCreateGapFlashcards(md) : undefined
            }
            onNavigate={(u) => documentId && onNavigateUnit?.(documentId, u)}
            resolveNote={resolveNote}
            onOpenWikiLink={onOpenWikiLink}
            onOpenDocument={onOpenDocument}
            onClickTag={onClickTag}
          />
        </div>
      )}
    </>
  );
}
