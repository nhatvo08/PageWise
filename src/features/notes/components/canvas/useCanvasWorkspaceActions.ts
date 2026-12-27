import type { NoteItem } from "@/contracts";
import type { CanvasController } from "./useCanvasController";
import { useCanvasShortcuts } from "./useCanvasShortcuts";
import { useCanvasImport } from "./useCanvasImport";
import {
  useCanvasAiResultActions,
  useCanvasExportActions,
} from "./useCanvasWorkspaceActionsHelpers";

interface UseCanvasWorkspaceActionsOptions {
  shortcutsEnabled: boolean;
  ctrl: CanvasController;
  folderId: string | null;
  locale: "vi" | "en";
  noteMap: Map<string, NoteItem>;
  t: (key: "canvasDrawioInvalid") => string;
  showToast: (msg: string) => void;
  onNoteCreated?: (note: NoteItem) => void;
  onUploadImageFile: (file: File, pos?: { x: number; y: number }) => void;
  onToggleSearch: () => void;
  onToggleFocusMode: () => void;
  onOpenCommandBar?: () => void;
  onOpenMetadataModal?: () => void;
  onEscape?: () => void;
  presenting?: boolean;
}

export function useCanvasWorkspaceActions({
  shortcutsEnabled,
  ctrl,
  folderId,
  locale,
  noteMap,
  t,
  showToast,
  onNoteCreated,
  onUploadImageFile,
  onToggleSearch,
  onToggleFocusMode,
  onOpenCommandBar,
  onOpenMetadataModal,
  onEscape,
  presenting = false,
}: UseCanvasWorkspaceActionsOptions) {
  const exportActions = useCanvasExportActions({
    ctrl,
    folderId,
    locale,
    noteMap,
    showToast,
    onNoteCreated,
  });

  const { handleImportFile, handleImportMermaid } = useCanvasImport({
    onUploadImageFile,
    showToast,
    locale,
    ctrl,
    t,
  });

  // AI Results (always preserving ...prev so pwLayers are never wiped!)
  const aiResultActions = useCanvasAiResultActions(ctrl);

  useCanvasShortcuts({
    shortcutsEnabled,
    ctrl,
    presenting,
    onToggleFocusMode,
    onToggleSearch,
    onOpenCommandBar,
    onOpenMetadataModal,
    onEscape,
    onUploadImageFile,
  });

  return {
    ...exportActions,
    handleImportFile,
    handleImportMermaid,
    ...aiResultActions,
  };
}
