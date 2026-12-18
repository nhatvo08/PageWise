"use client";

import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Upload,
  Globe,
  Search,
  BookOpen,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { TopNav } from "@/components/layout/TopNav";
import { useApp } from "@/components/providers/AppProvider";
import {
  DocumentCard,
  normalizeLibraryText,
  uploadFiles,
  type LibraryDoc,
} from "@/features/library";

export default function LibraryPage() {
  const { t } = useApp();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [docs, setDocs] = useState<LibraryDoc[]>([]);
  const [failedFiles, setFailedFiles] = useState<File[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [folderFilter, setFolderFilter] = useState("all");

  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [urlInput, setUrlInput] = useState("");
  const [folderInput, setFolderInput] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchLibrary = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/documents");
      if (!res.ok) throw new Error();
      const data = await res.json();
      setDocs(data.documents || []);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchLibrary();
  }, [fetchLibrary]);

  const handleUploadFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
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
        const res = await fetch("/api/documents", { method: "POST", body: fd });
        const data = (await res.json().catch(() => ({}))) as {
          id?: string;
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || t("uploadFailed"));
        if (list.length === 1 && data.id) router.push("/reader/" + data.id);
      },
      t("uploadFailed")
    );
    setErrorMsg(errors.join(" · ") || null);
    setFailedFiles(failed);
    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    await fetchLibrary();
  };

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setFailedFiles([]);
    setUploading(true);
    setErrorMsg(null);
    try {
      const tags = tagsInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch("/api/documents/import-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: urlInput.trim(),
          folder: folderInput.trim(),
          tags,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        id?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Import failed");
      setUrlInput("");
      await fetchLibrary();
      if (data.id) router.push(`/reader/${data.id}`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Import failed");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!confirm(t("confirmDeleteDoc"))) return;
    const removedDoc = docs.find((d) => d.id === id);
    setErrorMsg(null);
    setDocs((prev) => prev.filter((d) => d.id !== id));
    try {
      const res = await fetch(`/api/documents/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || `HTTP ${res.status}`);
      }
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
  const query = normalizeLibraryText(search);
  const filteredDocs = docs.filter((d) => {
    if (typeFilter !== "all" && d.fileType !== typeFilter) return false;
    if (folderFilter !== "all" && d.folder !== folderFilter) return false;
    if (query) {
      return normalizeLibraryText(
        [d.title, d.author, d.folder, ...d.tags].join(" ")
      ).includes(query);
    }
    return true;
  });

  return (
    <div className="min-h-screen flex flex-col">
      <TopNav />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-7 sm:px-6 space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2.5">
              <BookOpen
                className="h-6 w-6"
                style={{ color: "var(--accent)" }}
              />
              <span>{t("libraryPageTitle")}</span>
              <span
                className="rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                {docs.length}
              </span>
            </h1>
            <p
              className="mt-1 text-sm"
              style={{ color: "var(--text-secondary)" }}
            >
              {t("libraryPageSubtitle")}
            </p>
          </div>
        </div>

        {/* Upload & URL Import Panel */}
        <section
          className="rounded-2xl border p-5 space-y-4"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.md,.markdown,.mdx,.txt,.docx,.epub,.html,.htm,.pptx,.srt,.vtt"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  void handleUploadFiles(e.target.files);
                }
              }}
            />
            <button
              type="button"
              disabled={uploading}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                if (e.dataTransfer.files?.length) {
                  void handleUploadFiles(e.dataTransfer.files);
                }
              }}
              onClick={() => !uploading && fileInputRef.current?.click()}
              className="lg:col-span-7 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors cursor-pointer"
              style={{
                borderColor: dragOver
                  ? "var(--accent)"
                  : "var(--border-strong)",
                backgroundColor: dragOver
                  ? "var(--accent-soft)"
                  : "var(--bg-primary)",
              }}
            >
              {uploading ? (
                <Loader2
                  className="h-7 w-7 animate-spin mb-2"
                  style={{ color: "var(--accent)" }}
                />
              ) : (
                <Upload
                  className="h-7 w-7 mb-2"
                  style={{ color: "var(--accent)" }}
                />
              )}
              <span className="text-sm font-semibold">{t("dropzoneTitle")}</span>
              <span
                className="mt-1 text-xs max-w-md"
                style={{ color: "var(--text-secondary)" }}
              >
                {t("dropzoneSubtitle")}
              </span>
            </button>

            <div className="min-w-0 lg:col-span-5 flex flex-col justify-between gap-3">
              <form onSubmit={handleImportUrl} className="space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold">
                  <Globe
                    className="h-3.5 w-3.5"
                    style={{ color: "var(--accent)" }}
                  />
                  <span>{t("importUrl")}</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder={t("importUrlPlaceholder")}
                    className="min-w-0 flex-1 rounded-lg border px-3 py-2 text-sm outline-none"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <button
                    type="submit"
                    disabled={uploading || !urlInput.trim()}
                    className="rounded-lg px-3.5 py-2 text-xs font-medium shrink-0 cursor-pointer disabled:opacity-50"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-foreground)",
                    }}
                  >
                    {t("importUrlBtn")}
                  </button>
                </div>
              </form>

              <div className="grid grid-cols-2 gap-2">
                <input
                  value={folderInput}
                  onChange={(e) => setFolderInput(e.target.value)}
                  placeholder={t("folderLabel")}
                  className="min-w-0 rounded-lg border px-3 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                <input
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder={t("tagsLabel")}
                  className="min-w-0 rounded-lg border px-3 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              </div>
            </div>
          </div>

          {errorMsg && (
            <div
              className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger)",
              }}
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span className="break-words min-w-0">{errorMsg}</span>
              {failedFiles.length > 0 && (
                <button
                  type="button"
                  className="underline shrink-0"
                  disabled={uploading}
                  onClick={() => void handleUploadFiles(failedFiles)}
                >
                  {t("retryUploads")}
                </button>
              )}
            </div>
          )}
        </section>

        {/* Search & Filters */}
        <section className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t("searchLibrary")}
              className="w-full rounded-xl border pl-9 pr-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="max-w-full rounded-xl border px-3 py-2 text-sm outline-none"
            style={{
              backgroundColor: "var(--bg-elevated)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <option value="all">{t("allTypes")}</option>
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
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value)}
              className="rounded-xl border px-3 py-2 text-sm outline-none"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <option value="all">{t("allFolders")}</option>
              {folders.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          )}
        </section>

        {/* Document Grid */}
        {loading ? (
          <div className="py-16 flex justify-center">
            <Loader2
              className="h-6 w-6 animate-spin"
              style={{ color: "var(--text-muted)" }}
            />
          </div>
        ) : loadFailed ? (
          <div role="alert" className="space-y-2 text-center">
            <p>{t("libraryLoadError")}</p>
            <button
              type="button"
              className="underline"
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
              className="underline"
              onClick={() => {
                setTypeFilter("all");
                setFolderFilter("all");
                setSearch("");
              }}
            >
              {t("libraryClear")}
            </button>
          </div>
        ) : filteredDocs.length === 0 ? (
          <div
            className="rounded-2xl border border-dashed py-16 px-6 text-center space-y-2"
            style={{ borderColor: "var(--border-strong)" }}
          >
            <BookOpen
              className="mx-auto h-10 w-10"
              style={{ color: "var(--text-muted)" }}
            />
            <h2 className="text-base font-semibold">{t("noDocumentsTitle")}</h2>
            <p
              className="text-sm max-w-md mx-auto"
              style={{ color: "var(--text-secondary)" }}
            >
              {t("noDocumentsDesc")}
            </p>
          </div>
        ) : (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredDocs.map((doc) => (
              <DocumentCard
                key={doc.id}
                doc={doc}
                onDelete={(id, e) => void handleDelete(id, e)}
              />
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
