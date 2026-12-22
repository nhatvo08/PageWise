"use client";

import React, { useMemo } from "react";
import { Loader2 } from "lucide-react";
import { RichMarkdown } from "@/components/shared/RichMarkdown";
import { buildSandboxedArtifactDoc } from "../sandbox";
import type { VersionedStudioArtifact } from "../schemas";
import { ArtifactDataTreeView } from "./ArtifactDataTreeView";
import { ArtifactDocumentEditor } from "./ArtifactDocumentEditor";
import { ArtifactSlideEditor } from "./ArtifactSlideEditor";
import {
  ArtifactIcsViewer,
  ArtifactImageViewer,
  ArtifactPdfViewer,
  ArtifactZipViewer,
} from "./ArtifactSpecialViewers";
import { ArtifactSpreadsheetEditor } from "./ArtifactSpreadsheetEditor";
import { ArtifactVisualCanvas } from "./ArtifactVisualCanvas";
import { getArtifactViewer } from "./ArtifactViewers";

export type ArtifactViewportPreset = "desktop" | "tablet" | "mobile";

export interface ArtifactPreviewBodyProps {
  artifact: VersionedStudioArtifact;
  code: string;
  locale: "vi" | "en";
  strictCsp: boolean;
  isDark?: boolean;
  viewport?: ArtifactViewportPreset;
  onChangeCode?: (nextCode: string) => void;
  onSaveShortcut?: () => void;
}

export const ArtifactPreviewBody = React.memo(function ArtifactPreviewBody({
  artifact,
  code,
  locale,
  strictCsp,
  isDark = false,
  viewport = "desktop",
  onChangeCode,
  onSaveShortcut,
}: ArtifactPreviewBodyProps) {
  const isVi = locale === "vi";
  const handleEdit = onChangeCode ?? (() => {});

  const srcDoc = useMemo(() => {
    if (
      artifact.kind === "html" ||
      artifact.kind === "svg" ||
      artifact.kind === "react"
    ) {
      if (artifact.isStreaming) return "";
      return buildSandboxedArtifactDoc({
        kind: artifact.kind,
        code,
        artifactId: artifact.id,
        strictCsp,
        isDark,
      });
    }
    return "";
  }, [artifact.id, artifact.isStreaming, artifact.kind, code, isDark, strictCsp]);

  const Viewer = getArtifactViewer(artifact.kind);
  if (artifact.isStreaming) {
    return (
      <div className="flex h-full flex-col overflow-hidden">
        <div
          className="flex items-center gap-2 border-b px-3 py-1.5 text-[11px] shrink-0"
          style={{
            backgroundColor: "var(--accent-soft)",
            borderColor: "var(--border-subtle)",
            color: "var(--accent)",
          }}
        >
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
          <span>
            {isVi
              ? "Đang tạo mã nguồn... Bản xem trước sẽ tự động chạy ngay khi hoàn tất."
              : "Streaming source... Live preview will render automatically once complete."}
          </span>
        </div>
        <pre
          className="flex-1 overflow-auto p-4 text-xs font-mono whitespace-pre-wrap"
          style={{
            backgroundColor: "var(--bg-primary)",
            color: "var(--text-primary)",
          }}
        >
          <code>{code}</code>
        </pre>
      </div>
    );
  }

  if (Viewer) {
    return <Viewer code={code} title={artifact.title} fileUrl={artifact.metadata?.fileUrl}
      locale={locale} onChangeCode={handleEdit}/>;
  }

  if (artifact.kind === "svg" || artifact.kind === "mermaid") {
    return (
      <ArtifactVisualCanvas
        kind={artifact.kind}
        title={artifact.title}
        code={code}
        locale={locale}
        isDark={isDark}
        onChangeCode={handleEdit}
      />
    );
  }

  if (artifact.kind === "html" || artifact.kind === "react") {
    const frameWidth =
      viewport === "mobile"
        ? "375px"
        : viewport === "tablet"
          ? "768px"
          : "100%";

    return (
      <div
        className={`h-full w-full overflow-auto ${
          viewport === "desktop"
            ? ""
            : "flex p-4 bg-neutral-100 dark:bg-neutral-900"
        }`}
      >
        <iframe
          key={`${artifact.id}:${strictCsp ? "strict" : "cdn"}`}
          title={artifact.title}
          sandbox="allow-scripts"
          srcDoc={srcDoc}
          style={{ width: frameWidth }}
          className={`h-full border-0 bg-white ${
            viewport === "desktop"
              ? "w-full"
              : "mx-auto rounded-xl shadow-lg border border-black/10 shrink-0"
          }`}
        />
      </div>
    );
  }

  if (artifact.kind === "xlsx" || artifact.kind === "csv") {
    return (
      <ArtifactSpreadsheetEditor
        delimiter={artifact.codeLang === "tsv" ? "\t" : ","}
        title={artifact.title}
        kind={artifact.kind}
        code={code}
        locale={locale}
        onChangeCode={handleEdit}
      />
    );
  }

  if (artifact.kind === "pptx") {
    return (
      <ArtifactSlideEditor
        title={artifact.title}
        code={code}
        locale={locale}
        onChangeCode={handleEdit}
      />
    );
  }

  if (artifact.kind === "markdown" || artifact.kind === "docx") {
    return (
      <ArtifactDocumentEditor
        title={artifact.title}
        kind={artifact.kind}
        code={code}
        locale={locale}
        onChangeCode={handleEdit}
        onSaveShortcut={onSaveShortcut}
      />
    );
  }

  if (artifact.kind === "pdf") {
    return (
      <ArtifactPdfViewer
        title={artifact.title}
        fileUrl={artifact.metadata?.fileUrl}
        markdownSource={code}
        locale={locale}
      />
    );
  }

  if (artifact.kind === "image") {
    return (
      <ArtifactImageViewer
        title={artifact.title}
        fileUrl={artifact.metadata?.fileUrl}
        locale={locale}
      />
    );
  }

  if (artifact.kind === "ics") {
    return (
      <ArtifactIcsViewer onChangeCode={handleEdit} title={artifact.title} code={code} locale={locale} />
    );
  }

  if (artifact.kind === "zip") {
    return <ArtifactZipViewer code={code} locale={locale} />;
  }

  if (
    artifact.kind === "json" ||
    artifact.kind === "yaml" ||
    artifact.kind === "xml"
  ) {
    return (
      <ArtifactDataTreeView
        onChangeCode={handleEdit}
        kind={artifact.kind}
        code={code}
        locale={locale}
      />
    );
  }

  return (
    <div className="h-full overflow-auto p-3.5">
      <RichMarkdown content={`\`\`\`${artifact.codeLang}\n${code}\n\`\`\``} />
    </div>
  );
});
