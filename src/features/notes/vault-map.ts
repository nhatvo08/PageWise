import type { JsonCanvasData, NoteFolderItem, NoteItem } from "@/contracts";
import { noteFolderPath } from "./vault-query";
import { extractWikiLinks, normalizeNoteKey } from "@/lib/notes/wikilink-parser";

// A linked card renders the current note by ID. No Markdown copy to go stale.
export function buildVaultMap(notes: NoteItem[], folders: NoteFolderItem[], vault = notes): JsonCanvasData {
  const byFolder = new Map(folders.map((f) => [f.id, f]));
  const titles = new Map<string, string | null>();
  const aliases = new Map<string, string | null>();
  const register = (index: typeof titles, raw: string, id: string) => {
    const key = normalizeNoteKey(raw);
    if (!key) return;
    index.set(key, index.has(key) && index.get(key) !== id ? null : id);
  };
  for (const note of vault) {
    register(titles, note.title, note.id);
    for (const alias of note.aliases) register(aliases, alias, note.id);
  }
  const ids = new Map(notes.map((n, i) => [n.id, "note_" + i]));
  const cols = Math.ceil(Math.sqrt(notes.length));
  const nodes = notes.map((n, i) => {
    const path = noteFolderPath(n.folderId, byFolder);
    return {
      id: ids.get(n.id)!, type: "file" as const, pwNoteId: n.id,
      file: [path, n.title || "Note"].filter(Boolean).join("/").slice(0, 497) + ".md",
      x: (i % cols) * 410, y: Math.floor(i / cols) * 305, width: 320, height: 230,
    };
  });
  const edges: JsonCanvasData["edges"] = [];
  for (const note of notes) {
    const seen = new Set<string>();
    for (const link of extractWikiLinks(note.content)) {
      if (link.linkType !== "wikilink" && link.linkType !== "embed") continue;
      const key = normalizeNoteKey(link.targetTitle);
      const target = titles.has(key) ? titles.get(key) : aliases.get(key);
      if (!target || target === note.id || !ids.has(target) || seen.has(target)) continue;
      seen.add(target);
      edges.push({
        id: "link_" + edges.length, fromNode: ids.get(note.id)!, toNode: ids.get(target)!,
        toEnd: "arrow", pwPathStyle: "bezier",
        pwLineStyle: link.linkType === "embed" ? "dashed" : "solid",
      });
    }
  }
  return { nodes, edges };
}
