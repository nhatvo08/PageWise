"use client";

import { usePreferences, usePreferenceDefault } from "@/features/settings";
import { useDeferredValue, useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Search, BookOpen, CirclePlay, Loader2, Plus, X, AlertCircle } from "lucide-react";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  PageHeader,
} from "@/components/ui";
import { useApp } from "@/components/providers/AppProvider";
import { ApiClientError } from "@/shared/api/http-client";
import { extractYouTubeVideoId } from "@/lib/adapters/youtube-url";
import {
  useVideoImport,
  importUrlSchema,
  DocumentCard,
  LibraryImportPanel,
  libraryType,
  normalizeLibraryText,
  uploadFiles,
  uploadDocument,
  type LibraryDoc,
  type UrlRenderMode,
  type VideoOptions,
} from "@/features/library";

export default function LibraryPage() {
  const { t, locale } = useApp();
  const prefs = usePreferences();
  const router = useRouter();
  const videoImport = useVideoImport();

  const [docs, setDocs] = useState<LibraryDoc[]>([]);
  const [failedFiles, setFailedFiles] = useState<File[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [folderFilter, setFolderFilter] = useState("all");
  const [importOpen, setImportOpen] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [videoMode, setVideoMode] = useState(false);
  const [webUrl, setWebUrl] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [webText, setWebText] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [videoOptions, setVideoOptions] = useState<VideoOptions>({});
  const urlInput = videoMode ? videoUrl : webUrl;
  const pastedText = videoMode ? transcript : webText;
  const setPastedText = videoMode ? setTranscript : setWebText;
  const [importingUrl, setImportingUrl] = useState(false);
  const [folderInput, setFolderInput] = usePreferenceDefault(prefs.libraryFolder);
  const [tagsInput, setTagsInput] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const requestRef = useRef<AbortController | null>(null);
  const fetchLibrary = useCallback(async () => {
    requestRef.current?.abort();
    const request = new AbortController();
    requestRef.current = request;
    setLoading(true);
    try {
      const res = await fetch("/api/documents", { signal: request.signal });
      if (!res.ok) throw new Error();
      const data = await res.json();
      if (request.signal.aborted) return;
      setDocs(data.documents || []);
      setLoadFailed(false);
    } catch {
      if (!request.signal.aborted) setLoadFailed(true);
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchLibrary();
    if (
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).get("upload") === "1"
    ) {
      setImportOpen(true);
      const video = new URLSearchParams(window.location.search).get("video");
      if (video && /^[\w-]{11}$/.test(video)) {
        setVideoMode(true);
        setVideoUrl("https://www.youtube.com/watch?v=" + video);
      }
    }
    return () => requestRef.current?.abort();
  }, [fetchLibrary]);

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
        const data = (await res.json().catch(() => ({}))) as {
          id?: string;
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || t("uploadFailed"));
        if (prefs.libraryOpenAfterImport && list.length === 1 && data.id) router.push("/reader/" + data.id);
      },
      t("uploadFailed")
    );
    setErrorMsg(errors.join(" · ") || null);
    setFailedFiles(failed);
    setUploading(false);
    await fetchLibrary();
  };

  const handleImportUrl = async (e: React.FormEvent, renderMode: UrlRenderMode, options?: VideoOptions) => {
    e.preventDefault();
    if (!urlInput.trim() || uploading || importingUrl) return;
    setFailedFiles([]);
    const parsed = importUrlSchema.safeParse({
      ...options,
      url: urlInput,
      renderMode,
      folder: folderInput.trim(),
      tags: tagsInput.split(",").map((s) => s.trim()).filter(Boolean),
      pastedText: pastedText ?? undefined,
    });
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      setErrorMsg(t(field === "url" ? "importUrlInvalid"
        : field === "pastedText" ? "importUrlPasteLimit" : "importUrlFields"));
      return;
    }
    setImportingUrl(true);
    setErrorMsg(null);
    try {
      const data = await videoImport.run(parsed.data);
      if (!data?.id) throw new Error();
      if (videoMode) {
        setVideoUrl("");
        setVideoOptions({});
      }
      else setWebUrl("");
      setPastedText(null);
      await fetchLibrary();
      if (prefs.libraryOpenAfterImport) router.push(`/reader/${data.id}`);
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
    const removedDoc = docs.find((d) => d.id === id);
    setDeleting(true);
    setErrorMsg(null);
    setDocs((prev) => prev.filter((d) => d.id !== id));
    try {
      const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setPendingDeleteId(null);
      await fetchLibrary();
    } catch (err) {
      if (removedDoc) {
        setDocs((prev) =>
          prev.some((d) => d.id === id) ? prev : [removedDoc, ...prev]
        );
      }
      await fetchLibrary();
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to delete document"
      );
    } finally {
      setDeleting(false);
    }
  };

  const folders = useMemo(
    () => Array.from(new Set(docs.map((d) => d.folder).filter(Boolean))),
    [docs]
  );

  useEffect(() => {
    if (folderFilter !== "all" && !folders.includes(folderFilter)) {
      setFolderFilter("all");
    }
  }, [folderFilter, folders]);

  const query = normalizeLibraryText(useDeferredValue(search));
  const catalog = useMemo(() => {
    const byTitle = new Intl.Collator(locale, { numeric: true });
    const sorted = [...docs].sort((a, b) => {
      switch (prefs.librarySort) {
        case "title": return byTitle.compare(a.title, b.title);
        case "progress": return b.readingProgress - a.readingProgress;
        case "new": return b.createdAt - a.createdAt;
        default: return (b.lastOpenedAt || b.createdAt) - (a.lastOpenedAt || a.createdAt);
      }
    });
    return sorted.map(doc => ({
      doc,
      type: libraryType(doc),
      text: normalizeLibraryText([doc.title, doc.author, doc.folder, ...doc.tags].join(" ")),
    }));
  }, [docs, prefs.librarySort, locale]);

  const filteredDocs = useMemo(() => catalog
    .filter(({ doc, type, text }) =>
      (typeFilter === "all" || type === typeFilter) &&
      (folderFilter === "all" || doc.folder === folderFilter) &&
      (!query || text.includes(query))
    )
    .map(item => item.doc), [catalog, typeFilter, folderFilter, query]);

  const showImportPanel = importOpen || (!loading && !loadFailed && docs.length === 0);
  const chooseSource = (video: boolean) => {
    setErrorMsg(null);
    setVideoMode(video);
    setImportOpen(true);
  };

  return (
    <>
      <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 space-y-6 px-4 pt-6 pb-20 sm:px-8 sm:pt-8">
        <PageHeader
          icon={BookOpen}
          title={t("libraryPageTitle")}
          count={docs.length}
          subtitle={t("libraryPageSubtitle")}
          actions={
            showImportPanel ? docs.length > 0 && (
              <Button disabled={importingUrl || uploading} onClick={() => setImportOpen(false)}>
                <X size={15} />{t("cancel")}
              </Button>
            ) : !loading && <>
              <Button onClick={() => chooseSource(true)}>
                <CirclePlay size={16} className="text-accent" />{t("videoLearn")}
              </Button>
              <Button variant="primary" onClick={() => chooseSource(false)}>
                <Plus size={16} />{t("libraryAdd")}
              </Button>
            </>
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
            onUrlInputChange={value => {
              setErrorMsg(null);
              const id = extractYouTubeVideoId(value);
              if (videoMode || id) {
                const oldId = extractYouTubeVideoId(videoUrl);
                if (oldId && oldId !== id) {
                  setVideoOptions({});
                  setTranscript(null);
                }
                setVideoMode(true);
                setVideoUrl(value);
              } else setWebUrl(value);
            }}
            onFolderInputChange={setFolderInput}
            onTagsInputChange={setTagsInput}
            onUploadFiles={(files) => void handleUploadFiles(files)}
            onImportUrl={handleImportUrl}
          />
        </div>

        {!showImportPanel && errorMsg && (
          <div className="flex items-center gap-2 rounded-xl bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span className="break-words min-w-0">{errorMsg}</span>
          </div>
        )}

        {/* Search & Filters */}
        {docs.length > 0 && <section className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              aria-label={t("searchLibrary")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("searchLibrary")}
              className="w-full rounded-xl border border-border-subtle bg-bg-elevated pl-9 pr-3 py-2 text-sm outline-none focus:border-accent"
            />
          </div>

          <select
            aria-label={t("allTypes")}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="max-w-full rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2 text-sm outline-none focus:border-accent"
          >
            <option value="all">{t("allTypes")}</option>
            <option value="video">Video · YouTube</option>
            <option value="pdf">PDF</option>
            <option value="md">Markdown</option>
            <option value="txt">Text</option>
            <option value="docx">Word (.docx)</option>
            <option value="epub">EPUB</option>
            <option value="html">HTML / Web</option>
            <option value="pptx">PowerPoint (.pptx)</option>
          </select>

          {folders.length > 0 && (
            <select
              aria-label={t("allFolders")}
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value)}
              className="max-w-full rounded-xl border border-border-subtle bg-bg-elevated px-3 py-2 text-sm outline-none focus:border-accent"
            >
              <option value="all">{t("allFolders")}</option>
              {folders.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          )}
        </section>}

        {/* Document Grid */}
        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2 className="h-6 w-6 animate-spin text-text-muted" />
          </div>
        ) : loadFailed ? (
          <div role="alert" className="space-y-2 text-center py-8">
            <p>{t("libraryLoadError")}</p>
            <button
              type="button"
              className="underline cursor-pointer"
              onClick={() => void fetchLibrary()}
            >
              {t("coachRetry")}
            </button>
          </div>
        ) : docs.length > 0 && filteredDocs.length === 0 ? (
          <div role="status" className="space-y-2 text-center py-8">
            <p>{t("libraryNoMatches")}</p>
            <button
              type="button"
              className="underline cursor-pointer"
              onClick={() => {
                setTypeFilter("all");
                setFolderFilter("all");
                setSearch("");
              }}
            >
              {t("libraryClear")}
            </button>
          </div>
        ) : filteredDocs.length === 0 ? videoMode ? null : (
          <EmptyState
            icon={BookOpen}
            title={t("noDocumentsTitle")}
            description={t("noDocumentsDesc")}
          />
        ) : (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredDocs.map((doc) => (
              <DocumentCard
                key={doc.id}
                doc={doc}
                onDelete={handleDelete}
              />
            ))}
          </section>
        )}
      </main>

      <ConfirmDialog
        open={pendingDeleteId !== null}
        title={t("confirmDeleteDoc")}
        confirmLabel={t("delete")}
        cancelLabel={t("cancel")}
        loading={deleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDeleteId(null)}
      />
    </>
  );
}
