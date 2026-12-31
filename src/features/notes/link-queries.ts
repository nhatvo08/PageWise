import { and, desc, eq, isNull, ne } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import { maskCodeRegions, normalizeNoteKey } from "@/lib/notes/wikilink-parser";
import { ApiError } from "@/shared/api/route-handler";
import type {
  BacklinkMention,
  NoteLinkType,
  OutgoingLinkSummary,
  UnlinkedMention,
} from "@/contracts";

/**
 * Get deduplicated backlink counts and outgoing link counts keyed by noteId.
 */
export function queryLinkCountsByNote(): {
  backlinks: Map<string, number>;
  outgoing: Map<string, number>;
} {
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
export function queryNoteBacklinksAndOutgoing(noteId: string): {
  linkedMentions: BacklinkMention[];
  unlinkedMentions: UnlinkedMention[];
  outgoingLinks: OutgoingLinkSummary[];
} {
  const db = getDb();
  const target = db
    .select({
      id: schema.notes.id,
      title: schema.notes.title,
      aliasesJson: schema.notes.aliasesJson,
    })
    .from(schema.notes)
    .where(and(eq(schema.notes.id, noteId), isNull(schema.notes.deletedAt)))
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
    .where(and(ne(schema.notes.id, noteId), isNull(schema.notes.deletedAt)))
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
