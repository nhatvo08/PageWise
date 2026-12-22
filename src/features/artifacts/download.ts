import { exportArtifactBinaryApi } from "./api";
import { artifactExtension } from "./formats";
import type { VersionedStudioArtifact } from "./schemas";

export async function downloadArtifact(active: VersionedStudioArtifact, code: string) {
  const a = document.createElement("a");
  const { kind, title, metadata } = active;
  if (code === active.code && metadata?.fileUrl && !active.revisionId) {
    a.href = metadata.fileUrl;
    a.download = metadata.fileName || title;
    a.click();
    return;
  }
  const ext = artifactExtension(kind, active.codeLang);
  const blob = kind === "xlsx" || kind === "docx" || kind === "pptx"
    ? await exportArtifactBinaryApi({ format: kind, title: title.slice(0,180), content: code })
    : new Blob([code], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const stem = title.replace(/\.[^.]+$/, "").replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 80);
  a.href = url;
  a.download = (stem || "artifact") + "-v" + active.version + "." + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
