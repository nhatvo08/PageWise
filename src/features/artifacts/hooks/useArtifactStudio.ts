"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import {
  createArtifactRevisionApi,
  fetchArtifactRevisionsApi,
  inspectStoredArtifactApi,
} from "../api";
import { buildVersionedStudioArtifacts } from "../parser";
import { createDraftStore } from "./useArtifactDrafts";
import { createMessageArtifactReader } from "../message-artifacts";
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

interface UseArtifactStudioOptions {
  sessionId: string | null;
  messages: ArtifactMessageLike[];
  streaming: boolean;
  autoOpen?: boolean;
  ensureSession?: () => Promise<string | null>;
}

function useStudioSessionState(sessionId: string | null) {
  const [open, setOpen] = useState(false);
  const [activeArtifactId, setActiveArtifactId] = useState<string | null>(null);
  const [revisions, setRevisions] = useState<ArtifactRevisionItem[]>([]);
  const [inspectedArtifacts, setInspectedArtifacts] = useState<StudioArtifact[]>([]);
  const [loadingFile, setLoadingFile] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const currentSession = useRef(sessionId);
  const prevSessionRef = useRef(sessionId);
  currentSession.current = sessionId;

  useEffect(() => {
    if (!open) setInspectError(null);
  }, [open]);

  useEffect(() => {
    let cancelled = false;
    // Opening the panel while the first session loads is intentional. Close
    // only when leaving a previous conversation.
    if (prevSessionRef.current !== null) setOpen(false);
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

  return {
    open, setOpen, activeArtifactId, setActiveArtifactId,
    revisions, setRevisions, inspectedArtifacts, setInspectedArtifacts,
    loadingFile, setLoadingFile, inspectError, setInspectError,
    currentSession, prevSessionRef,
  };
}

function mergeStudioArtifacts(
  messages: ArtifactMessageLike[],
  streaming: boolean,
  inspectedArtifacts: StudioArtifact[],
  readArtifacts: (msg: ArtifactMessageLike, isLastStreaming: boolean) => StudioArtifact[],
): StudioArtifact[] {
  const out: StudioArtifact[] = [];
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    if (msg.role !== "assistant") continue;
    out.push(...readArtifacts(msg, streaming && i === messages.length - 1));
  }
  if (!inspectedArtifacts.length) return out;
  const inspectedById = new Map(inspectedArtifacts.map((a) => [a.id, a]));
  const merged: StudioArtifact[] = out.map((a) => inspectedById.get(a.id) ?? a);
  const existingIds = new Set(merged.map((a) => a.id));
  for (const extra of inspectedArtifacts) {
    if (!existingIds.has(extra.id)) merged.push(extra);
  }
  return merged;
}

function useArtifactOpeners(
  sessionId: string | null,
  artifacts: VersionedStudioArtifact[],
  setOpen: (open: boolean) => void,
  setLoadingFile: (loading: boolean) => void,
  setInspectError: (err: string | null) => void,
  setInspectedArtifacts: Dispatch<SetStateAction<StudioArtifact[]>>,
  setActiveArtifactId: (id: string | null) => void,
) {
  const inspection = useRef(0);
  useEffect(() => {
    inspection.current++;
  }, [sessionId]);

  const openInspectedFile = useCallback(
    async (
      source: "generated" | "workspace" | "attachment",
      ref: string,
      opts?: { displayName?: string; preferredId?: string }
    ) => {
      const request = ++inspection.current;
      setOpen(true);
      setLoadingFile(true);
      setInspectError(null);
      try {
        const fetched = await inspectStoredArtifactApi(source, ref, opts?.displayName);
        if (request !== inspection.current) return;
        const artifact: StudioArtifact = opts?.preferredId
          ? { ...fetched, id: opts.preferredId }
          : fetched;
        setInspectedArtifacts((prev) => {
          const exists = prev.some((a) => a.id === artifact.id);
          return exists ? prev.map((a) => (a.id === artifact.id ? artifact : a)) : [...prev, artifact];
        });
        setActiveArtifactId(artifact.id);
      } catch (err) {
        if (request !== inspection.current) return;
        setInspectError(err instanceof Error ? err.message : "Failed to load file preview");
      } finally {
        if (request === inspection.current) setLoadingFile(false);
      }
    },
    [setOpen, setLoadingFile, setInspectError, setInspectedArtifacts, setActiveArtifactId]
  );

  const openArtifactById = useCallback(
    (id: string) => {
      inspection.current++;
      setLoadingFile(false);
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
        const ref = found.metadata.storedFileName || found.metadata.fileUrl?.split("/").pop();
        if (ref) {
          void openInspectedFile("generated", ref, { displayName: found.title, preferredId: found.id });
        }
      }
    },
    [artifacts, openInspectedFile, setLoadingFile, setInspectError, setActiveArtifactId, setOpen]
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
        (!existing || (!existing.code && !["pdf", "image", "audio"].includes(existing.kind)));
      const ref = part.storedFileName || part.url?.split("/").pop();
      if (needsInspect && ref) {
        void openInspectedFile("generated", ref, { displayName: part.fileName, preferredId: targetId });
        return;
      }
      if (existing) {
        openArtifactById(existing.id);
        return;
      }
      if (ref) {
        void openInspectedFile("generated", ref, { displayName: part.fileName, preferredId: targetId });
      }
    },
    [artifacts, openArtifactById, openInspectedFile]
  );

  const openWorkspaceFile = useCallback(
    (fileId: string, displayName?: string) => {
      const existing = artifacts.find((a) => a.id === `ws:${fileId}`);
      if (existing) {
        openArtifactById(existing.id);
        return;
      }
      void openInspectedFile("workspace", fileId, { displayName });
    },
    [artifacts, openInspectedFile, openArtifactById]
  );

  const openAttachmentFile = useCallback(
    (urlOrFileName: string, displayName?: string) => {
      const storedName = decodeURIComponent(urlOrFileName.split("/").pop() || urlOrFileName);
      const existing = artifacts.find((a) => a.id === `att:${storedName}`);
      if (existing) {
        openArtifactById(existing.id);
        return;
      }
      void openInspectedFile("attachment", storedName, { displayName });
    },
    [artifacts, openInspectedFile, openArtifactById]
  );

  return { openInspectedFile, openArtifactById, openGeneratedFile, openWorkspaceFile, openAttachmentFile };
}

export function useArtifactStudio({
  sessionId,
  messages,
  streaming,
  autoOpen = true,
  ensureSession,
}: UseArtifactStudioOptions) {
  // Each session owns its own private cache, released on session change.
  const draftStore = useMemo(() => (sessionId ? createDraftStore() : undefined), [sessionId]);
  const state = useStudioSessionState(sessionId);
  const {
    open, setOpen, activeArtifactId, setActiveArtifactId,
    revisions, setRevisions, inspectedArtifacts, setInspectedArtifacts,
    loadingFile, setLoadingFile, inspectError, setInspectError,
    currentSession, prevSessionRef,
  } = state;

  const [readArtifacts] = useState(createMessageArtifactReader);
  const aiArtifacts = useMemo<StudioArtifact[]>(
    () => mergeStudioArtifacts(messages, streaming, inspectedArtifacts, readArtifacts),
    [inspectedArtifacts, messages, streaming, readArtifacts]
  );

  const artifacts = useMemo<VersionedStudioArtifact[]>(
    () => buildVersionedStudioArtifacts(aiArtifacts, revisions),
    [aiArtifacts, revisions]
  );

  const createArtifact = useCallback(async (seed: ArtifactSeed) => {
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
  }, [sessionId, ensureSession, currentSession, setRevisions, setActiveArtifactId, setInspectError]);

  const prevCountRef = useRef(0);
  useEffect(() => {
    if (prevSessionRef.current !== sessionId) {
      prevSessionRef.current = sessionId;
      prevCountRef.current = aiArtifacts.length;
      return;
    }
    if (autoOpen && aiArtifacts.length > prevCountRef.current) {
      setActiveArtifactId(aiArtifacts[aiArtifacts.length - 1].id);
      setOpen(true);
    }
    prevCountRef.current = aiArtifacts.length;
  }, [aiArtifacts, autoOpen, sessionId, prevSessionRef, setActiveArtifactId, setOpen]);

  const openers = useArtifactOpeners(
    sessionId, artifacts, setOpen, setLoadingFile, setInspectError, setInspectedArtifacts, setActiveArtifactId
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
    [sessionId, aiArtifacts, currentSession, setRevisions, setActiveArtifactId]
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
    ...openers,
    createArtifact,
    saveUserRevision,
  };
}
