"use client";

import { extractYouTubeVideoId } from "@/lib/adapters/youtube-url";
import {
  uploadDocument, useVideoImport, importUrlSchema, type VideoOptions, type UrlRenderMode,
} from "@/features/library";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { FileText, Globe, Library, Loader2, Upload, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { attachCourseSourceApi, setCourseDocumentsApi } from "../api";
import type { CourseDetail, CourseDocRole } from "../schemas";
import { SourceTabs } from "./SourceTabs";

export interface LibraryDocOption {
  id: string;
  title: string;
  fileType: string;
  totalUnits: number;
}

export type SourceTab = "library" | "upload" | "url" | "text";

interface AddSourceModalProps {
  open: boolean;
  course: CourseDetail;
  onClose: () => void;
  onUpdated: (next: CourseDetail, newlyAddedDocIds?: string[]) => void;
}

async function fetchLibraryDocOptions(signal: AbortSignal): Promise<LibraryDocOption[]> {
  const res = await fetch("/api/documents", { signal });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(
      (errData as { error?: string }).error || "Failed to load library documents"
    );
  }
  const data = await res.json();
  return (data.documents || []) as LibraryDocOption[];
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

    const controller = new AbortController();
    setLoadingLib(true);
    fetchLibraryDocOptions(controller.signal)
      .then((docs) => {
        if (!controller.signal.aborted) setLibraryDocs(docs);
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setErrorMsg(
            err instanceof Error ? err.message : "Failed to load library documents"
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingLib(false);
      });
    return () => {
      controller.abort();
    };
  }, [open, course.id, course.documents]);

  const filtered = useMemo(() => {
    if (!open || tab !== "library") return [];
    const query = filter.trim().toLowerCase();
    if (!query) return libraryDocs;
    return libraryDocs.filter((doc) => doc.title.toLowerCase().includes(query));
  }, [open, tab, filter, libraryDocs]);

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
        url: trimmed,
        renderMode,
        ...(videoId ? { videoMode: "auto", ...video, pastedText: transcript?.trim() ? transcript : undefined } : {}),
      });
      if (!input.success) {
        throw new Error(
          t(input.error.issues[0]?.path[0] === "pastedText" ? "importUrlPasteLimit" : "importUrlInvalid")
        );
      }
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
        <AddSourceModalHeader title={t("nbAddSources")} courseTitle={course.title} busy={busy} onClose={onClose} />
        <AddSourceModalTabBar
          tab={tab}
          busy={busy}
          t={t}
          onSelect={(nextTab) => {
            setTab(nextTab);
            setErrorMsg(null);
          }}
        />
        {errorMsg && (
          <div
            className="mx-4 mt-3 rounded-xl px-3 py-2 text-xs"
            style={{ backgroundColor: "var(--danger-soft)", color: "var(--danger)" }}
          >
            {errorMsg}
          </div>
        )}
        <SourceTabs {...{
          tab, filter, setFilter, locale, loadingLib, filtered, selectedMap, toggleDoc,
          setSelectedMap, role, setRole, busy, fileInputRef, handleUploadFiles,
          handleImportUrl, urlInput, videoId, setVideo, setErrorMsg, setUrlInput, t, video,
          transcript, setTranscript, renderMode, setRenderMode, videoImport, handlePasteText,
          textTitle, setTextTitle, textBody, setTextBody,
        }} />
        {tab === "library" && (
          <AddSourceLibraryFooter
            selectedCount={selectedMap.size}
            busy={busy}
            t={t}
            onClose={onClose}
            onSave={() => void handleSaveLibrary()}
          />
        )}
      </div>
    </div>
  );
}

function AddSourceModalHeader({
  title,
  courseTitle,
  busy,
  onClose,
}: {
  title: string;
  courseTitle: string;
  busy: boolean;
  onClose: () => void;
}) {
  return (
    <div
      className="flex items-center justify-between border-b px-4 py-3"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <div>
        <h2 className="text-sm font-bold">{title}</h2>
        <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          {courseTitle}
        </p>
      </div>
      <button type="button" disabled={busy} onClick={onClose} className="rounded-lg p-1 cursor-pointer">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

function AddSourceModalTabBar({
  tab,
  busy,
  t,
  onSelect,
}: {
  tab: SourceTab;
  busy: boolean;
  t: ReturnType<typeof useApp>["t"];
  onSelect: (nextTab: SourceTab) => void;
}) {
  const tabs = [
    { id: "library" as const, label: t("nbSourceTabLibrary"), icon: Library },
    { id: "upload" as const, label: t("nbSourceTabUpload"), icon: Upload },
    { id: "url" as const, label: t("nbSourceTabUrl"), icon: Globe },
    { id: "text" as const, label: t("nbSourceTabText"), icon: FileText },
  ] as const;

  return (
    <div
      className="grid grid-cols-4 gap-1 border-b px-4 py-2 text-xs"
      style={{ backgroundColor: "var(--bg-secondary)", borderColor: "var(--border-subtle)" }}
    >
      {tabs.map((item) => {
        const Icon = item.icon;
        const active = tab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            disabled={busy}
            onClick={() => onSelect(item.id)}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 font-semibold cursor-pointer"
            style={{
              backgroundColor: active ? "var(--bg-elevated)" : "transparent",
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
  );
}

function AddSourceLibraryFooter({
  selectedCount,
  busy,
  t,
  onClose,
  onSave,
}: {
  selectedCount: number;
  busy: boolean;
  t: ReturnType<typeof useApp>["t"];
  onClose: () => void;
  onSave: () => void;
}) {
  return (
    <div
      className="flex items-center justify-between border-t px-4 py-3 text-xs"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      <span style={{ color: "var(--text-muted)" }}>
        {selectedCount} {t("nbSourcesSelected")}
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
          onClick={onSave}
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 font-semibold cursor-pointer disabled:opacity-50"
          style={{ backgroundColor: "var(--accent)", color: "var(--accent-foreground)" }}
        >
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          <span>{t("save")}</span>
        </button>
      </div>
    </div>
  );
}
