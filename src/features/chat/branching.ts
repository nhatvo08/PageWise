import { and, asc, eq, isNull } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { assertChatSessionIdle } from "./run-manager";
import { ApiError } from "@/shared/api/route-handler";

export type ChatMessageRow = typeof schema.chatMessages.$inferSelect;

export interface BranchedMessageRow extends ChatMessageRow {
  siblingIds: string[];
}

/**
 * Legacy sessions stored a flat list of messages with `parent_message_id = NULL`.
 * The resolver can linearize those rows in memory, but creating a branch on top
 * of them would turn the whole old conversation into unrelated root messages.
 * Repair the flat chain once, before any branch-aware write.
 *
 * Only rows that still look exactly like a legacy flat conversation are
 * touched: every root has branchIndex 0 and is active. Sessions that already
 * contain real branches are left alone.
 */
export function repairLegacyMessageParents(sessionId: string): void {
  const db = getDb();
  const rows = db
    .select()
    .from(schema.chatMessages)
    .where(eq(schema.chatMessages.sessionId, sessionId))
    .orderBy(asc(schema.chatMessages.createdAt))
    .all();
  if (rows.length < 2) return;

  // Only branchIndex 0 can be the original conversation root. Later root
  // branches (from editing the first user message) receive a higher index.
  // Link consecutive legacy root rows while leaving those real branches alone.
  // This also repairs sessions that an older build already fragmented.
  const legacyRoots = rows.filter(
    (r) => r.parentMessageId === null && r.branchIndex === 0
  );
  if (legacyRoots.length < 2) return;

  const sqlite = getSqlite();
  sqlite.transaction(() => {
    for (let i = 1; i < legacyRoots.length; i++) {
      db.update(schema.chatMessages)
        .set({ parentMessageId: legacyRoots[i - 1].id })
        .where(
          and(
            eq(schema.chatMessages.sessionId, sessionId),
            eq(schema.chatMessages.id, legacyRoots[i].id)
          )
        )
        .run();
    }
  })();
}

/**
 * Resolves the currently active conversation thread from a session's messages.
 * 100% backward-compatible with legacy linear rows (where parentMessageId is null):
 * if no branching metadata exists, returns all rows in chronological order.
 */
export function resolveActiveMessageChain(
  rows: ChatMessageRow[]
): BranchedMessageRow[] {
  if (rows.length === 0) return [];

  const hasBranchStructure = rows.some(
    (r) => r.parentMessageId !== null || r.branchIndex > 0 || r.isActiveBranch === 0
  );
  if (!hasBranchStructure) {
    return rows.map((r) => ({ ...r, siblingIds: [r.id] }));
  }

  const childrenByParent = new Map<string, ChatMessageRow[]>();
  const ROOT_KEY = "__ROOT__";

  // Sort deterministically by branchIndex then createdAt
  const sorted = [...rows].sort(
    (a, b) => a.branchIndex - b.branchIndex || a.createdAt - b.createdAt
  );

  // Legacy messages before first branched node may have parentMessageId=null;
  // link sequential legacy roots cleanly if multiple roots are active and branchIndex=0.
  const rootCandidates = sorted.filter((r) => r.parentMessageId === null);
  const hasMultipleRootBranches = rootCandidates.some(
    (r) => r.branchIndex > 0 || r.isActiveBranch === 0
  );

  if (!hasMultipleRootBranches && rootCandidates.length > 1) {
    // Chain legacy root messages linearly in memory
    for (let i = 0; i < rootCandidates.length; i++) {
      const parentKey = i === 0 ? ROOT_KEY : rootCandidates[i - 1].id;
      const list = childrenByParent.get(parentKey) || [];
      list.push(rootCandidates[i]);
      childrenByParent.set(parentKey, list);
    }
    for (const r of sorted) {
      if (r.parentMessageId !== null) {
        const list = childrenByParent.get(r.parentMessageId) || [];
        list.push(r);
        childrenByParent.set(r.parentMessageId, list);
      }
    }
  } else {
    for (const r of sorted) {
      const key = r.parentMessageId ?? ROOT_KEY;
      const list = childrenByParent.get(key) || [];
      list.push(r);
      childrenByParent.set(key, list);
    }
  }

  const chain: BranchedMessageRow[] = [];
  const visited = new Set<string>();
  let currentParent = ROOT_KEY;

  while (true) {
    const candidates = childrenByParent.get(currentParent);
    if (!candidates || candidates.length === 0) break;

    const active =
      candidates.find((c) => c.isActiveBranch === 1) ??
      candidates[candidates.length - 1];
    if (!active || visited.has(active.id)) break;
    visited.add(active.id);

    chain.push({
      ...active,
      siblingIds: candidates.map((c) => c.id),
    });
    currentParent = active.id;
  }

  return chain;
}

/**
 * Switches the active branch at a given message's sibling level.
 */
export function switchActiveBranch(
  sessionId: string,
  targetMessageId: string
): BranchedMessageRow[] {
  const db = getDb();
  assertChatSessionIdle(sessionId);
  const sqlite = getSqlite();
  repairLegacyMessageParents(sessionId);

  const target = db
    .select()
    .from(schema.chatMessages)
    .where(
      and(
        eq(schema.chatMessages.sessionId, sessionId),
        eq(schema.chatMessages.id, targetMessageId)
      )
    )
    .get();

  if (!target) {
    throw new ApiError(404, "Target branch message not found");
  }

  // Collect target and all ancestors up to root so switching into a nested
  // branch activates every ancestor branch along the path from root.
  const allRowsBefore = db
    .select()
    .from(schema.chatMessages)
    .where(eq(schema.chatMessages.sessionId, sessionId))
    .all();
  const byId = new Map(allRowsBefore.map((r) => [r.id, r]));
  const pathToActivate: ChatMessageRow[] = [];
  const seen = new Set<string>();
  let cursor: ChatMessageRow | undefined = target;
  while (cursor && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    pathToActivate.push(cursor);
    cursor = cursor.parentMessageId
      ? byId.get(cursor.parentMessageId)
      : undefined;
  }

  const tx = sqlite.transaction(() => {
    for (const node of pathToActivate) {
      if (node.parentMessageId === null) {
        db.update(schema.chatMessages)
          .set({ isActiveBranch: 0 })
          .where(
            and(
              eq(schema.chatMessages.sessionId, sessionId),
              isNull(schema.chatMessages.parentMessageId)
            )
          )
          .run();
      } else {
        db.update(schema.chatMessages)
          .set({ isActiveBranch: 0 })
          .where(
            and(
              eq(schema.chatMessages.sessionId, sessionId),
              eq(schema.chatMessages.parentMessageId, node.parentMessageId)
            )
          )
          .run();
      }
      db.update(schema.chatMessages)
        .set({ isActiveBranch: 1 })
        .where(eq(schema.chatMessages.id, node.id))
        .run();
    }
  });
  tx();

  const allRows = db
    .select()
    .from(schema.chatMessages)
    .where(eq(schema.chatMessages.sessionId, sessionId))
    .orderBy(asc(schema.chatMessages.createdAt))
    .all();

  return resolveActiveMessageChain(allRows);
}

export function resolveEditBranchPosition<
  TRow extends { id: string; role: string; parentMessageId: string | null; branchIndex: number },
>(
  existingRows: TRow[],
  allSessionRows: TRow[],
  editMessageId: string,
  locale: "vi" | "en"
): { targetIdx: number; targetRow: TRow; branchParentId: string | null; nextBranchIdx: number } {
  const targetIdx = existingRows.findIndex(
    (m) => m.id === editMessageId && m.role === "user"
  );
  if (targetIdx < 0) {
    throw new ApiError(
      409,
      locale === "vi"
        ? "Tin nhắn cần sửa không còn trong nhánh hiện tại. Hãy tải lại cuộc trò chuyện."
        : "The message being edited is no longer on the active branch. Reload the conversation."
    );
  }
  const targetRow = existingRows[targetIdx];
  const branchParentId =
    targetRow.parentMessageId !== null
      ? targetRow.parentMessageId
      : targetIdx > 0
        ? existingRows[targetIdx - 1].id
        : null;
  const siblings = allSessionRows.filter((r) =>
    branchParentId === null
      ? r.parentMessageId === null
      : r.parentMessageId === branchParentId
  );
  const nextBranchIdx =
    siblings.reduce((acc, s) => Math.max(acc, s.branchIndex), -1) + 1;
  return { targetIdx, targetRow, branchParentId, nextBranchIdx };
}
