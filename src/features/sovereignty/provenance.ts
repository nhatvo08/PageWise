import {
  isProvenanceOrigin,
  type ProvenanceMetadata,
  type ProvenanceOrigin,
} from "@/core";

const AI_NOTE_SOURCE_TYPES = new Set(["ai_chat", "summary"]);

export function inferNoteProvenanceOrigin(
  provenanceOrigin: string | null | undefined,
  sourceType: string | null | undefined
): ProvenanceOrigin {
  if (isProvenanceOrigin(provenanceOrigin)) {
    // Respect explicit non-default assignments, but upgrade legacy rows created
    // before the column existed when sourceType was AI-generated.
    if (
      provenanceOrigin === "human" &&
      sourceType &&
      AI_NOTE_SOURCE_TYPES.has(sourceType)
    ) {
      return "ai_inferred";
    }
    return provenanceOrigin;
  }
  if (sourceType && AI_NOTE_SOURCE_TYPES.has(sourceType)) {
    return "ai_inferred";
  }
  if (sourceType === "merged_highlights") {
    return "source";
  }
  return "human";
}

export function inferConceptProvenanceOrigin(
  provenanceOrigin: string | null | undefined,
  extractionSource: string | null | undefined
): ProvenanceOrigin {
  if (isProvenanceOrigin(provenanceOrigin)) {
    if (
      provenanceOrigin === "ai_inferred" &&
      (extractionSource === "manual" || extractionSource === "highlight")
    ) {
      return "human";
    }
    return provenanceOrigin;
  }
  if (extractionSource === "manual" || extractionSource === "highlight") {
    return "human";
  }
  return "ai_inferred";
}

export function parseProvenanceJson(
  raw: string | null | undefined,
  fallbackOrigin: ProvenanceOrigin = "human"
): ProvenanceMetadata {
  if (!raw || !raw.trim()) return { origin: fallbackOrigin };
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const origin = isProvenanceOrigin(parsed.origin)
      ? parsed.origin
      : fallbackOrigin;
    return {
      origin,
      ...(typeof parsed.model === "string" ? { model: parsed.model } : {}),
      ...(typeof parsed.providerName === "string"
        ? { providerName: parsed.providerName }
        : {}),
      ...(typeof parsed.taskId === "string" ? { taskId: parsed.taskId } : {}),
      ...(typeof parsed.sourceRef === "string"
        ? { sourceRef: parsed.sourceRef }
        : {}),
      ...(typeof parsed.createdAt === "number"
        ? { createdAt: parsed.createdAt }
        : {}),
      ...(typeof parsed.verifiedAt === "number"
        ? { verifiedAt: parsed.verifiedAt }
        : {}),
      ...(typeof parsed.verifiedNote === "string"
        ? { verifiedNote: parsed.verifiedNote }
        : {}),
    };
  } catch {
    return { origin: fallbackOrigin };
  }
}

export function buildVerifiedProvenanceJson(
  existingJson: string | null | undefined,
  verifiedNote?: string,
  now = Date.now()
): string {
  const current = parseProvenanceJson(existingJson, "ai_inferred");
  const next: ProvenanceMetadata = {
    ...current,
    origin: "ai_verified_by_human",
    verifiedAt: now,
    ...(verifiedNote ? { verifiedNote: verifiedNote.trim().slice(0, 400) } : {}),
  };
  return JSON.stringify(next);
}
