"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  createArtifactRevisionApi,
  fetchArtifactRevisionsApi,
  inspectStoredArtifactApi,
} from "../api";
import {
  buildVersionedStudioArtifacts,
  detectStudioArtifactsInMarkdown,
} from "../parser";
import { createDraftStore } from "./useArtifactDrafts";
import { resolveArtifactKind } from "../formats";
import type { ArtifactSeed } from "../templates";
import type {
  ArtifactRevisionItem,
  StudioArtifact,
  VersionedStudioArtifact,
} from "../schemas";

export interface GeneratedFilePartLike {
  type: string;
  id?: string;
  fileName?: string;
  storedFileName?: string;
  url?: string;
  size?: number;
  mediaType?: string;
  previewContent?: string;
  language?: string;
}

export interface ArtifactMessageLike {
  id: string;
  role: string;
  content: string;
  parts?: GeneratedFilePartLike[];
  compareSiblings?: Array<{
    id: string;
    content: string;
    parts?: GeneratedFilePartLike[];
  }>;
}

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

interface UseArtifactStudioOptions {
  sessionId: string | null;
  messages: ArtifactMessageLike[];
  streaming: boolean;
  autoOpen?: boolean;
  ensureSession?: () => Promise<string | null>;
}

export function useArtifactStudio({
  sessionId,
  messages,
  streaming,
  autoOpen = true,
  ensureSession,
}: UseArtifactStudioOptions) {
  // Each session owns its own private cache, released on session change.
  const draftStore = useMemo(() => {
    return sessionId ? createDraftStore() : undefined;
  }, [sessionId]);
  const [open, setOpen] = useState(false);
  const [activeArtifactId, setActiveArtifactId] = useState<string | null>(null);
  const [revisions, setRevisions] = useState<ArtifactRevisionItem[]>([]);
  const [inspectedArtifacts, setInspectedArtifacts] = useState<StudioArtifact[]>(
    []
  );
  const [loadingFile, setLoadingFile] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const currentSession = useRef(sessionId);
  const creatingSession = useRef(false);
  currentSession.current = sessionId;

  useEffect(() => {
    if (!open) setInspectError(null);
  }, [open]);

  useEffect(() => {
    let cancelled = false;
    if (!creatingSession.current) setOpen(false);
    setActiveArtifactId(null);
    setRevisions([]);
    setInspectedArtifacts([]);
    setLoadingFile(false);
    setInspectError(null);
    if (!sessionId) return;
    fetchArtifactRevisionsApi(sessionId)
      .then((list) => {
        if (!cancelled) setRevisions(prev => {
          const seen = new Set(list.map(item => item.id));
          return [...list, ...prev.filter(item => !seen.has(item.id))];
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const aiArtifacts = useMemo<StudioArtifact[]>(() => {
    const out: StudioArtifact[] = [];
    for (let i = 0; i < messages.length; i++) {
      const msg = messages[i];
      if (msg.role !== "assistant") continue;
      const isLastStreaming = streaming && i === messages.length - 1;

      if (msg.compareSiblings && msg.compareSiblings.length >= 2) {
        for (const sib of msg.compareSiblings) {
          if (sib.content) {
            out.push(
              ...detectStudioArtifactsInMarkdown(sib.content, {
                idPrefix: `${sib.id}:art`,
                allowUnclosed: isLastStreaming,
              })
            );
          }
          out.push(...collectGeneratedFileArtifacts(sib.parts));
        }
      } else {
        if (msg.content) {
          out.push(
            ...detectStudioArtifactsInMarkdown(msg.content, {
              idPrefix: `${msg.id}:art`,
              allowUnclosed: isLastStreaming,
            })
          );
        }
        out.push(...collectGeneratedFileArtifacts(msg.parts));
      }
    }
    const inspectedById = new Map(inspectedArtifacts.map((a) => [a.id, a]));
    const merged: StudioArtifact[] = out.map((a) => inspectedById.get(a.id) ?? a);
    const existingIds = new Set(merged.map((a) => a.id));
    for (const extra of inspectedArtifacts) {
      if (!existingIds.has(extra.id)) {
        merged.push(extra);
      }
    }
    return merged;
  }, [inspectedArtifacts, messages, streaming]);

  const artifacts = useMemo<VersionedStudioArtifact[]>(
    () => buildVersionedStudioArtifacts(aiArtifacts, revisions),
    [aiArtifacts, revisions]
  );

  const createArtifact = useCallback(async (seed: ArtifactSeed) => {
    creatingSession.current = !sessionId;
    try {
      const sid = sessionId || await ensureSession?.();
      if (!sid) throw new Error("Session unavailable");
      const created = await createArtifactRevisionApi({
        sessionId: sid,
        artifactKey: seed.kind + ":" + crypto.randomUUID(),
        title: seed.title,
        kind: seed.kind,
        codeLang: seed.codeLang,
        content: seed.code,
        source: "user",
        metadata: { origin: "user_revision", aiCountBefore: 0 },
      });
      if (currentSession.current !== sid) return;
      setRevisions(prev => prev.some(r => r.id === created.id) ? prev : [...prev, created]);
      setActiveArtifactId("rev:" + created.id);
      setInspectError(null);
    } finally {
      creatingSession.current = false;
    }
  }, [sessionId, ensureSession]);

  const prevCountRef = useRef(0);
  const prevSessionRef = useRef<string | null>(sessionId);
  useEffect(() => {
    if (prevSessionRef.current !== sessionId) {
      prevSessionRef.current = sessionId;
      prevCountRef.current = aiArtifacts.length;
      return;
    }
    if (
      autoOpen &&
      aiArtifacts.length > prevCountRef.current
    ) {
      setActiveArtifactId(aiArtifacts[aiArtifacts.length - 1].id);
      setOpen(true);
    }
    prevCountRef.current = aiArtifacts.length;
  }, [aiArtifacts, autoOpen, sessionId]);

  const openInspectedFile = useCallback(
    async (
      source: "generated" | "workspace" | "attachment",
      ref: string,
      opts?: { displayName?: string; preferredId?: string }
    ) => {
      setOpen(true);
      setLoadingFile(true);
      setInspectError(null);
      try {
        const fetched = await inspectStoredArtifactApi(
          source,
          ref,
          opts?.displayName
        );
        const artifact: StudioArtifact = opts?.preferredId
          ? { ...fetched, id: opts.preferredId }
          : fetched;
        setInspectedArtifacts((prev) => {
          const exists = prev.some((a) => a.id === artifact.id);
          return exists
            ? prev.map((a) => (a.id === artifact.id ? artifact : a))
            : [...prev, artifact];
        });
        setActiveArtifactId(artifact.id);
      } catch (err) {
        setInspectError(
          err instanceof Error ? err.message : "Failed to load file preview"
        );
      } finally {
        setLoadingFile(false);
      }
    },
    []
  );

  const openArtifactById = useCallback(
    (id: string) => {
      setInspectError(null);
      setActiveArtifactId(id);
      setOpen(true);
      const found = artifacts.find((a) => a.id === id);
      if (
        found &&
        found.metadata?.origin === "generated_file" &&
        !found.code &&
        !["pdf", "image", "audio"].includes(found.kind)
      ) {
        const ref =
          found.metadata.storedFileName ||
          found.metadata.fileUrl?.split("/").pop();
        if (ref) {
          void openInspectedFile("generated", ref, {
            displayName: found.title,
            preferredId: found.id,
          });
        }
      }
    },
    [artifacts, openInspectedFile]
  );

  const openGeneratedFile = useCallback(
    (part: {
      id: string;
      fileName: string;
      storedFileName?: string;
      url?: string;
      previewContent?: string;
    }) => {
      const targetId = `gen:${part.id}`;
      const existing = artifacts.find((a) => a.id === targetId);
      const needsInspect =
        !part.previewContent &&
        (!existing ||
          (!existing.code &&
            !["pdf", "image", "audio"].includes(existing.kind)));
      const ref = part.storedFileName || part.url?.split("/").pop();
      if (needsInspect && ref) {
        void openInspectedFile("generated", ref, {
          displayName: part.fileName,
          preferredId: targetId,
        });
        return;
      }
      if (existing) {
        openArtifactById(existing.id);
        return;
      }
      if (ref) {
        void openInspectedFile("generated", ref, {
          displayName: part.fileName,
          preferredId: targetId,
        });
      }
    },
    [artifacts, openArtifactById, openInspectedFile]
  );

  const openWorkspaceFile = useCallback(
    (fileId: string, displayName?: string) => {
      const existing = artifacts.find((a) => a.id === `ws:${fileId}`);
      if (existing) {
        setInspectError(null);
        setActiveArtifactId(existing.id);
        setOpen(true);
        return;
      }
      void openInspectedFile("workspace", fileId, { displayName });
    },
    [artifacts, openInspectedFile]
  );

  const openAttachmentFile = useCallback(
    (urlOrFileName: string, displayName?: string) => {
      const storedName = decodeURIComponent(
        urlOrFileName.split("/").pop() || urlOrFileName
      );
      const existing = artifacts.find((a) => a.id === `att:${storedName}`);
      if (existing) {
        setInspectError(null);
        setActiveArtifactId(existing.id);
        setOpen(true);
        return;
      }
      void openInspectedFile("attachment", storedName, { displayName });
    },
    [artifacts, openInspectedFile]
  );

  const saveUserRevision = useCallback(
    async (
      artifact: VersionedStudioArtifact,
      nextCode: string
    ): Promise<VersionedStudioArtifact | null> => {
      if (!sessionId) return null;
      const created = await createArtifactRevisionApi({
        sessionId,
        artifactKey: artifact.artifactKey,
        source: "user",
        kind: artifact.kind,
        codeLang: artifact.codeLang,
        title: artifact.title,
        content: nextCode,
        metadata: {
          ...artifact.metadata,
          origin: "user_revision",
          aiCountBefore: aiArtifacts.filter(a => a.artifactKey === artifact.artifactKey).length,
        },
      });
      if (currentSession.current !== sessionId) return null;
      setRevisions((prev) => prev.some(r => r.id === created.id) ? prev : [...prev, created]);
      const nextId = `rev:${created.id}`;
      setActiveArtifactId(nextId);
      return {
        ...artifact,
        id: nextId,
        code: created.content,
        source: "user",
        revisionId: created.id,
        version: artifact.totalVersions + 1,
        totalVersions: artifact.totalVersions + 1,
      };
    },
    [sessionId, aiArtifacts]
  );

  return {
    draftStore,
    open,
    setOpen,
    activeArtifactId,
    setActiveArtifactId,
    artifacts,
    revisions,
    loadingFile,
    inspectError,
    openArtifactById,
    openInspectedFile,
    openGeneratedFile,
    openWorkspaceFile,
    openAttachmentFile,
    createArtifact,
    saveUserRevision,
  };
}
