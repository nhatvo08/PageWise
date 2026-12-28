"use client";

import { useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { useApp } from "@/components/providers/AppProvider";
import type { SummaryRecord } from "./MindmapPanel";

interface MindmapManualEditorProps {
  summary: SummaryRecord;
  saving: boolean;
  onSave: (patch: { summaryMarkdown: string; mermaidCode: string }) => Promise<void>;
  onCancel: () => void;
}

export function MindmapManualEditor({
  summary,
  saving,
  onSave,
  onCancel,
}: MindmapManualEditorProps) {
  const { t, locale } = useApp();
  const [mermaidCode, setMermaidCode] = useState(summary.mermaidCode);
  const [summaryMarkdown, setSummaryMarkdown] = useState(summary.summaryMarkdown);

  return (
    <div
      className="mx-3.5 my-3 rounded-xl border p-3.5 space-y-3"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--accent)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold">
          {t("mindmapManualEditTitle")}
        </span>
        <button
          type="button"
          onClick={onCancel}
          className="rounded-md p-1 cursor-pointer hover:opacity-75"
          style={{ color: "var(--text-muted)" }}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="space-y-1">
        <label className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
          Mermaid Mindmap
        </label>
        <textarea
          rows={7}
          value={mermaidCode}
          onChange={(e) => setMermaidCode(e.target.value)}
          className="w-full rounded-lg border p-2 font-mono text-[11px] outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
      </div>

      <div className="space-y-1">
        <label className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
          {locale === "vi" ? "Nội dung tóm tắt (Markdown)" : "Summary Content (Markdown)"}
        </label>
        <textarea
          rows={9}
          value={summaryMarkdown}
          onChange={(e) => setSummaryMarkdown(e.target.value)}
          className="w-full rounded-lg border p-2 font-mono text-[11px] outline-none"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        />
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border px-2.5 py-1 text-xs font-medium cursor-pointer"
          style={{
            backgroundColor: "var(--bg-primary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {t("cancel")}
        </button>
        <button
          type="button"
          disabled={saving}
          onClick={() => void onSave({ summaryMarkdown, mermaidCode })}
          className="inline-flex items-center gap-1 rounded-lg px-3 py-1 text-xs font-semibold cursor-pointer disabled:opacity-50"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-foreground)",
          }}
        >
          {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
          <span>{t("save")}</span>
        </button>
      </div>
    </div>
  );
}
