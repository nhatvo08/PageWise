"use client";

import { useEffect, useState, useCallback, useRef } from "react";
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
  LibraryStatsBar,
  type LibraryDoc,
  type LibraryStats,
} from "@/features/library";

export default function LibraryPage() {
  const { t } = useApp();
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [docs, setDocs] = useState<LibraryDoc[]>([]);
  const [stats, setStats] = useState<LibraryStats | null>(null);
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
      if (res.ok) {
        const data = await res.json();
        setDocs(data.documents || []);
        setStats(data.stats || null);
      }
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
    let lastCreatedId: string | null = null;
    try {
      for (const file of list) {
        const fd = new FormData();
        fd.append("file", file);
        if (folderInput.trim()) fd.append("folder", folderInput.trim());
        if (tagsInput.trim()) fd.append("tags", tagsInput.trim());
        const res = await fetch("/api/documents", { method: "POST", body: fd });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `Failed to upload ${file.name}`);
        }
        lastCreatedId = data.id;
      }
      await fetchLibrary();
      if (list.length === 1 && lastCreatedId) {
        router.push(`/reader/${lastCreatedId}`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!urlInput.trim()) return;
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
      const data = await res.json();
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
    setDocs((prev) => prev.filter((d) => d.id !== id));
    setStats((prev) =>
      prev
        ? { ...prev, totalDocuments: Math.max(0, prev.totalDocuments - 1) }
        : prev
    );
    await fetch(`/api/documents/${id}`, { method: "DELETE" });
  };

  const folders = Array.from(
    new Set(docs.map((d) => d.folder).filter(Boolean))
  );
  const filteredDocs = docs.filter((d) => {
    if (typeFilter !== "all" && d.fileType !== typeFilter) return false;
    if (folderFilter !== "all" && d.folder !== folderFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay =
        `${d.title} ${d.author} ${d.folder} ${d.tags.join(" ")}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="min-h-screen flex flex-col">
      <TopNav />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-7 sm:px-6 space-y-7">
        {stats && <LibraryStatsBar stats={stats} />}

        {/* Upload & URL Import Panel */}
        <section
          className="rounded-2xl border p-5 space-y-4"
          style={{
            backgroundColor: "var(--bg-elevated)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div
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
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.md,.markdown,.mdx,.txt,.docx,.epub,.html,.htm,.pptx"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleUploadFiles(e.target.files);
                  }
                }}
              />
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
              <p className="text-sm font-semibold">{t("dropzoneTitle")}</p>
              <p
                className="mt-1 text-xs max-w-md"
                style={{ color: "var(--text-secondary)" }}
              >
                {t("dropzoneSubtitle")}
              </p>
            </div>

            <div className="lg:col-span-5 flex flex-col justify-between gap-3">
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
                    className="flex-1 rounded-lg border px-3 py-2 text-sm outline-none"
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
                  className="rounded-lg border px-3 py-1.5 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                <input
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  placeholder={t("tagsLabel")}
                  className="rounded-lg border px-3 py-1.5 text-xs outline-none"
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
              <span>{errorMsg}</span>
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
            className="rounded-xl border px-3 py-2 text-sm outline-none"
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
