"use client";

import React, { useEffect, useState } from "react";
import { Check, Loader2, Search, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import { setCourseDocumentsApi } from "../api";
import type { CourseDetail, CourseDocRole } from "../schemas";

interface LibraryDocOption {
  id: string;
  title: string;
  fileType: string;
  totalUnits: number;
}

interface CourseDocumentsModalProps {
  open: boolean;
  course: CourseDetail;
  onClose: () => void;
  onUpdated: (next: CourseDetail) => void;
}

export function CourseDocumentsModal({
  open,
  course,
  onClose,
  onUpdated,
}: CourseDocumentsModalProps) {
  const { locale, t } = useApp();
  const [libraryDocs, setLibraryDocs] = useState<LibraryDocOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const [selectedMap, setSelectedMap] = useState<Map<string, CourseDocRole>>(
    () => new Map()
  );

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    const init = new Map<string, CourseDocRole>();
    for (const d of course.documents) {
      init.set(d.id, d.role);
    }
    setSelectedMap(init);
    setFilter("");

    let cancelled = false;
    setLoading(true);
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
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, course]);

  if (!open) return null;

  const filtered = libraryDocs.filter((d) =>
    d.title.toLowerCase().includes(filter.trim().toLowerCase())
  );

  const toggleDoc = (id: string) => {
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (next.has(id)) next.delete(id);
      else next.set(id, "core");
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      const payload = Array.from(selectedMap.entries()).map(
        ([documentId, role], idx) => ({
          documentId,
          role,
          sortOrder: idx,
        })
      );
      const res = await setCourseDocumentsApi(course.id, payload);
      onUpdated(res.course);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to save course documents"
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(15, 23, 42, 0.55)" }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
        }}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <h2 className="text-sm font-bold">
            {locale === "vi"
              ? `Chọn tài liệu cho môn "${course.title}"`
              : `Manage Documents in "${course.title}"`}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 flex-1 overflow-y-auto">
          {errorMsg && (
            <div
              className="rounded-xl px-3 py-2 text-xs"
              style={{
                backgroundColor: "var(--danger-soft)",
                color: "var(--danger)",
              }}
            >
              {errorMsg}
            </div>
          )}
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
                locale === "vi" ? "Lọc tài liệu..." : "Filter library..."
              }
              className="flex-1 bg-transparent outline-none"
            />
          </div>

          {loading ? (
            <div className="py-10 flex justify-center">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-xs" style={{ color: "var(--text-muted)" }}>
              {locale === "vi"
                ? "Không có tài liệu nào trong thư viện."
                : "No documents found in library."}
            </p>
          ) : (
            <div className="space-y-1.5">
              {filtered.map((doc) => {
                const role = selectedMap.get(doc.id);
                const checked = role !== undefined;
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
                        value={role}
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
        </div>

        <div
          className="flex items-center justify-between border-t px-4 py-3 text-xs"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <span style={{ color: "var(--text-muted)" }}>
            {selectedMap.size}{" "}
            {locale === "vi" ? "tài liệu đã chọn" : "selected"}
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
              disabled={saving}
              onClick={() => void handleSave()}
              className="inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 font-semibold cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{t("save")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
