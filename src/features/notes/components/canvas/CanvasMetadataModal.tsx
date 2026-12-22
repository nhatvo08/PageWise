"use client";

import { useEffect, useState } from "react";
import { Database, Link2, Plus, Tag, Trash2, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { JsonCanvasNode } from "@/contracts";

interface CanvasMetadataModalProps {
  open: boolean;
  node: JsonCanvasNode | null;
  pages: Array<{ id: string; title: string }>;
  notes?: Array<{ id: string; title: string }>;
  onSave: (
    nodeId: string,
    patch: Partial<
      Pick<JsonCanvasNode, "pwData" | "pwTags" | "pwLinkPageId" | "pwLinkNoteId">
    >
  ) => void;
  onClose: () => void;
}

export function CanvasMetadataModal({
  open,
  node,
  pages,
  notes = [],
  onSave,
  onClose,
}: CanvasMetadataModalProps) {
  const { locale } = useApp();
  const [rows, setRows] = useState<Array<{ key: string; value: string }>>([]);
  const [tagsText, setTagsText] = useState("");
  const [linkPageId, setLinkPageId] = useState("");
  const [linkNoteId, setLinkNoteId] = useState("");

  useEffect(() => {
    if (!open || !node) return;
    const entries = Object.entries(node.pwData ?? {}).map(([key, value]) => ({
      key,
      value,
    }));
    setRows(entries.length > 0 ? entries : [{ key: "owner", value: "" }]);
    setTagsText((node.pwTags ?? []).join(", "));
    setLinkPageId(node.pwLinkPageId ?? "");
    setLinkNoteId(node.pwLinkNoteId ?? "");
  }, [open, node]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !node) return null;

  const handleApply = () => {
    const pwData: Record<string, string> = {};
    for (const r of rows) {
      const k = r.key.trim();
      if (k) pwData[k] = r.value;
    }
    const pwTags = Array.from(
      new Set(
        tagsText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean)
      )
    );
    onSave(node.id, {
      pwData: Object.keys(pwData).length > 0 ? pwData : undefined,
      pwTags: pwTags.length > 0 ? pwTags : undefined,
      pwLinkPageId: linkPageId || undefined,
      pwLinkNoteId: linkNoteId || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal,80)] flex items-center justify-center bg-black/45 p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-2xl border shadow-2xl"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-subtle)",
        }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between border-b px-4 py-3"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 text-xs font-bold">
            <Database className="h-4 w-4" style={{ color: "var(--accent)" }} />
            <span>
              {locale === "vi"
                ? "Dữ liệu tùy chỉnh, Tags & Liên kết trang (Ctrl+M)"
                : "Edit Data, Tags & Page Link (Ctrl+M)"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          {/* Tags */}
          <div className="space-y-1">
            <label className="flex items-center gap-1 text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
              <Tag className="h-3 w-3" />
              <span>{locale === "vi" ? "Tags (ngăn cách dấu phẩy)" : "Tags (comma separated)"}</span>
            </label>
            <input
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="frontend, database, v2"
              className="w-full rounded-lg border px-2.5 py-1.5 outline-none focus:border-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            />
          </div>

          {/* Cross-Page Link */}
          <div className="space-y-1">
            <label className="flex items-center gap-1 text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
              <Link2 className="h-3 w-3" />
              <span>{locale === "vi" ? "Liên kết chuyển trang nội bộ" : "Jump to Canvas Page"}</span>
            </label>
            <select
              value={linkPageId}
              onChange={(e) => setLinkPageId(e.target.value)}
              className="w-full rounded-lg border px-2.5 py-1.5 outline-none"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <option value="">
                {locale === "vi" ? "— Không gắn liên kết —" : "— No page link —"}
              </option>
              {pages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>

          {/* Linked Vault Note */}
          {notes.length > 0 && (
            <div className="space-y-1">
              <label className="flex items-center gap-1 text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
                <Link2 className="h-3 w-3" />
                <span>{locale === "vi" ? "Liên kết ghi chú Vault" : "Link to Vault Note"}</span>
              </label>
              <select
                value={linkNoteId}
                onChange={(e) => setLinkNoteId(e.target.value)}
                className="w-full rounded-lg border px-2.5 py-1.5 outline-none"
                style={{
                  backgroundColor: "var(--bg-primary)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <option value="">
                  {locale === "vi" ? "— Không gắn ghi chú —" : "— No note link —"}
                </option>
                {notes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title || "Untitled Note"}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Key-Value Metadata */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-bold uppercase" style={{ color: "var(--text-muted)" }}>
                {locale === "vi" ? "Thuộc tính động (%key%)" : "Custom Properties (%key%)"}
              </label>
              <button
                type="button"
                onClick={() => setRows((r) => [...r, { key: "", value: "" }])}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
                style={{ color: "var(--accent)" }}
              >
                <Plus className="h-3 w-3" />
                <span>{locale === "vi" ? "Thêm dòng" : "Add Property"}</span>
              </button>
            </div>
            <div className="max-h-44 overflow-y-auto space-y-1.5">
              {rows.map((r, i) => (
                <div key={i} className="flex items-center gap-1.5">
                  <input
                    value={r.key}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((x, idx) =>
                          idx === i ? { ...x, key: e.target.value } : x
                        )
                      )
                    }
                    placeholder="key"
                    className="w-36 rounded-lg border px-2 py-1 font-mono text-[11px] outline-none"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <input
                    value={r.value}
                    onChange={(e) =>
                      setRows((prev) =>
                        prev.map((x, idx) =>
                          idx === i ? { ...x, value: e.target.value } : x
                        )
                      )
                    }
                    placeholder="value"
                    className="flex-1 rounded-lg border px-2 py-1 text-[11px] outline-none"
                    style={{
                      backgroundColor: "var(--bg-primary)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setRows((prev) => prev.filter((_, idx) => idx !== i))}
                    className="rounded p-1 hover:bg-[var(--bg-hover)] cursor-pointer"
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <p className="text-[10px]" style={{ color: "var(--text-muted)" }}>
              {locale === "vi"
                ? "Mẹo: Dùng %key%, %page%, %date%, %tags% bên trong văn bản hình khối để tự động điền giá trị."
                : "Tip: Use %key%, %page%, %date%, %tags% inside shape labels for dynamic substitution."}
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border px-3 py-1.5 font-medium hover:bg-[var(--bg-hover)] cursor-pointer"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {locale === "vi" ? "Hủy" : "Cancel"}
            </button>
            <button
              type="button"
              onClick={handleApply}
              className="rounded-xl px-4 py-1.5 font-semibold text-white cursor-pointer"
              style={{ backgroundColor: "var(--accent)" }}
            >
              {locale === "vi" ? "Áp dụng" : "Apply"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
