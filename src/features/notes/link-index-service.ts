import { resolveLinkTargets } from "./link-targets";
import { queryLinkCountsByNote, queryNoteBacklinksAndOutgoing } from "./link-queries";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import {
  normalizeNoteKey,
  renameWikilinksInContent,
} from "./wikilink-parser";

interface NoteLookupEntry {
  id: string;
  title: string;
  aliases: string[];
}

function buildTitleLookupMap(entries: NoteLookupEntry[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const n of entries) {
    const key = normalizeNoteKey(n.title);
    if (key && !map.has(key)) {
      map.set(key, n.id);
    }
  }
  for (const n of entries) {
    for (const alias of n.aliases) {
      const key = normalizeNoteKey(alias);
      if (key && !map.has(key)) {
        map.set(key, n.id);
      }
    }
  }
  return map;
}

function loadAllNoteLookupEntries(): NoteLookupEntry[] {
  const db = getDb();
  const rows = db
    .select({
      id: schema.notes.id,
      title: schema.notes.title,
      aliasesJson: schema.notes.aliasesJson,
    })
    .from(schema.notes)
    .all();

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    aliases: safeJsonParse<string[]>(r.aliasesJson, []),
  }));
}

/**
 * Sync outgoing links in `note_links` for a single source note, re-validate
 * existing incoming links if title/aliases changed, and resolve matching ghost links.
 */
export function syncNoteLinksForNote(noteId: string): void {
  const db = getDb();
  const source = db
    .select({
      id: schema.notes.id,
      documentId: schema.notes.documentId,
      title: schema.notes.title,
      content: schema.notes.content,
      aliasesJson: schema.notes.aliasesJson,
    })
    .from(schema.notes)
    .where(eq(schema.notes.id, noteId))
    .get();

  if (!source) return;

  const entries = loadAllNoteLookupEntries();
  const titleMap = buildTitleLookupMap(entries);
  const validDocIds = new Set(
    db
      .select({ id: schema.documents.id })
      .from(schema.documents)
      .all()
      .map((d) => d.id)
  );

  const sqlite = getSqlite();
  const syncTx = sqlite.transaction(() => {
    // 1. Replace outgoing links for this note
    db.delete(schema.noteLinks)
      .where(eq(schema.noteLinks.sourceNoteId, noteId))
      .run();

    const now = Date.now();
    for (const { link, targetNoteId, targetDocId, targetHeading } of resolveLinkTargets(source, titleMap, validDocIds)) {
      db.insert(schema.noteLinks)
        .values({
          id: createId("nlnk"),
          sourceNoteId: noteId,
          targetNoteId,
          targetDocId,
          targetTitle: link.targetTitle,
          targetHeading,
          alias: link.alias,
          linkType: link.linkType,
          contextSnippet: link.contextSnippet,
          createdAt: now,
        })
        .run();
    }

    // 2. Build this note's current title + alias keys
    const ownKeys = new Set<string>();
    const normSelf = normalizeNoteKey(source.title);
    if (normSelf) ownKeys.add(normSelf);
    for (const a of safeJsonParse<string[]>(source.aliasesJson, [])) {
      const normAlias = normalizeNoteKey(a);
      if (normAlias) ownKeys.add(normAlias);
    }

    // 3. Re-validate existing incoming links pointing to this note (in case title/aliases changed)
    const existingIncoming = db
      .select({
        id: schema.noteLinks.id,
        targetTitle: schema.noteLinks.targetTitle,
      })
      .from(schema.noteLinks)
      .where(eq(schema.noteLinks.targetNoteId, noteId))
      .all();

    for (const row of existingIncoming) {
      const normTarget = normalizeNoteKey(row.targetTitle);
      if (!ownKeys.has(normTarget)) {
        const nextTargetId = titleMap.get(normTarget) ?? null;
        db.update(schema.noteLinks)
          .set({ targetNoteId: nextTargetId })
          .where(eq(schema.noteLinks.id, row.id))
          .run();
      }
    }

    // 4. Resolve unresolved wikilink/embed ghost links matching this note's title or aliases
    if (ownKeys.size > 0) {
      const unresolved = db
        .select({
          id: schema.noteLinks.id,
          targetTitle: schema.noteLinks.targetTitle,
        })
        .from(schema.noteLinks)
        .where(
          and(
            isNull(schema.noteLinks.targetNoteId),
            isNull(schema.noteLinks.targetDocId),
            inArray(schema.noteLinks.linkType, ["wikilink", "embed"])
          )
        )
        .all();

      for (const row of unresolved) {
        if (ownKeys.has(normalizeNoteKey(row.targetTitle))) {
          db.update(schema.noteLinks)
            .set({ targetNoteId: noteId })
            .where(eq(schema.noteLinks.id, row.id))
            .run();
        }
      }
    }
  });
  syncTx();
}

/**
 * Rebuild the entire `note_links` table from scratch.
 */
export function rebuildAllNoteLinks(): void {
  const db = getDb();
  const allNotes = db
    .select({ id: schema.notes.id })
    .from(schema.notes)
    .all();

  db.delete(schema.noteLinks).run();
  for (const n of allNotes) {
    syncNoteLinksForNote(n.id);
  }
}

const initializedDbs = new WeakSet<object>();
// v2: always rebuild once. The previous heuristic skipped the rebuild whenever
// any link row already existed (e.g. a new note was created first after an
// upgrade), leaving links of pre-existing notes permanently missing.
const LINKS_BACKFILL_SETTING_KEY = "vault_note_links_initialized_v2";

/**
 * One-time backfill of `note_links` for pre-0004 notes that existed before Vault migration.
 */
export function ensureNoteLinksInitialized(): void {
  const sqlite = getSqlite();
  if (initializedDbs.has(sqlite)) return;
  const db = getDb();
  const flag = db
    .select({ value: schema.appSettings.value })
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, LINKS_BACKFILL_SETTING_KEY))
    .get();
  if (flag) {
    initializedDbs.add(sqlite);
    return;
  }

  const tx = sqlite.transaction(() => {
    rebuildAllNoteLinks();
    db.insert(schema.appSettings)
      .values({
        key: LINKS_BACKFILL_SETTING_KEY,
        value: "1",
        updatedAt: Date.now(),
      })
      .onConflictDoNothing()
      .run();
  });
  tx();
  initializedDbs.add(sqlite);
}

/**
 * Rewrite [[OldTitle]] -> [[NewTitle]] across all notes linking to `noteId`.
 * Returns both the count and IDs of updated linking notes.
 */
export function updateIncomingLinksOnRenameDetailed(
  noteId: string,
  oldTitle: string,
  newTitle: string
): { updatedCount: number; updatedNoteIds: string[] } {
  const normOld = normalizeNoteKey(oldTitle);
  const normNew = normalizeNoteKey(newTitle);
  if (!normOld || !normNew || normOld === normNew) {
    return { updatedCount: 0, updatedNoteIds: [] };
  }

  const db = getDb();
  const incomingLinks = db
    .select({ sourceNoteId: schema.noteLinks.sourceNoteId })
    .from(schema.noteLinks)
    .where(eq(schema.noteLinks.targetNoteId, noteId))
    .all();

  const sourceIds = Array.from(new Set(incomingLinks.map((l) => l.sourceNoteId)));
  const updatedNoteIds: string[] = [];

  for (const srcId of sourceIds) {
    const src = db
      .select({ id: schema.notes.id, content: schema.notes.content })
      .from(schema.notes)
      .where(eq(schema.notes.id, srcId))
      .get();
    if (!src) continue;

    const { content: nextContent, changed } = renameWikilinksInContent(
      src.content,
      oldTitle,
      newTitle
    );
    if (changed) {
      db.update(schema.notes)
        .set({ content: nextContent, updatedAt: Date.now() })
        .where(eq(schema.notes.id, srcId))
        .run();
      syncNoteLinksForNote(srcId);
      updatedNoteIds.push(srcId);
    }
  }

  return { updatedCount: updatedNoteIds.length, updatedNoteIds };
}

/**
 * Rewrite [[OldTitle]] -> [[NewTitle]] across all notes linking to `noteId`.
 */
export function updateIncomingLinksOnRename(
  noteId: string,
  oldTitle: string,
  newTitle: string
): number {
  return updateIncomingLinksOnRenameDetailed(noteId, oldTitle, newTitle)
    .updatedCount;
}

export function getLinkCountsByNote() {
  ensureNoteLinksInitialized();
  return queryLinkCountsByNote();
}

export function getNoteBacklinksAndOutgoing(noteId: string) {
  ensureNoteLinksInitialized();
  return queryNoteBacklinksAndOutgoing(noteId);
}
