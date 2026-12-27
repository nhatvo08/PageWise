import { useEffect, useRef, useState } from "react";
import type { NoteCategory, NoteFolderItem, NoteItem } from "@/contracts";
import type { Locale } from "@/lib/i18n/translations";
import type { NoteTemplate } from "@/lib/learning/note-templates";
import { buildDocumentUnits, type UnitOption } from "@/lib/learning/units";
import type { DocumentDetail } from "@/components/viewer/types";
import { updateNoteApi } from "../../api";
import { useVaultAutosave } from "../../hooks/useVaultAutosave";
import { NOTE_LARGE_AUTOSAVE_BYTES } from "../../schemas";
import type { VaultDocSummary } from "../../hooks/useVaultState";
import type { ObsidianAutocompleteSources } from "../editor/cm-autocomplete";

function useDocumentUnits(
  documentId: string | null,
  locale: Locale
): UnitOption[] {
  const [docUnits, setDocUnits] = useState<UnitOption[]>([]);

  useEffect(() => {
    if (!documentId) {
      setDocUnits([]);
      return;
    }
    let cancelled = false;
    fetch(`/api/documents/${encodeURIComponent(documentId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { document?: DocumentDetail } | null) => {
        if (cancelled || !data?.document) return;
        setDocUnits(buildDocumentUnits(data.document, locale));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [documentId, locale]);

  return docUnits;
}

export function useNoteDraftAutosave(params: {
  note: NoteItem;
  folders: NoteFolderItem[];
  locale: Locale;
  readOnly: boolean;
  isDeleted: boolean;
  onNoteUpdated: (
    note: NoteItem,
    updatedLinkedNotes?: NoteItem[],
    optimistic?: boolean
  ) => void;
}) {
  const { note, folders, locale, readOnly, isDeleted, onNoteUpdated } = params;
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [documentId, setDocumentId] = useState<string | null>(note.documentId);
  const [unitIndex, setUnitIndex] = useState<number | null>(note.unitIndex);
  const [unitLabel, setUnitLabel] = useState<string>(note.unitLabel);
  const docUnits = useDocumentUnits(documentId, locale);
  const [folderId, setFolderId] = useState<string | null>(note.folderId);
  const [category, setCategory] = useState<NoteCategory>(note.category);
  const [tags, setTags] = useState<string[]>(note.tags);
  const [aliases, setAliases] = useState<string[]>(note.aliases);
  const [properties, setProperties] = useState<Record<string, string>>(
    note.properties
  );
  const [isPinned, setIsPinned] = useState(note.isPinned);

  const snapshot = () => ({
    title,
    content,
    documentId,
    folderId,
    category,
    tags,
    aliases,
    properties,
    isPinned,
    unitIndex: documentId ? unitIndex : null,
    unitLabel: documentId && unitIndex !== null ? unitLabel : "",
  });

  const latestRef = useRef({ content });
  latestRef.current = { content };

  const { persist, saveState, triggerSave: markDirty, dirty } = useVaultAutosave({
    key: "note:" + note.id,
    delay: content.length > NOTE_LARGE_AUTOSAVE_BYTES ? 2000 : 800,
    disabled: () => readOnly || isDeleted,
    optimistic: () =>
      onNoteUpdated(
        { ...note, ...snapshot(), title: title.trim(), updatedAt: Date.now() },
        undefined,
        true
      ),
    save: async (leaving) => {
      const { note: saved, updatedLinkedNotes } = await updateNoteApi(
        note.id,
        { ...snapshot(), updateIncomingLinks: true },
        leaving
      );
      onNoteUpdated(saved, updatedLinkedNotes);
    },
  });

  // Sync external updates ONLY when there are no unsaved local edits
  useEffect(() => {
    if (!dirty()) {
      setTitle(note.title);
      setContent(note.content);
      setDocumentId(note.documentId);
      setUnitIndex(note.unitIndex);
      setUnitLabel(note.unitLabel);
      setFolderId(note.folderId);
      setCategory(note.category);
      setTags(note.tags);
      setAliases(note.aliases);
      setProperties(note.properties);
      setIsPinned(note.isPinned);
    } else if (
      folderId !== null &&
      note.folderId !== folderId &&
      !folders.some((f) => f.id === folderId)
    ) {
      // Clear stale folderId if folder was deleted externally
      setFolderId(note.folderId);
    }
  }, [
    note.id, note.title, note.content, note.documentId, note.unitIndex,
    note.unitLabel, note.folderId, note.category, note.tags, note.aliases,
    note.properties, note.isPinned, folderId, folders, dirty,
  ]);

  return {
    title, setTitle, content, setContent, documentId, setDocumentId,
    unitIndex, setUnitIndex, unitLabel, setUnitLabel, docUnits,
    folderId, setFolderId, category, setCategory, tags, setTags,
    aliases, setAliases, properties, setProperties, isPinned, setIsPinned,
    snapshot, latestRef, persist, saveState, markDirty,
  };
}

export function useSaveShortcut(
  enabled: boolean,
  onSave: () => Promise<void>
): void {
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void onSave();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled, onSave]);
}

export function buildNoteAutocompleteSources(params: {
  allNotes: NoteItem[];
  folders: NoteFolderItem[];
  documents: VaultDocSummary[];
  allTags: string[];
  docUnits: UnitOption[];
}): ObsidianAutocompleteSources {
  const folderNameMap = new Map(params.folders.map((f) => [f.id, f.name]));
  return {
    notes: params.allNotes.map((n) => ({
      id: n.id,
      title: n.title,
      aliases: n.aliases,
      content: n.content,
      folderName: n.folderId ? folderNameMap.get(n.folderId) : undefined,
    })),
    documents: params.documents,
    tags: params.allTags,
    units: params.docUnits,
  };
}

export function computeTemplateApplication(params: {
  tpl: NoteTemplate;
  locale: Locale;
  content: string;
  title: string;
  unitIndex: number | null;
  unitLabel: string;
}): { content?: string; title?: string; category?: NoteCategory } {
  const { tpl, locale, content, title, unitIndex, unitLabel } = params;
  const tplContent = tpl.content[locale];
  const tplTitle = tpl.defaultTitle[locale];

  if (!content.trim()) {
    const patch: { content?: string; title?: string; category?: NoteCategory } = {
      content: tplContent,
    };
    if (
      (!title.trim() || title === "Ghi chú mới" || title === "Untitled Note") &&
      tplTitle
    ) {
      patch.title =
        unitIndex !== null
          ? `${tplTitle}${unitLabel || `${locale === "vi" ? "Mục" : "Section"} ${unitIndex}`}`
          : tplTitle.replace(/\s*—\s*$/, "");
    }
    if (tpl.id !== "blank") {
      patch.category = tpl.defaultCategory;
    }
    return patch;
  }

  if (tplContent.trim()) {
    return { content: `${content.trimEnd()}\n\n${tplContent}` };
  }
  return {};
}

export function copyNoteToClipboard(
  title: string,
  content: string,
  onCopied: () => void
): void {
  if (!navigator.clipboard?.writeText) return;
  navigator.clipboard
    .writeText(`# ${title}\n\n${content}`)
    .then(onCopied)
    .catch(() => {});
}
