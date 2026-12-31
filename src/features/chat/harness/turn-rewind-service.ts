import { and, asc, desc, eq, gt } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import {
  createSandboxSnapshot,
  restoreSandboxSnapshot,
} from "@/features/sandbox/server";
import type {
  TurnCheckpointArtifactBaseline,
  TurnCheckpointNoteBaseline,
  TurnCheckpointRestoreScope,
  TurnCheckpointSummary,
} from "@/core";

const MAX_TURN_CHECKPOINTS_PER_SESSION = 30;

function hydrateSummary(
  row: typeof schema.chatTurnCheckpoints.$inferSelect
): TurnCheckpointSummary {
  const artifacts = safeJsonParse<TurnCheckpointArtifactBaseline[]>(
    row.artifactBaselinesJson,
    []
  );
  const notes = safeJsonParse<TurnCheckpointNoteBaseline[]>(
    row.noteBaselinesJson,
    []
  );
  const touchedTargets = safeJsonParse<string[]>(row.touchedTargetsJson, []);

  return {
    id: row.id,
    sessionId: row.sessionId,
    userMessageId: row.userMessageId,
    assistantMessageId: row.assistantMessageId,
    sandboxSnapshotId: row.sandboxSnapshotId ?? null,
    touchedTargets,
    hasSandboxSnapshot: Boolean(row.sandboxSnapshotId),
    hasArtifactChanges: artifacts.length > 0 || touchedTargets.some((t) => t.startsWith("artifact:")),
    hasNoteChanges: notes.length > 0 || touchedTargets.some((t) => t.startsWith("note:")),
    createdAt: row.createdAt,
  };
}

function collectArtifactBaselines(sessionId: string): TurnCheckpointArtifactBaseline[] {
  const rows = getDb()
    .select({
      artifactKey: schema.chatArtifactRevisions.artifactKey,
      version: schema.chatArtifactRevisions.version,
    })
    .from(schema.chatArtifactRevisions)
    .where(eq(schema.chatArtifactRevisions.sessionId, sessionId))
    .all();

  const maxByKey = new Map<string, number>();
  for (const r of rows) {
    const prev = maxByKey.get(r.artifactKey) ?? 0;
    if (r.version > prev) maxByKey.set(r.artifactKey, r.version);
  }
  return Array.from(maxByKey.entries()).map(([artifactKey, previousMaxVersion]) => ({
    artifactKey,
    previousMaxVersion,
  }));
}

function pruneOldTurnCheckpoints(sessionId: string): void {
  const db = getDb();
  const rows = db
    .select({ id: schema.chatTurnCheckpoints.id })
    .from(schema.chatTurnCheckpoints)
    .where(eq(schema.chatTurnCheckpoints.sessionId, sessionId))
    .orderBy(desc(schema.chatTurnCheckpoints.createdAt))
    .all();
  if (rows.length <= MAX_TURN_CHECKPOINTS_PER_SESSION) return;
  for (const stale of rows.slice(MAX_TURN_CHECKPOINTS_PER_SESSION)) {
    db.delete(schema.chatTurnCheckpoints)
      .where(eq(schema.chatTurnCheckpoints.id, stale.id))
      .run();
  }
}

/**
 * Captures a unified Turn Checkpoint before the first mutating action in a turn
 * (or appends touched targets / note baselines to an existing checkpoint for that turn).
 */
export function captureTurnCheckpoint(args: {
  sessionId: string;
  projectId?: string | null;
  userMessageId: string;
  assistantMessageId: string;
  touchedTarget?: string;
  noteIds?: string[];
  captureSandbox?: boolean;
}): TurnCheckpointSummary {
  const db = getDb();
  const existing = db
    .select()
    .from(schema.chatTurnCheckpoints)
    .where(
      and(
        eq(schema.chatTurnCheckpoints.sessionId, args.sessionId),
        eq(schema.chatTurnCheckpoints.userMessageId, args.userMessageId)
      )
    )
    .get();

  const noteBaselinesToAdd: TurnCheckpointNoteBaseline[] = [];
  if (args.noteIds && args.noteIds.length > 0) {
    for (const noteId of args.noteIds) {
      if (!noteId) continue;
      const noteRow = db
        .select({
          id: schema.notes.id,
          title: schema.notes.title,
          content: schema.notes.content,
        })
        .from(schema.notes)
        .where(eq(schema.notes.id, noteId))
        .get();
      if (noteRow) {
        noteBaselinesToAdd.push({
          noteId: noteRow.id,
          title: noteRow.title,
          existed: true,
          previousContent: noteRow.content,
        });
      } else {
        noteBaselinesToAdd.push({ noteId, existed: false });
      }
    }
  }

  if (existing) {
    const prevTargets = safeJsonParse<string[]>(existing.touchedTargetsJson, []);
    const nextTargets =
      args.touchedTarget && !prevTargets.includes(args.touchedTarget)
        ? [...prevTargets, args.touchedTarget].slice(0, 40)
        : prevTargets;

    const prevNotes = safeJsonParse<TurnCheckpointNoteBaseline[]>(
      existing.noteBaselinesJson,
      []
    );
    const seenNoteIds = new Set(prevNotes.map((n) => n.noteId));
    const nextNotes = [...prevNotes];
    for (const nb of noteBaselinesToAdd) {
      if (!seenNoteIds.has(nb.noteId)) {
        nextNotes.push(nb);
        seenNoteIds.add(nb.noteId);
      }
    }

    let sandboxSnapshotId = existing.sandboxSnapshotId;
    if (!sandboxSnapshotId && args.captureSandbox) {
      try {
        const snap = createSandboxSnapshot({
          scope: { sessionId: args.sessionId, projectId: args.projectId ?? null },
          label: `Turn checkpoint ${args.userMessageId.slice(-6)}`,
          source: "auto",
        });
        sandboxSnapshotId = snap.id;
      } catch {
        // non-fatal when session has no sandbox directory yet
      }
    }

    db.update(schema.chatTurnCheckpoints)
      .set({
        sandboxSnapshotId,
        noteBaselinesJson: JSON.stringify(nextNotes),
        touchedTargetsJson: JSON.stringify(nextTargets),
      })
      .where(eq(schema.chatTurnCheckpoints.id, existing.id))
      .run();

    return hydrateSummary({
      ...existing,
      sandboxSnapshotId,
      noteBaselinesJson: JSON.stringify(nextNotes),
      touchedTargetsJson: JSON.stringify(nextTargets),
    });
  }

  let sandboxSnapshotId: string | null = null;
  if (args.captureSandbox !== false) {
    try {
      const snap = createSandboxSnapshot({
        scope: { sessionId: args.sessionId, projectId: args.projectId ?? null },
        label: `Turn checkpoint ${args.userMessageId.slice(-6)}`,
        source: "auto",
      });
      sandboxSnapshotId = snap.id;
    } catch {
      sandboxSnapshotId = null;
    }
  }

  const artifactBaselines = collectArtifactBaselines(args.sessionId);
  const touchedTargets = args.touchedTarget ? [args.touchedTarget] : [];
  const now = Date.now();
  const row = {
    id: createId("tchk"),
    sessionId: args.sessionId,
    userMessageId: args.userMessageId,
    assistantMessageId: args.assistantMessageId,
    sandboxSnapshotId,
    artifactBaselinesJson: JSON.stringify(artifactBaselines),
    noteBaselinesJson: JSON.stringify(noteBaselinesToAdd),
    touchedTargetsJson: JSON.stringify(touchedTargets),
    createdAt: now,
  };
  db.insert(schema.chatTurnCheckpoints).values(row).run();
  pruneOldTurnCheckpoints(args.sessionId);
  return hydrateSummary(row);
}

export function listTurnCheckpoints(sessionId: string): TurnCheckpointSummary[] {
  const rows = getDb()
    .select()
    .from(schema.chatTurnCheckpoints)
    .where(eq(schema.chatTurnCheckpoints.sessionId, sessionId))
    .orderBy(desc(schema.chatTurnCheckpoints.createdAt))
    .limit(MAX_TURN_CHECKPOINTS_PER_SESSION)
    .all();
  return rows.map(hydrateSummary);
}

export interface RewindSessionResult {
  ok: boolean;
  checkpointId: string;
  restoredPrompt?: string;
  removedMessageCount: number;
  restoredSandboxFiles: number;
  revertedArtifactRevisions: number;
  revertedNotes: number;
}

/**
 * Atomically rewinds a session back to a captured Turn Checkpoint across selected layers:
 * - Conversation: deletes messages at/after the checkpoint's user message (returning `restoredPrompt` so the user can immediately re-edit or resend)
 * - Sandbox: restores the captured sandbox snapshot (which itself saves a safety pre-restore snapshot)
 * - Artifacts: removes artifact revisions created above the checkpoint's baselines
 * - Notes: restores captured note content baselines (or removes newly created AI notes)
 */
export function rewindSessionToCheckpoint(args: {
  sessionId: string;
  projectId?: string | null;
  checkpointId: string;
  restoreScope: TurnCheckpointRestoreScope;
}): RewindSessionResult {
  const db = getDb();
  const row = db
    .select()
    .from(schema.chatTurnCheckpoints)
    .where(
      and(
        eq(schema.chatTurnCheckpoints.id, args.checkpointId),
        eq(schema.chatTurnCheckpoints.sessionId, args.sessionId)
      )
    )
    .get();
  if (!row) {
    throw new Error("Turn checkpoint not found.");
  }

  let restoredPrompt: string | undefined;
  let removedMessageCount = 0;
  let revertedArtifactRevisions = 0;
  let revertedNotes = 0;

  getSqlite().transaction(() => {
    // 1. Conversation rollback
    if (args.restoreScope.conversation) {
      const targetMsg = db
        .select()
        .from(schema.chatMessages)
        .where(
          and(
            eq(schema.chatMessages.sessionId, args.sessionId),
            eq(schema.chatMessages.id, row.userMessageId)
          )
        )
        .get();
      if (targetMsg) {
        restoredPrompt = targetMsg.content;
        const allMsgs = db
          .select({ id: schema.chatMessages.id, createdAt: schema.chatMessages.createdAt })
          .from(schema.chatMessages)
          .where(eq(schema.chatMessages.sessionId, args.sessionId))
          .orderBy(asc(schema.chatMessages.createdAt))
          .all();
        const startIdx = allMsgs.findIndex((m) => m.id === targetMsg.id);
        if (startIdx >= 0) {
          const toRemove = allMsgs.slice(startIdx);
          for (const msg of toRemove) {
            db.delete(schema.chatMessages)
              .where(eq(schema.chatMessages.id, msg.id))
              .run();
            removedMessageCount += 1;
          }
        }
      }
      // Also clear turn checkpoints strictly newer than this checkpoint
      db.delete(schema.chatTurnCheckpoints)
        .where(
          and(
            eq(schema.chatTurnCheckpoints.sessionId, args.sessionId),
            gt(schema.chatTurnCheckpoints.createdAt, row.createdAt)
          )
        )
        .run();
      db.update(schema.chatSessions)
        .set({ updatedAt: Date.now() })
        .where(eq(schema.chatSessions.id, args.sessionId))
        .run();
    }

    // 2. Artifact revision rollback
    if (args.restoreScope.artifacts) {
      const baselines = safeJsonParse<TurnCheckpointArtifactBaseline[]>(
        row.artifactBaselinesJson,
        []
      );
      const baselineMap = new Map(
        baselines.map((b) => [b.artifactKey, b.previousMaxVersion])
      );
      const revisions = db
        .select({
          id: schema.chatArtifactRevisions.id,
          artifactKey: schema.chatArtifactRevisions.artifactKey,
          version: schema.chatArtifactRevisions.version,
          createdAt: schema.chatArtifactRevisions.createdAt,
        })
        .from(schema.chatArtifactRevisions)
        .where(eq(schema.chatArtifactRevisions.sessionId, args.sessionId))
        .all();

      for (const rev of revisions) {
        const baseMax = baselineMap.get(rev.artifactKey) ?? 0;
        if (rev.version > baseMax && rev.createdAt >= row.createdAt) {
          db.delete(schema.chatArtifactRevisions)
            .where(eq(schema.chatArtifactRevisions.id, rev.id))
            .run();
          revertedArtifactRevisions += 1;
        }
      }
    }

    // 3. Note baseline rollback
    if (args.restoreScope.notes) {
      const noteBaselines = safeJsonParse<TurnCheckpointNoteBaseline[]>(
        row.noteBaselinesJson,
        []
      );
      for (const nb of noteBaselines) {
        if (nb.existed && typeof nb.previousContent === "string") {
          const exists = db
            .select({ id: schema.notes.id })
            .from(schema.notes)
            .where(eq(schema.notes.id, nb.noteId))
            .get();
          if (exists) {
            db.update(schema.notes)
              .set({ content: nb.previousContent, updatedAt: Date.now() })
              .where(eq(schema.notes.id, nb.noteId))
              .run();
            revertedNotes += 1;
          }
        } else if (!nb.existed) {
          const exists = db
            .select({ id: schema.notes.id })
            .from(schema.notes)
            .where(eq(schema.notes.id, nb.noteId))
            .get();
          if (exists) {
            db.delete(schema.notes).where(eq(schema.notes.id, nb.noteId)).run();
            revertedNotes += 1;
          }
        }
      }
    }
  })();

  // 4. Sandbox snapshot restore (file-system operation outside SQLite transaction)
  let restoredSandboxFiles = 0;
  if (args.restoreScope.sandbox && row.sandboxSnapshotId) {
    try {
      const res = restoreSandboxSnapshot({
        scope: { sessionId: args.sessionId, projectId: args.projectId ?? null },
        snapshotId: row.sandboxSnapshotId,
      });
      restoredSandboxFiles = res.restoredCount;
    } catch {
      restoredSandboxFiles = 0;
    }
  }

  return {
    ok: true,
    checkpointId: row.id,
    restoredPrompt,
    removedMessageCount,
    restoredSandboxFiles,
    revertedArtifactRevisions,
    revertedNotes,
  };
}
