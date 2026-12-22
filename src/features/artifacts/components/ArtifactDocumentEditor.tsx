"use client";

import React, { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Columns2, Download, Eye, FileText } from "lucide-react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import { LazyArtifactCodeEditor as ArtifactCodeEditor } from "./LazyArtifactCodeEditor";
import { translations } from "@/lib/i18n/translations";
import { fieldStyle } from "./ArtifactControls";
import { exportArtifactBinaryApi } from "../api";


interface ArtifactDocumentEditorProps {
  title: string;
  kind: "docx" | "markdown";
  code: string;
  locale: "vi" | "en";
  onChangeCode: (nextCode: string) => void;
  onSaveShortcut?: () => void;
}

const WordEditor = dynamic(() => import("./ArtifactWord").then(m => m.ArtifactWord), {
  ssr: false,
  loading: () => <div role="status" className="mx-auto my-5 h-full w-5/6 animate-pulse rounded-sm bg-[var(--bg-secondary)]"/>,
});

export function ArtifactDocumentEditor(props: ArtifactDocumentEditorProps) {
  return props.kind === "docx" ? <WordEditor {...props}/> : <MarkdownEditor {...props}/>;
}

const MarkdownEditor = React.memo(
  function ArtifactDocumentEditor({
    title,
    kind,
    code,
    locale,
    onChangeCode,
    onSaveShortcut,
  }: ArtifactDocumentEditorProps) {
    const t = translations[locale];
    const preview = useRef<HTMLDivElement>(null);
    const headings = code.match(/^#{1,6}\s+.+$/gm) ?? [];
    const words = code.match(/\S+/g)?.length ?? 0;
    const [failed, setFailed] = useState(false);
    const isVi = locale === "vi";
    const [viewMode, setViewMode] = useState<"preview" | "split">("preview");
    const [exporting, setExporting] = useState<string | null>(null);

    const handleExport = async (format: "docx" | "pdf") => {
      setFailed(false);
      setExporting(format);
      try {
        const blob = await exportArtifactBinaryApi({
          format,
          title,
          fileName: title,
          content: code,
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${title.replace(/\.[^.]+$/, "") || "document"}.${format}`;
        a.click();
        URL.revokeObjectURL(url);
      } catch {
        setFailed(true);
      } finally {
        setExporting(null);
      }
    };

    return (
      <div className="flex h-full flex-col overflow-hidden">
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-1.5 text-xs shrink-0"
          style={{
            backgroundColor: "var(--bg-secondary)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="inline-flex rounded-md border p-0.5" style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-primary)" }}>
            <button
              type="button"
              onClick={() => setViewMode("preview")}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] cursor-pointer"
              style={{
                backgroundColor: viewMode === "preview" ? "var(--accent-soft)" : "transparent",
                color: viewMode === "preview" ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              <Eye className="h-3 w-3" />
              <span>{isVi ? "Đọc" : "Read"}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("split")}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] cursor-pointer"
              style={{
                backgroundColor: viewMode === "split" ? "var(--accent-soft)" : "transparent",
                color: viewMode === "split" ? "var(--accent)" : "var(--text-muted)",
              }}
            >
              <Columns2 className="h-3 w-3" />
              <span>{isVi ? "Song song" : "Split"}</span>
            </button>
          </div>

          {headings.length > 0 && <select value="" aria-label={t.studioOutline} className={fieldStyle + " max-w-40"}
            onChange={e => {
              const node = preview.current?.querySelectorAll("h1,h2,h3,h4,h5,h6")[Number(e.target.value)];
              node?.scrollIntoView({ block: "start", behavior: "smooth" });
            }}>
            <option value="" disabled>{t.studioOutline}</option>
            {headings.map((heading, i) => <option key={i} value={i}>{heading}</option>)}
          </select>}
          <span className="text-[11px] opacity-70">{words} {t.studioWords} · {Math.ceil(words/220)} {t.studioMinutes.toLowerCase()}</span>
          {failed && <span role="alert">{t.studioDownloadError}</span>}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleExport("docx")}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold cursor-pointer disabled:opacity-60"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-foreground)",
              }}
            >
              <FileText className="h-3 w-3" />
              <span>.docx</span>
            </button>
            <button
              type="button"
              disabled={exporting !== null}
              onClick={() => void handleExport("pdf")}
              className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] cursor-pointer disabled:opacity-60"
              style={{
                backgroundColor: "var(--bg-primary)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <Download className="h-3 w-3" />
              <span>.pdf</span>
            </button>
          </div>
        </div>

        <div className="@container flex-1 min-h-0 overflow-hidden">
          {viewMode === "split" ? (
            <div className="grid h-full grid-cols-1 grid-rows-2 @min-[640px]:grid-cols-2 @min-[640px]:grid-rows-1 divide-y @min-[640px]:divide-y-0 @min-[640px]:divide-x" style={{ borderColor: "var(--border-subtle)" }}>
              <div className="h-full min-h-0 overflow-hidden">
                <ArtifactCodeEditor
                  value={code}
                  locale={locale}
                  kind={kind}
                  onChange={onChangeCode}
                  onSaveShortcut={onSaveShortcut}
                />
              </div>
              <div ref={preview} className="h-full min-h-0 overflow-auto p-5">
                <RichMarkdown content={code} className="reader-prose" />
              </div>
            </div>
          ) : (
            <div ref={preview} className="h-full overflow-auto p-5">
              <div className="mx-auto max-w-3xl py-2 @min-[600px]:px-6">
                <RichMarkdown content={code} className="reader-prose" />
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }
);
