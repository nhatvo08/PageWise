"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, BookOpen, CirclePlay, Loader2, Plus, X } from "lucide-react";
import { QuickCreateIntent } from "@/components/layout/QuickCreateIntent";
import { useApp } from "@/components/providers/AppProvider";
import { Button, ConfirmDialog, EmptyState, PageHeader } from "@/components/ui";
import { usePreferenceDefault, usePreferences } from "@/features/settings";
import { extractYouTubeVideoId } from "@/lib/adapters/youtube-url";
import { ApiClientError } from "@/shared/api/http-client";
import {
  batchImportDocumentUrls,
  DocumentCard,
  importUrlSchema,
  LibraryBulkBar,
  LibraryFilterBar,
  LibraryImportPanel,
  QuickEditDocModal,
  uploadDocument,
  uploadFiles,
  useLibraryCatalog,
  useVideoImport,
  type BatchResultRow,
  type DuplicateMatch,
  type ImportUrlApiResponse,
  type UrlRenderMode,
  type VideoOptions,
  type WebImportAdvancedOptions,
} from "@/features/library";

export default function LibraryPage() {
  const { t, locale } = useApp();
  const prefs = usePreferences();
  const router = useRouter();
  const videoImport = useVideoImport();

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const catalog = useLibraryCatalog(setErrorMsg);

  const [failedFiles, setFailedFiles] = useState<File[]>([]);
  const [importOpen, setImportOpen] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [videoMode, setVideoMode] = useState(false);
  const [webUrl, setWebUrl] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [webText, setWebText] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [videoOptions, setVideoOptions] = useState<VideoOptions>({});
  const [importingUrl, setImportingUrl] = useState(false);
  const [folderInput, setFolderInput] = usePreferenceDefault(prefs.libraryFolder);
  const [tagsInput, setTagsInput] = useState("");
  const [duplicateMatch, setDuplicateMatch] = useState<DuplicateMatch | null>(null);
  const [pendingWebImport, setPendingWebImport] = useState<{
    renderMode: UrlRenderMode;
    options?: VideoOptions;
    webAdvanced?: WebImportAdvancedOptions;
  } | null>(null);
  const [batchResults, setBatchResults] = useState<BatchResultRow[]>([]);

  const urlInput = videoMode ? videoUrl : webUrl;
  const pastedText = videoMode ? transcript : webText;
  const setPastedText = videoMode ? setTranscript : setWebText;

  const handleUploadFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0 || uploading || importingUrl) return;
    setUploading(true);
    setErrorMsg(null);
    setFailedFiles([]);
    const { errors, failed } = await uploadFiles(
      list,
      async (file) => {
        const fd = new FormData();
        fd.append("file", file);
        if (folderInput.trim()) fd.append("folder", folderInput.trim());
        if (tagsInput.trim()) fd.append("tags", tagsInput.trim());
        const res = await uploadDocument(fd);
        const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
        if (!res.ok) throw new Error(data.error || t("uploadFailed"));
        if (prefs.libraryOpenAfterImport && list.length === 1 && data.id) {
          router.push("/reader/" + data.id);
        }
      },
      t("uploadFailed")
    );
    setErrorMsg(errors.join(" · ") || null);
    setFailedFiles(failed);
    if (failed.length) setImportOpen(true);
    setUploading(false);
    await catalog.fetchLibrary();
  };

  const executeSingleImport = async (
    renderMode: UrlRenderMode,
    options?: VideoOptions,
    webAdvanced?: WebImportAdvancedOptions,
    duplicateAction: "check" | "update" | "create" = "check",
    existingDocId?: string
  ) => {
    setFailedFiles([]);
    setBatchResults([]);
    const parsed = importUrlSchema.safeParse({
      ...options,
      url: urlInput,
      renderMode,
      folder: folderInput.trim(),
      tags: tagsInput.split(",").map((s) => s.trim()).filter(Boolean),
      pastedText: pastedText ?? undefined,
      pastedHtml: webAdvanced?.pastedHtml,
      duplicateAction: videoMode ? "create" : duplicateAction,
      existingDocId,
      maxComments: webAdvanced?.maxComments,
      maxForumPages: webAdvanced?.maxForumPages,
      archiveImages: webAdvanced?.archiveImages,
      autoClassify: webAdvanced?.autoClassify,
    });
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      setErrorMsg(
        t(field === "url" ? "importUrlInvalid" : field === "pastedText" ? "importUrlPasteLimit" : "importUrlFields")
      );
      return;
    }
    setImportingUrl(true);
    setErrorMsg(null);
    try {
      const data = (await videoImport.run(parsed.data)) as ImportUrlApiResponse;
      if (data.duplicate && data.existing) {
        setDuplicateMatch(data.existing);
        setPendingWebImport({ renderMode, options, webAdvanced });
        return;
      }
      if (!data?.id) throw new Error();
      setDuplicateMatch(null);
      setPendingWebImport(null);
      if (videoMode) { setVideoUrl(""); setVideoOptions({}); } else setWebUrl("");
      setPastedText(null);
      await catalog.fetchLibrary();
      if (prefs.libraryOpenAfterImport) router.push(`/reader/${data.id}`);
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : t("importUrlFetchError"));
    } finally {
      setImportingUrl(false);
    }
  };

  const handleBatchImport = async (
    urls: string[],
    renderMode: UrlRenderMode,
    webAdvanced: WebImportAdvancedOptions
  ) => {
    if (!urls.length || uploading || importingUrl) return;
    setImportingUrl(true);
    setErrorMsg(null);
    setBatchResults([]);
    try {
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
      setBatchResults(res.items);
      await catalog.fetchLibrary();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : t("importUrlFetchError"));
    } finally {
      setImportingUrl(false);
    }
  };

  const handleDelete = useCallback((id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPendingDeleteId(id);
  }, []);

  const confirmDelete = async () => {
    if (!pendingDeleteId) return;
    const id = pendingDeleteId;
    const removedDoc = catalog.docs.find((d) => d.id === id);
    setDeleting(true);
    setErrorMsg(null);
    catalog.setDocs((prev) => prev.filter((d) => d.id !== id));
    try {
      const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setPendingDeleteId(null);
      catalog.setSelectedIds((prev) => { const next = new Set(prev); next.delete(id); return next; });
      await catalog.fetchLibrary();
    } catch (err) {
      if (removedDoc) catalog.setDocs((prev) => (prev.some((d) => d.id === id) ? prev : [removedDoc, ...prev]));
      setErrorMsg(err instanceof Error ? err.message : "Failed to delete document");
    } finally {
      setDeleting(false);
    }
  };

  const showImportPanel = importOpen || (!catalog.loading && !catalog.loadFailed && catalog.docs.length === 0);
  const chooseSource = (video: boolean) => {
    setErrorMsg(null);
    setDuplicateMatch(null);
    setVideoMode(video);
    setImportOpen(true);
  };

  return (
    <>
      <QuickCreateIntent
        action="upload"
        onCreate={(video) => {
          const isVideo = !!video && /^[\w-]{11}$/.test(video);
          chooseSource(isVideo);
          if (isVideo) setVideoUrl("https://www.youtube.com/watch?v=" + video);
        }}
      />
      <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 space-y-5 px-4 pt-6 pb-20 sm:px-8 sm:pt-8">
        <PageHeader
          icon={BookOpen}
          title={t("libraryPageTitle")}
          count={catalog.docs.length}
          subtitle={t("libraryPageSubtitle")}
          actions={
            showImportPanel ? (
              catalog.docs.length > 0 && (
                <Button disabled={importingUrl || uploading} onClick={() => setImportOpen(false)}>
                  <X size={15} />
                  {t("cancel")}
                </Button>
              )
            ) : (
              !catalog.loading && (
                <>
                  <Button onClick={() => chooseSource(true)}>
                    <CirclePlay size={16} className="text-accent" />
                    {t("videoLearn")}
                  </Button>
                  <Button variant="primary" onClick={() => chooseSource(false)}>
                    <Plus size={16} />
                    {t("libraryAdd")}
                  </Button>
                </>
              )
            )
          }
        />

        <div hidden={!showImportPanel}>
          <LibraryImportPanel
            videoMode={videoMode}
            videoOptions={videoOptions}
            onVideoOptionsChange={setVideoOptions}
            onModeChange={chooseSource}
            uploading={uploading}
            importingUrl={importingUrl}
            videoProgress={videoImport.progress}
            onCancelVideo={videoImport.cancel}
            pastedText={pastedText}
            onPastedTextChange={(text) => { setErrorMsg(null); setPastedText(text); }}
            urlInput={urlInput}
            folderInput={folderInput}
            tagsInput={tagsInput}
            errorMsg={errorMsg}
            failedFiles={failedFiles}
            duplicateMatch={duplicateMatch}
            batchResults={batchResults}
            onDismissDuplicate={() => setDuplicateMatch(null)}
            onResolveDuplicate={(action) => {
              if (!pendingWebImport) return;
              void executeSingleImport(
                pendingWebImport.renderMode,
                pendingWebImport.options,
                pendingWebImport.webAdvanced,
                action,
                action === "update" ? duplicateMatch?.id : undefined
              );
            }}
            onUrlInputChange={(value) => {
              setErrorMsg(null);
              const id = extractYouTubeVideoId(value);
              if (videoMode || id) {
                const oldId = extractYouTubeVideoId(videoUrl);
                if (oldId && oldId !== id) { setVideoOptions({}); setTranscript(null); }
                setVideoMode(true);
                setVideoUrl(value);
              } else setWebUrl(value);
            }}
            onFolderInputChange={setFolderInput}
            onTagsInputChange={setTagsInput}
            onUploadFiles={(files) => void handleUploadFiles(files)}
            onImportUrl={(e, mode, opts, adv) => {
              e.preventDefault();
              if (!urlInput.trim() || uploading || importingUrl) return;
              void executeSingleImport(mode, opts, adv, "check");
            }}
            onBatchImportUrls={(urls, mode, adv) => void handleBatchImport(urls, mode, adv)}
          />
        </div>

        {!showImportPanel && errorMsg && (
          <div className="flex items-center gap-2 rounded-xl bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="break-words min-w-0">{errorMsg}</span>
          </div>
        )}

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
          onRequestDelete={() => setBulkDeleteOpen(true)}
        />

        {catalog.loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-text-muted" />
          </div>
        ) : catalog.loadFailed ? (
          <div role="alert" className="space-y-2 text-center py-8">
            <p>{t("libraryLoadError")}</p>
            <button type="button" className="underline cursor-pointer" onClick={() => void catalog.fetchLibrary()}>
              {t("coachRetry")}
            </button>
          </div>
        ) : catalog.docs.length > 0 && catalog.filteredDocs.length === 0 ? (
          <div role="status" className="space-y-2 text-center py-8">
            <p>{t("libraryNoMatches")}</p>
            <button type="button" className="underline cursor-pointer" onClick={catalog.clearFilters}>
              {t("libraryClear")}
            </button>
          </div>
        ) : catalog.filteredDocs.length === 0 ? (
          videoMode ? null : <EmptyState icon={BookOpen} title={t("noDocumentsTitle")} description={t("noDocumentsDesc")} />
        ) : (
          <section className={catalog.viewMode === "list" ? "flex flex-col gap-2.5" : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"}>
            {catalog.filteredDocs.map((doc) => (
              <DocumentCard
                key={doc.id}
                doc={doc}
                viewMode={catalog.viewMode}
                selected={catalog.selectedIds.has(doc.id)}
                refreshing={catalog.refreshingId === doc.id}
                onToggleSelect={catalog.toggleSelect}
                onEdit={catalog.setEditingDoc}
                onRefresh={(id) => void catalog.refreshDoc(id)}
                onDelete={handleDelete}
              />
            ))}
          </section>
        )}
      </main>

      <QuickEditDocModal
        doc={catalog.editingDoc}
        saving={catalog.savingEdit}
        onClose={() => catalog.setEditingDoc(null)}
        onSave={catalog.saveEdit}
      />

      <ConfirmDialog
        open={pendingDeleteId !== null}
        title={t("confirmDeleteDoc")}
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDeleteId(null)}
      />

      <ConfirmDialog
        open={bulkDeleteOpen}
        title={t("webBulkConfirmDelete")}
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
        loading={catalog.bulkBusy}
        onConfirm={async () => {
          const ok = await catalog.runBulk("delete");
          if (ok) setBulkDeleteOpen(false);
        }}
        onCancel={() => setBulkDeleteOpen(false)}
      />
    </>
  );
}
