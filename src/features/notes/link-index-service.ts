import { and, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { getDb, getSqlite, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { ApiError } from "@/shared/api/route-handler";
import type {
  BacklinkMention,
  NoteLinkType,
  OutgoingLinkSummary,
  UnlinkedMention,
} from "@/contracts";
import {
  extractWikiLinks,
  maskCodeRegions,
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

  // 1. Replace outgoing links for this note
  db.delete(schema.noteLinks)
    .where(eq(schema.noteLinks.sourceNoteId, noteId))
    .run();

  const parsedLinks = extractWikiLinks(source.content);
  const now = Date.now();
  const seenKey = new Set<string>();

  for (const link of parsedLinks) {
    let targetNoteId: string | null = null;
    let targetDocId: string | null = null;
    const normTitle = normalizeNoteKey(link.targetTitle);

    if (link.linkType === "wikilink" || link.linkType === "embed") {
      targetNoteId = titleMap.get(normTitle) ?? null;
    } else if (link.linkType === "doc_ref") {
      if (link.targetDocId && validDocIds.has(link.targetDocId)) {
        targetDocId = link.targetDocId;
      }
    } else if (link.linkType === "unit_ref") {
      if (source.documentId && validDocIds.has(source.documentId)) {
        targetDocId = source.documentId;
      }
    }

    const targetHeading =
      link.linkType === "unit_ref" && link.unitIndex !== null
        ? String(link.unitIndex)
        : link.targetHeading;

    const dedup = `${link.linkType}|${targetNoteId || ""}|${targetDocId || ""}|${normTitle}|${targetHeading}|${link.line}`;
    if (seenKey.has(dedup)) continue;
    seenKey.add(dedup);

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

/**
 * Get deduplicated backlink counts and outgoing link counts keyed by noteId.
 */
export function getLinkCountsByNote(): {
  backlinks: Map<string, number>;
  outgoing: Map<string, number>;
} {
  ensureNoteLinksInitialized();
  const db = getDb();
  const rows = db
    .select({
      sourceNoteId: schema.noteLinks.sourceNoteId,
      targetNoteId: schema.noteLinks.targetNoteId,
      targetDocId: schema.noteLinks.targetDocId,
      targetTitle: schema.noteLinks.targetTitle,
      linkType: schema.noteLinks.linkType,
    })
    .from(schema.noteLinks)
    .all();

  const backlinks = new Map<string, number>();
  const outgoing = new Map<string, number>();
  const seenBacklinkPairs = new Set<string>();
  const seenOutgoingPairs = new Set<string>();

  for (const r of rows) {
    if (
      r.linkType === "wikilink" ||
      r.linkType === "embed" ||
      r.linkType === "doc_ref"
    ) {
      if (r.targetNoteId !== r.sourceNoteId) {
        const targetKey =
          r.targetNoteId ||
          r.targetDocId ||
          `ghost:${normalizeNoteKey(r.targetTitle)}`;
        const outPair = `${r.sourceNoteId}->${r.linkType}:${targetKey}`;
        if (!seenOutgoingPairs.has(outPair)) {
          seenOutgoingPairs.add(outPair);
          outgoing.set(r.sourceNoteId, (outgoing.get(r.sourceNoteId) || 0) + 1);
        }
      }
    }
    if (r.targetNoteId && r.targetNoteId !== r.sourceNoteId) {
      const pair = `${r.sourceNoteId}->${r.targetNoteId}`;
      if (!seenBacklinkPairs.has(pair)) {
        seenBacklinkPairs.add(pair);
        backlinks.set(r.targetNoteId, (backlinks.get(r.targetNoteId) || 0) + 1);
      }
    }
  }

  return { backlinks, outgoing };
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function stripNonProseForMentionScan(line: string): string {
  return line
    .replace(/!?\[\[[^\[\]\n]*\]\]/g, " ")
    .replace(/!?\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/https?:\/\/\S+/g, " ");
}

/**
 * Compute full Backlinks Inspector payload for a note.
 */
export function getNoteBacklinksAndOutgoing(noteId: string): {
  linkedMentions: BacklinkMention[];
  unlinkedMentions: UnlinkedMention[];
  outgoingLinks: OutgoingLinkSummary[];
} {
  ensureNoteLinksInitialized();
  const db = getDb();
  const target = db
    .select({
      id: schema.notes.id,
      title: schema.notes.title,
      aliasesJson: schema.notes.aliasesJson,
    })
    .from(schema.notes)
    .where(eq(schema.notes.id, noteId))
    .get();

  if (!target) {
    throw new ApiError(404, "Note not found");
  }

  // 1. Outgoing links (deduplicated by target + heading + linkType)
  const rawOutgoing = db
    .select()
    .from(schema.noteLinks)
    .where(eq(schema.noteLinks.sourceNoteId, noteId))
    .all();

  const seenOut = new Set<string>();
  const outgoingLinks: OutgoingLinkSummary[] = [];
  for (const r of rawOutgoing) {
    if (r.targetNoteId === noteId) continue;
    const key = `${r.linkType}|${r.targetNoteId || ""}|${r.targetDocId || ""}|${normalizeNoteKey(r.targetTitle)}|${r.targetHeading}`;
    if (seenOut.has(key)) continue;
    seenOut.add(key);
    outgoingLinks.push({
      id: r.id,
      targetNoteId: r.targetNoteId,
      targetDocId: r.targetDocId,
      targetTitle: r.targetTitle,
      targetHeading: r.targetHeading,
      alias: r.alias,
      linkType: r.linkType as NoteLinkType,
      isResolved: Boolean(r.targetNoteId || r.targetDocId),
    });
  }

  // 2. Linked mentions (backlinks)
  const rawIncoming = db
    .select()
    .from(schema.noteLinks)
    .where(eq(schema.noteLinks.targetNoteId, noteId))
    .orderBy(desc(schema.noteLinks.createdAt))
    .all();

  const allNotes = db
    .select({
      id: schema.notes.id,
      title: schema.notes.title,
      content: schema.notes.content,
      folderId: schema.notes.folderId,
      documentId: schema.notes.documentId,
      updatedAt: schema.notes.updatedAt,
    })
    .from(schema.notes)
    .where(ne(schema.notes.id, noteId))
    .all();

  const noteMap = new Map(allNotes.map((n) => [n.id, n]));
  const linkedSourceIds = new Set<string>();
  const linkedMentions: BacklinkMention[] = [];

  for (const link of rawIncoming) {
    if (link.sourceNoteId === noteId) continue;
    if (linkedSourceIds.has(link.sourceNoteId)) continue;
    const src = noteMap.get(link.sourceNoteId);
    if (!src) continue;
    linkedSourceIds.add(src.id);
    linkedMentions.push({
      linkId: link.id,
      sourceNoteId: src.id,
      sourceTitle: src.title || "Untitled",
      sourceFolderId: src.folderId,
      sourceDocumentId: src.documentId,
      linkType: link.linkType as NoteLinkType,
      targetHeading: link.targetHeading,
      contextSnippet: link.contextSnippet,
      updatedAt: src.updatedAt,
    });
  }

  // 3. Unlinked mentions with Unicode word boundaries & code/link masking
  const terms = Array.from(
    new Set(
      [target.title, ...safeJsonParse<string[]>(target.aliasesJson, [])]
        .map((t) => t.trim())
        .filter((t) => t.length >= 3)
    )
  );

  const unlinkedMentions: UnlinkedMention[] = [];
  if (terms.length > 0) {
    const regexes = terms.map((term) => ({
      term,
      re: new RegExp(
        `(?<![\\p{L}\\p{N}_])${escapeRegExp(term)}(?![\\p{L}\\p{N}_])`,
        "iu"
      ),
    }));

    for (const candidate of allNotes) {
      if (linkedSourceIds.has(candidate.id)) continue;
      const maskedContent = maskCodeRegions(candidate.content);
      const rawLines = candidate.content.split(/\r?\n/);
      const maskedLines = maskedContent.split(/\r?\n/);
      let matched: { term: string; snippet: string } | null = null;

      for (let i = 0; i < maskedLines.length; i++) {
        const stripped = stripNonProseForMentionScan(maskedLines[i]);
        if (!stripped.trim()) continue;
        for (const { term, re } of regexes) {
          if (re.test(stripped)) {
            matched = {
              term,
              snippet: (rawLines[i] || "").trim().slice(0, 200),
            };
            break;
          }
        }
        if (matched) break;
      }

      if (matched) {
        unlinkedMentions.push({
          sourceNoteId: candidate.id,
          sourceTitle: candidate.title || "Untitled",
          matchedTerm: matched.term,
          contextSnippet: matched.snippet,
          updatedAt: candidate.updatedAt,
        });
      }
      if (unlinkedMentions.length >= 25) break;
    }
  }

  return { linkedMentions, unlinkedMentions, outgoingLinks };
}
