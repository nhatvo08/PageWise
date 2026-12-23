import { detectStudioArtifactsInMarkdown } from "./parser";
import { resolveArtifactKind } from "./formats";
import type { StudioArtifact } from "./schemas";
import type { ArtifactMessageLike, GeneratedFilePartLike } from "./hooks/useArtifactStudio";

function collectGeneratedFileArtifacts(
  parts: GeneratedFilePartLike[] | undefined
): StudioArtifact[] {
  if (!parts || parts.length === 0) return [];
  const out: StudioArtifact[] = [];
  for (const part of parts) {
    if (
      (part.type !== "generated-file" && part.type !== "generated_file") ||
      !part.id ||
      !part.fileName
    ) {
      continue;
    }
    const kind = /\.(epub|rtf)$/i.test(part.fileName) && part.previewContent
      ? "markdown" : resolveArtifactKind(part.fileName);
    out.push({
      id: `gen:${part.id}`,
      artifactKey: `${kind}:${part.fileName.toLowerCase()}`,
      title: part.fileName,
      kind,
      codeLang: kind === "markdown" ? "markdown" : /\.tsv$/i.test(part.fileName)
        ? "tsv" : part.language || part.fileName.split(".").pop()?.toLowerCase() || "text",
      code: part.previewContent ?? "",
      source: "ai",
      metadata: {
        fileName: part.fileName,
        storedFileName:
          part.storedFileName || part.url?.split("/").pop() || undefined,
        fileUrl: part.url,
        mimeType: part.mediaType,
        size: part.size,
        origin: "generated_file",
      },
    });
  }
  return out;
}

// Stream updates replace the active message. Weak keys let discarded branches
// and old stream snapshots be collected without retaining a copy of the chat.
export function createMessageArtifactReader(preserveDesignSource = false) {
  const completed = new WeakMap<ArtifactMessageLike, StudioArtifact[]>();
  return (message: ArtifactMessageLike, streaming: boolean) => {
    if (!streaming) {
      const cached = completed.get(message);
      if (cached) return cached;
    }
    const artifacts: StudioArtifact[] = [];
    const replies = message.compareSiblings && message.compareSiblings.length >= 2
      ? message.compareSiblings : [message];
    for (const reply of replies) {
      if (reply.content) {
        artifacts.push(...detectStudioArtifactsInMarkdown(reply.content, {
          idPrefix: reply.id + ":art",
          allowUnclosed: streaming,
          preserveDesignSource,
        }));
      }
      artifacts.push(...collectGeneratedFileArtifacts(reply.parts));
    }
    if (!streaming) completed.set(message, artifacts);
    return artifacts;
  };
}
