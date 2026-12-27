import { extractWikiLinks, normalizeNoteKey } from "@/lib/notes/wikilink-parser";

export function* resolveLinkTargets(
  source: { content: string; documentId: string | null },
  titleMap: Map<string, string>, validDocIds: Set<string>
) {
  const parsedLinks = extractWikiLinks(source.content);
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

    yield { link, targetNoteId, targetDocId, targetHeading };
  }
}
