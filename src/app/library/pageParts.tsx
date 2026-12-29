"use client";

import type React from "react";
import { BookOpen, CirclePlay, Loader2, Plus, X } from "lucide-react";
import { Button, ConfirmDialog, EmptyState } from "@/components/ui";
import { ApiClientError } from "@/shared/api/http-client";
import {
  batchImportDocumentUrls,
  DocumentCard,
  importUrlSchema,
  LibraryBulkBar,
  LibraryFilterBar,
  QuickEditDocModal,
  uploadDocument,
  uploadFiles,
  type BatchResultRow,
  type LibraryDoc,
  type LibraryViewMode,
  type UrlRenderMode,
  type VideoOptions,
  type WebImportAdvancedOptions,
  type useLibraryCatalog,
} from "@/features/library";
import type { Locale, TranslationKey } from "@/lib/i18n/translations";

export async function runUploadFilesTask({
  files,
  folderInput,
  tagsInput,
  openAfterImport,
  uploadFailedText,
  onNavigateReader,
}: {
  files: File[];
  folderInput: string;
  tagsInput: string;
  openAfterImport: boolean;
  uploadFailedText: string;
  onNavigateReader: (id: string) => void;
}) {
  return uploadFiles(
    files,
    async (file) => {
      const fd = new FormData();
      fd.append("file", file);
      if (folderInput.trim()) fd.append("folder", folderInput.trim());
      if (tagsInput.trim()) fd.append("tags", tagsInput.trim());
      const res = await uploadDocument(fd);
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok) throw new Error(data.error || uploadFailedText);
      if (openAfterImport && files.length === 1 && data.id) {
        onNavigateReader(data.id);
      }
    },
    uploadFailedText
  );
}

export function validateSingleImportInput({
  urlInput,
  renderMode,
  folderInput,
  tagsInput,
  pastedText,
  videoMode,
  duplicateAction,
  existingDocId,
  options,
  webAdvanced,
}: {
  urlInput: string;
  renderMode: UrlRenderMode;
  folderInput: string;
  tagsInput: string;
  pastedText: string | null;
  videoMode: boolean;
  duplicateAction: "check" | "update" | "create";
  existingDocId?: string;
  options?: VideoOptions;
  webAdvanced?: WebImportAdvancedOptions;
}) {
  return importUrlSchema.safeParse({
    ...options,
    url: urlInput,
    renderMode,
    folder: folderInput.trim(),
    tags: tagsInput.split(",").map((s) => s.trim()).filter(Boolean),
    pastedText: pastedText?.trim() ? pastedText : undefined,
    pastedHtml: webAdvanced?.pastedHtml,
    duplicateAction: videoMode ? "create" : duplicateAction,
    existingDocId,
    maxComments: webAdvanced?.maxComments !== undefined
      ? Math.max(10, Math.min(300, Math.round(webAdvanced.maxComments)))
      : undefined,
    maxForumPages: webAdvanced?.maxForumPages !== undefined
      ? Math.max(1, Math.min(5, Math.round(webAdvanced.maxForumPages)))
      : undefined,
    archiveImages: webAdvanced?.archiveImages,
    autoClassify: webAdvanced?.autoClassify,
  });
}

export async function runBatchImportTask({
  urls,
  renderMode,
  folderInput,
  tagsInput,
  webAdvanced,
  locale,
}: {
  urls: string[];
  renderMode: UrlRenderMode;
  folderInput: string;
  tagsInput: string;
  webAdvanced: WebImportAdvancedOptions;
  locale: Locale;
}): Promise<BatchResultRow[]> {
  const res = await batchImportDocumentUrls(
    {
      urls,
      renderMode,
      folder: folderInput.trim(),
      tags: tagsInput.split(",").map((s) => s.trim()).filter(Boolean),
      duplicateAction: "skip",
      maxComments: webAdvanced.maxComments,
      maxForumPages: webAdvanced.maxForumPages,
      archiveImages: webAdvanced.archiveImages,
      autoClassify: webAdvanced.autoClassify,
    },
    locale
  );
  return res.items;
}

export function formatImportError(err: unknown, fallback: string): string {
  return err instanceof ApiClientError ? err.message : fallback;
}

export function LibraryHeaderActions({
  showImportPanel,
  hasDocs,
  loading,
  busy,
  t,
  onCloseImport,
  onChooseSource,
}: {
  showImportPanel: boolean;
  hasDocs: boolean;
  loading: boolean;
  busy: boolean;
  t: (key: TranslationKey) => string;
  onCloseImport: () => void;
  onChooseSource: (video: boolean) => void;
}) {
  if (showImportPanel) {
    return hasDocs ? (
      <Button disabled={busy} onClick={onCloseImport}>
        <X size={15} />
        {t("cancel")}
      </Button>
    ) : null;
  }
  if (loading) return null;
  return (
    <>
      <Button onClick={() => onChooseSource(true)}>
        <CirclePlay size={16} className="text-accent" />
        {t("videoLearn")}
      </Button>
      <Button variant="primary" onClick={() => onChooseSource(false)}>
        <Plus size={16} />
        {t("libraryAdd")}
      </Button>
    </>
  );
}

export function LibraryCatalogBody({
  loading,
  loadFailed,
  docsCount,
  filteredDocs,
  videoMode,
  viewMode,
  selectedIds,
  refreshingId,
  t,
  onRetry,
  onClearFilters,
  onToggleSelect,
  onEdit,
  onRefresh,
  onDelete,
}: {
  loading: boolean;
  loadFailed: boolean;
  docsCount: number;
  filteredDocs: LibraryDoc[];
  videoMode: boolean;
  viewMode: LibraryViewMode;
  selectedIds: Set<string>;
  refreshingId: string | null;
  t: (key: TranslationKey) => string;
  onRetry: () => void;
  onClearFilters: () => void;
  onToggleSelect: (id: string) => void;
  onEdit: (doc: LibraryDoc) => void;
  onRefresh: (id: string) => void;
  onDelete: (id: string, e: React.MouseEvent) => void;
}) {
  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-text-muted" />
      </div>
    );
  }
  if (loadFailed) {
    return (
      <div role="alert" className="space-y-2 text-center py-8">
        <p>{t("libraryLoadError")}</p>
        <button type="button" className="underline cursor-pointer" onClick={onRetry}>
          {t("coachRetry")}
        </button>
      </div>
    );
  }
  if (docsCount > 0 && filteredDocs.length === 0) {
    return (
      <div role="status" className="space-y-2 text-center py-8">
        <p>{t("libraryNoMatches")}</p>
        <button type="button" className="underline cursor-pointer" onClick={onClearFilters}>
          {t("libraryClear")}
        </button>
      </div>
    );
  }
  if (filteredDocs.length === 0) {
    return videoMode ? null : (
      <EmptyState icon={BookOpen} title={t("noDocumentsTitle")} description={t("noDocumentsDesc")} />
    );
  }
  return (
    <section
      className={
        viewMode === "list"
          ? "flex flex-col gap-2.5"
          : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
      }
    >
      {filteredDocs.map((doc) => (
        <DocumentCard
          key={doc.id}
          doc={doc}
          viewMode={viewMode}
          selected={selectedIds.has(doc.id)}
          refreshing={refreshingId === doc.id}
          onToggleSelect={onToggleSelect}
          onEdit={onEdit}
          onRefresh={onRefresh}
          onDelete={onDelete}
        />
      ))}
    </section>
  );
}

export function LibraryPageDialogs({
  editingDoc,
  savingEdit,
  onCloseEdit,
  onSaveEdit,
  pendingDeleteId,
  deleting,
  onConfirmDelete,
  onCancelDelete,
  bulkDeleteOpen,
  bulkBusy,
  onConfirmBulkDelete,
  onCancelBulkDelete,
  t,
}: {
  editingDoc: LibraryDoc | null;
  savingEdit: boolean;
  onCloseEdit: () => void;
  onSaveEdit: React.ComponentProps<typeof QuickEditDocModal>["onSave"];
  pendingDeleteId: string | null;
  deleting: boolean;
  onConfirmDelete: () => void;
  onCancelDelete: () => void;
  bulkDeleteOpen: boolean;
  bulkBusy: boolean;
  onConfirmBulkDelete: () => void;
  onCancelBulkDelete: () => void;
  t: (key: TranslationKey) => string;
}) {
  return (
    <>
      <QuickEditDocModal doc={editingDoc} saving={savingEdit} onClose={onCloseEdit} onSave={onSaveEdit} />
      <ConfirmDialog
        open={pendingDeleteId !== null}
        title={t("confirmDeleteDoc")}
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
        loading={deleting}
        onConfirm={onConfirmDelete}
        onCancel={onCancelDelete}
      />
      <ConfirmDialog
        open={bulkDeleteOpen}
        title={t("webBulkConfirmDelete")}
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
        loading={bulkBusy}
        onConfirm={onConfirmBulkDelete}
        onCancel={onCancelBulkDelete}
      />
    </>
  );
}

export function LibraryFilterAndBulk({
  catalog,
  onRequestBulkDelete,
}: {
  catalog: ReturnType<typeof useLibraryCatalog>;
  onRequestBulkDelete: () => void;
}) {
  return (
    <>
      {catalog.docs.length > 0 && (
        <LibraryFilterBar
          search={catalog.search}
          typeFilter={catalog.typeFilter}
          webKindFilter={catalog.webKindFilter}
          statusFilter={catalog.statusFilter}
          folderFilter={catalog.folderFilter}
          tagFilter={catalog.tagFilter}
          viewMode={catalog.viewMode}
          folders={catalog.folders}
          tags={catalog.allTags}
          hasWebDocs={catalog.hasWebDocs}
          onSearchChange={catalog.setSearch}
          onTypeFilterChange={catalog.setTypeFilter}
          onWebKindFilterChange={catalog.setWebKindFilter}
          onStatusFilterChange={catalog.setStatusFilter}
          onFolderFilterChange={catalog.setFolderFilter}
          onTagFilterChange={catalog.setTagFilter}
          onViewModeChange={catalog.changeViewMode}
        />
      )}

      <LibraryBulkBar
        selectedCount={catalog.selectedIds.size}
        totalFilteredCount={catalog.filteredDocs.length}
        busy={catalog.bulkBusy}
        onSelectAll={() => catalog.setSelectedIds(new Set(catalog.filteredDocs.map((d) => d.id)))}
        onClear={() => catalog.setSelectedIds(new Set())}
        onMoveFolder={async (folder) => { await catalog.runBulk("move_folder", { folder }); }}
        onAddTags={async (tags) => { await catalog.runBulk("add_tags", { tags }); }}
        onRequestDelete={onRequestBulkDelete}
      />
    </>
  );
}

export async function deleteLibraryDocumentTask(id: string): Promise<void> {
  const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

export type PendingWebImportState = {
  renderMode: UrlRenderMode;
  options?: VideoOptions;
  webAdvanced?: WebImportAdvancedOptions;
} | null;
