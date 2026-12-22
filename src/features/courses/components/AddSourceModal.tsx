"use client";

import { extractYouTubeVideoId } from "@/lib/adapters/youtube-url";
import { uploadDocument, UrlRenderSelect, useVideoImport, VideoImportProgress, importUrlSchema, VideoImportFields, type VideoOptions, type UrlRenderMode } from "@/features/library";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  FileText,
  Globe,
  Library,
  Loader2,
  Search,
  Upload,
  X,
} from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { attachCourseSourceApi, setCourseDocumentsApi } from "../api";
import type { CourseDetail, CourseDocRole } from "../schemas";

interface LibraryDocOption {
  id: string;
  title: string;
  fileType: string;
  totalUnits: number;
}

type SourceTab = "library" | "upload" | "url" | "text";

interface AddSourceModalProps {
  open: boolean;
  course: CourseDetail;
  onClose: () => void;
  onUpdated: (next: CourseDetail, newlyAddedDocIds?: string[]) => void;
}

export function AddSourceModal({
  open,
  course,
  onClose,
  onUpdated,
}: AddSourceModalProps) {
  const { locale, t } = useApp();
  const [tab, setTab] = useState<SourceTab>("library");
  const [libraryDocs, setLibraryDocs] = useState<LibraryDocOption[]>([]);
  const [loadingLib, setLoadingLib] = useState(false);
  const [filter, setFilter] = useState("");
  const [selectedMap, setSelectedMap] = useState<Map<string, CourseDocRole>>(
    () => new Map()
  );

  // Upload / URL / Text states
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [role, setRole] = useState<CourseDocRole>("core");
  const [urlInput, setUrlInput] = useState("");
  const [renderMode, setRenderMode] = useState<UrlRenderMode>("auto");
  const videoImport = useVideoImport();
  const [video, setVideo] = useState<VideoOptions>({});
  const [transcript, setTranscript] = useState<string | null>(null);
  const videoId = extractYouTubeVideoId(urlInput);
  const [textTitle, setTextTitle] = useState("");
  const [textBody, setTextBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setFilter("");
    const init = new Map<string, CourseDocRole>();
    for (const d of course.documents) {
      init.set(d.id, d.role);
    }
    setSelectedMap(init);

    let cancelled = false;
    setLoadingLib(true);
    fetch("/api/documents")
      .then(async (r) => {
        if (!r.ok) {
          const errData = await r.json().catch(() => ({}));
          throw new Error(
            (errData as { error?: string }).error ||
              "Failed to load library documents"
          );
        }
        return r.json();
      })
      .then((data) => {
        if (!cancelled) {
          setLibraryDocs((data.documents || []) as LibraryDocOption[]);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Failed to load library documents"
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingLib(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, course]);

  if (!open) return null;

  const toggleDoc = (id: string) => {
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (next.has(id)) next.delete(id);
      else next.set(id, "core");
      return next;
    });
  };

  const handleSaveLibrary = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const payload = Array.from(selectedMap.entries()).map(
        ([documentId, docRole], idx) => ({
          documentId,
          role: docRole,
          sortOrder: idx,
        })
      );
      const res = await setCourseDocumentsApi(course.id, payload);
      onUpdated(res.course);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to save sources");
    } finally {
      setBusy(false);
    }
  };

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0 || busy) return;
    setBusy(true);
    setErrorMsg(null);
    let latestCourse: CourseDetail = course;
    const addedDocIds: string[] = [];
    try {
      for (const file of Array.from(files)) {
        const fd = new FormData();
        fd.append("file", file);
        const upRes = await uploadDocument(fd);
        const upData = await upRes.json().catch(() => ({}));
        if (!upRes.ok || !upData.id) {
          throw new Error(upData.error || `Failed to upload ${file.name}`);
        }
        const attached = await attachCourseSourceApi(course.id, {
          type: "document",
          documentId: upData.id,
          role,
        });
        latestCourse = attached.course;
        addedDocIds.push(attached.documentId);
      }
      onUpdated(latestCourse, addedDocIds);
      onClose();
    } catch (err) {
      if (addedDocIds.length > 0) {
        onUpdated(latestCourse, addedDocIds);
      }
      setErrorMsg(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const input = importUrlSchema.safeParse({
        url: trimmed, renderMode, ...(videoId ? { videoMode: "auto", ...video, pastedText: transcript ?? undefined } : {}),
      });
      if (!input.success) throw new Error(t(input.error.issues[0]?.path[0] === "pastedText" ? "importUrlPasteLimit" : "importUrlInvalid"));
      const data = await videoImport.run(input.data);
      const attached = await attachCourseSourceApi(course.id, {
        type: "document",
        documentId: data.id,
        role,
      });
      setUrlInput("");
      setVideo({});
      setTranscript(null);
      onUpdated(attached.course, [attached.documentId]);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Import failed");
    } finally {
      setBusy(false);
    }
  };

  const handlePasteText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!textTitle.trim() || textBody.trim().length < 10 || busy) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await attachCourseSourceApi(course.id, {
        type: "text",
        title: textTitle.trim(),
        content: textBody.trim(),
        role,
      });
      setTextTitle("");
      setTextBody("");
      onUpdated(res.course, [res.documentId]);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to add text");
    } finally {
      setBusy(false);
    }
  };

  const filtered = libraryDocs.filter((d) =>
    d.title.toLowerCase().includes(filter.trim().toLowerCase())
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.58)" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        className="flex max-h-[86vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div>
            <h2 className="text-sm font-bold">{t("nbAddSources")}</h2>
            <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              {course.title}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="rounded-lg p-1 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Source Type Tabs */}
        <div
          className="grid grid-cols-4 gap-1 border-b px-4 py-2 text-xs"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {(
            [
              { id: "library" as const, label: t("nbSourceTabLibrary"), icon: Library },
              { id: "upload" as const, label: t("nbSourceTabUpload"), icon: Upload },
              { id: "url" as const, label: t("nbSourceTabUrl"), icon: Globe },
              { id: "text" as const, label: t("nbSourceTabText"), icon: FileText },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={busy}
                onClick={() => {
                  setTab(item.id);
                  setErrorMsg(null);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 font-semibold cursor-pointer"
                style={{
                  backgroundColor: active
                    ? "var(--bg-elevated)"
                    : "transparent",
                  color: active ? "var(--accent)" : "var(--text-secondary)",
                  boxShadow: active ? "0 1px 2px rgba(0,0,0,0.06)" : undefined,
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </div>

        {errorMsg && (
          <div
            className="mx-4 mt-3 rounded-xl px-3 py-2 text-xs"
            style={{
              backgroundColor: "var(--danger-soft)",
              color: "var(--danger)",
            }}
          >
            {errorMsg}
          </div>
        )}

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {tab === "library" && (
            <>
              <div
                className="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <Search className="h-3.5 w-3.5" style={{ color: "var(--text-muted)" }} />
                <input
                  value={filter}
                  onChange={(e) => setFilter(e.target.value)}
                  placeholder={
                    locale === "vi" ? "Tìm tài liệu trong thư viện..." : "Filter library..."
                  }
                  className="flex-1 bg-transparent outline-none"
                />
              </div>

              {loadingLib ? (
                <div className="py-10 flex justify-center">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              ) : filtered.length === 0 ? (
                <p
                  className="py-8 text-center text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  {locale === "vi"
                    ? "Chưa có tài liệu nào trong thư viện. Hãy thử tab Tải file, Web/YouTube hoặc Dán văn bản."
                    : "No library documents found. Try Upload File, Web/YouTube, or Paste Text."}
                </p>
              ) : (
                <div className="space-y-1.5">
                  {filtered.map((doc) => {
                    const docRole = selectedMap.get(doc.id);
                    const checked = docRole !== undefined;
                    return (
                      <div
                        key={doc.id}
                        className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs"
                        style={{
                          backgroundColor: checked
                            ? "var(--accent-soft)"
                            : "var(--bg-primary)",
                          borderColor: checked
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => toggleDoc(doc.id)}
                          className="flex flex-1 items-center gap-2 text-left min-w-0 cursor-pointer"
                        >
                          <span
                            className="flex h-4 w-4 shrink-0 items-center justify-center rounded border"
                            style={{
                              backgroundColor: checked
                                ? "var(--accent)"
                                : "transparent",
                              borderColor: checked
                                ? "var(--accent)"
                                : "var(--border-strong)",
                              color: "#ffffff",
                            }}
                          >
                            {checked && <Check className="h-3 w-3" />}
                          </span>
                          <span className="truncate font-medium">{doc.title}</span>
                          <span
                            className="rounded px-1.5 py-0.5 text-[10px] uppercase shrink-0"
                            style={{
                              backgroundColor: "var(--bg-secondary)",
                              color: "var(--text-muted)",
                            }}
                          >
                            {doc.fileType}
                          </span>
                        </button>

                        {checked && (
                          <select
                            value={docRole}
                            onChange={(e) =>
                              setSelectedMap((prev) => {
                                const next = new Map(prev);
                                next.set(doc.id, e.target.value as CourseDocRole);
                                return next;
                              })
                            }
                            className="rounded-lg border px-2 py-1 text-[11px] outline-none"
                            style={{
                              backgroundColor: "var(--bg-elevated)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            <option value="core">Core</option>
                            <option value="slides">Slides</option>
                            <option value="paper">Paper</option>
                            <option value="reference">Reference</option>
                          </select>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {tab === "upload" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span style={{ color: "var(--text-secondary)" }}>
                  {locale === "vi" ? "Vai trò nguồn:" : "Source role:"}
                </span>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as CourseDocRole)}
                  className="rounded-lg border px-2.5 py-1 text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <option value="core">Core (Giáo trình chính)</option>
                  <option value="slides">Slides (Bài giảng)</option>
                  <option value="paper">Paper (Nghiên cứu)</option>
                  <option value="reference">Reference (Tham khảo)</option>
                </select>
              </div>

              <label
                className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed py-12 px-4 text-center cursor-pointer transition-opacity hover:opacity-85"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-strong)",
                }}
              >
                {busy ? (
                  <Loader2 className="h-7 w-7 animate-spin" style={{ color: "var(--accent)" }} />
                ) : (
                  <Upload className="h-7 w-7" style={{ color: "var(--accent)" }} />
                )}
                <div className="text-xs font-semibold">
                  {busy
                    ? locale === "vi"
                      ? "Đang tải lên và phân tích tài liệu..."
                      : "Uploading and indexing documents..."
                    : locale === "vi"
                      ? "Chọn file từ máy (PDF, PPTX, DOCX, EPUB, MD, TXT, HTML)"
                      : "Choose files from your computer (PDF, PPTX, DOCX, EPUB, MD, TXT, HTML)"}
                </div>
                <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  {locale === "vi"
                    ? "Tài liệu sẽ tự động lưu vào Thư viện và gắn ngay vào Notebook môn học này."
                    : "Files are saved to your Library and immediately attached to this Notebook."}
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  disabled={busy}
                  accept=".pdf,.md,.txt,.docx,.epub,.html,.htm,.pptx"
                  className="hidden"
                  onChange={(e) => void handleUploadFiles(e.target.files)}
                />
              </label>
            </div>
          )}

          {tab === "url" && (
            <form onSubmit={handleImportUrl} className="space-y-3 text-xs">
              <p style={{ color: "var(--text-secondary)" }}>
                {locale === "vi"
                  ? "Dán link bài báo/blog (HTTP/HTTPS) hoặc link video YouTube để tự động trích xuất nội dung & transcript vào môn học."
                  : "Paste any web article URL or YouTube video link to extract its content or transcript directly into this Notebook."}
              </p>
              <input
                required
                type="text"
                inputMode="url"
                disabled={busy}
                value={urlInput}
                onChange={e => {
                  if (videoId !== extractYouTubeVideoId(e.target.value)) setVideo({});
                  setErrorMsg(null);
                  setUrlInput(e.target.value);
                }}
                placeholder={t("importUrlPlaceholder")}
                className="w-full rounded-xl border px-3 py-2.5 outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              />
              {videoId ? (
                <VideoImportFields key={videoId} value={video} onChange={setVideo} busy={busy}
                  text={transcript} onText={value => { setErrorMsg(null); setTranscript(value); }} />
              ) : <UrlRenderSelect value={renderMode} onChange={setRenderMode} disabled={busy} />}
              <VideoImportProgress progress={videoImport.progress} cancel={videoImport.cancel} />
              <div className="grid gap-2">
                <select
                  disabled={busy}
                  value={role}
                  onChange={(e) => setRole(e.target.value as CourseDocRole)}
                  className="rounded-xl border px-3 py-2 outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <option value="reference">Reference</option>
                  <option value="core">Core</option>
                  <option value="slides">Slides</option>
                  <option value="paper">Paper</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={busy || !urlInput.trim() || (!!videoId && transcript !== null && !transcript.trim())}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-semibold cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {locale === "vi" ? "Nhập & gắn vào Môn học" : "Import & Attach"}
                </span>
              </button>
            </form>
          )}

          {tab === "text" && (
            <form onSubmit={handlePasteText} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  required
                  value={textTitle}
                  onChange={(e) => setTextTitle(e.target.value)}
                  placeholder={
                    locale === "vi"
                      ? "Tiêu đề nguồn (VD: Ghi chép buổi 4)..."
                      : "Source title (e.g. Week 4 Lecture Notes)..."
                  }
                  className="sm:col-span-2 rounded-xl border px-3 py-2 outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as CourseDocRole)}
                  className="rounded-xl border px-3 py-2 outline-none"
                  style={{
                    backgroundColor: "var(--bg-primary)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <option value="reference">Reference</option>
                  <option value="core">Core</option>
                  <option value="slides">Slides</option>
                  <option value="paper">Paper</option>
                </select>
              </div>
              <textarea
                required
                rows={8}
                value={textBody}
                onChange={(e) => setTextBody(e.target.value)}
                placeholder={
                  locale === "vi"
                    ? "Dán nội dung bài giảng, syllabus, công thức hoặc ghi chú thô vào đây (hỗ trợ Markdown)..."
                    : "Paste lecture notes, syllabus, excerpts, or raw Markdown text here..."
                }
                className="w-full rounded-xl border p-3 outline-none font-mono text-[12px]"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              />
              <button
                type="submit"
                disabled={busy || !textTitle.trim() || textBody.trim().length < 10}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 font-semibold cursor-pointer disabled:opacity-40"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>
                  {locale === "vi" ? "Tạo nguồn & lập chỉ mục" : "Create & Index Source"}
                </span>
              </button>
            </form>
          )}
        </div>

        {/* Footer for Library Tab */}
        {tab === "library" && (
          <div
            className="flex items-center justify-between border-t px-4 py-3 text-xs"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <span style={{ color: "var(--text-muted)" }}>
              {selectedMap.size} {t("nbSourcesSelected")}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border px-3.5 py-1.5 cursor-pointer"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                {t("cancel")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveLibrary()}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-foreground)",
                }}
              >
                {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{t("save")}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
