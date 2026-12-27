"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, BookOpen } from "lucide-react";
import { QuickCreateIntent } from "@/components/layout/QuickCreateIntent";
import { useApp } from "@/components/providers/AppProvider";
import { PageHeader } from "@/components/ui";
import { usePreferenceDefault, usePreferences } from "@/features/settings";
import { extractYouTubeVideoId } from "@/lib/adapters/youtube-url";
import {
  LibraryImportPanel,
  useLibraryCatalog,
  useVideoImport,
  type BatchResultRow,
  type DuplicateMatch,
  type ImportUrlApiResponse,
  type UrlRenderMode,
  type VideoOptions,
  type WebImportAdvancedOptions,
} from "@/features/library";
import {
  deleteLibraryDocumentTask,
  formatImportError,
  LibraryCatalogBody,
  LibraryFilterAndBulk,
  LibraryHeaderActions,
  LibraryPageDialogs,
  runBatchImportTask,
  runUploadFilesTask,
  validateSingleImportInput,
  type PendingWebImportState,
} from "./pageParts";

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
  const [pendingWebImport, setPendingWebImport] = useState<PendingWebImportState>(null);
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
    const { errors, failed } = await runUploadFilesTask({
      files: list,
      folderInput,
      tagsInput,
      openAfterImport: prefs.libraryOpenAfterImport,
      uploadFailedText: t("uploadFailed"),
      onNavigateReader: (id) => router.push("/reader/" + id),
    });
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
    const parsed = validateSingleImportInput({
      urlInput, renderMode, folderInput, tagsInput, pastedText,
      videoMode, duplicateAction, existingDocId, options, webAdvanced,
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
      setErrorMsg(formatImportError(err, t("importUrlFetchError")));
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
      const items = await runBatchImportTask({
        urls, renderMode, folderInput, tagsInput, webAdvanced, locale,
      });
      setBatchResults(items);
      await catalog.fetchLibrary();
    } catch (err) {
      setErrorMsg(formatImportError(err, t("importUrlFetchError")));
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
      await deleteLibraryDocumentTask(id);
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
            <LibraryHeaderActions
              showImportPanel={showImportPanel}
              hasDocs={catalog.docs.length > 0}
              loading={catalog.loading}
              busy={importingUrl || uploading}
              t={t}
              onCloseImport={() => setImportOpen(false)}
              onChooseSource={chooseSource}
            />
          }
        />

        <div hidden={!showImportPanel}>
          <LibraryImportPanel
            videoMode={videoMode} videoOptions={videoOptions} onVideoOptionsChange={setVideoOptions}
            onModeChange={chooseSource} uploading={uploading} importingUrl={importingUrl}
            videoProgress={videoImport.progress} onCancelVideo={videoImport.cancel}
            pastedText={pastedText} onPastedTextChange={(text) => { setErrorMsg(null); setPastedText(text); }}
            urlInput={urlInput} folderInput={folderInput} tagsInput={tagsInput} errorMsg={errorMsg}
            failedFiles={failedFiles} duplicateMatch={duplicateMatch} batchResults={batchResults}
            onDismissDuplicate={() => setDuplicateMatch(null)}
            onResolveDuplicate={(action) => {
              if (!pendingWebImport) return;
              void executeSingleImport(
                pendingWebImport.renderMode, pendingWebImport.options, pendingWebImport.webAdvanced,
                action, action === "update" ? duplicateMatch?.id : undefined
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
            onFolderInputChange={setFolderInput} onTagsInputChange={setTagsInput}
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

        <LibraryFilterAndBulk
          catalog={catalog}
          onRequestBulkDelete={() => setBulkDeleteOpen(true)}
        />

        <LibraryCatalogBody
          loading={catalog.loading} loadFailed={catalog.loadFailed} docsCount={catalog.docs.length}
          filteredDocs={catalog.filteredDocs} videoMode={videoMode} viewMode={catalog.viewMode}
          selectedIds={catalog.selectedIds} refreshingId={catalog.refreshingId} t={t}
          onRetry={() => void catalog.fetchLibrary()} onClearFilters={catalog.clearFilters}
          onToggleSelect={catalog.toggleSelect} onEdit={catalog.setEditingDoc}
          onRefresh={(id) => void catalog.refreshDoc(id)} onDelete={handleDelete}
        />
      </main>

      <LibraryPageDialogs
        editingDoc={catalog.editingDoc} savingEdit={catalog.savingEdit}
        onCloseEdit={() => catalog.setEditingDoc(null)} onSaveEdit={catalog.saveEdit}
        pendingDeleteId={pendingDeleteId} deleting={deleting}
        onConfirmDelete={() => void confirmDelete()} onCancelDelete={() => setPendingDeleteId(null)}
        bulkDeleteOpen={bulkDeleteOpen} bulkBusy={catalog.bulkBusy}
        onConfirmBulkDelete={async () => { const ok = await catalog.runBulk("delete"); if (ok) setBulkDeleteOpen(false); }}
        onCancelBulkDelete={() => setBulkDeleteOpen(false)}
        t={t}
      />
    </>
  );
}
