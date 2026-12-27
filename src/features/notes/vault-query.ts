import type { NoteFolderItem, NoteItem } from "@/contracts";
import { extractWikiLinks, maskCodeRegions } from "@/lib/notes/wikilink-parser";

function fold(text: string) {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase();
}

const operator = /^(file|path|tag|alias|content|property|link|task|is):(.+)$/i;

function parseTerms(query: string) {
  const tokens = query.match(/(?:[^\s"]|"[^"]*"?)+/g) ?? [];
  return tokens.map((token) => {
    const negative = token.startsWith("-") && token.length > 1;
    const raw = (negative ? token.slice(1) : token).replaceAll('"', "");
    const op = operator.exec(raw);
    return { negative, field: op?.[1].toLowerCase(), value: fold(op?.[2] ?? raw) };
  }).filter((term) => term.value);
}

export function usesVaultFilters(query: string) {
  return query.includes('"') || parseTerms(query).some((term) => term.field || term.negative);
}

export function noteFolderPath(folderId: string | null, folders: Map<string, NoteFolderItem>) {
  const parts: string[] = [];
  const seen = new Set<string>();
  while (folderId && !seen.has(folderId)) {
    seen.add(folderId);
    const folder = folders.get(folderId);
    if (!folder) break;
    parts.push(folder.name);
    folderId = folder.parentId;
  }
  return parts.reverse().join("/");
}

export function findNoteTasks(content: string) {
  const lines = content.split(/\r?\n/);
  return maskCodeRegions(content).split(/\r?\n/).flatMap((line, index) => {
    const match = /^\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+\[([ xX])\](?=\s|$)/.exec(line);
    if (!match) return [];
    return [{ line: index + 1, done: match[1] !== " ", text: lines[index].slice(match[0].length).trim() }];
  });
}

export function searchVault(notes: NoteItem[], folders: NoteFolderItem[], query: string) {
  const terms = parseTerms(query);
  const byId = new Map(folders.map((f) => [f.id, f]));
  return notes.filter((note) => {
    let content: string | undefined;
    let tasks: ReturnType<typeof findNoteTasks> | undefined;
    let links: ReturnType<typeof extractWikiLinks> | undefined;
    function matches({ field, value }: typeof terms[number]) {
      switch (field) {
        case "file": return fold(note.title).includes(value);
        case "path": return fold(noteFolderPath(note.folderId, byId) + "/" + note.title + ".md").includes(value);
        case "alias": return note.aliases.some((alias) => fold(alias).includes(value));
        case "tag": {
          const tag = value.replace(/^#/, "");
          return note.tags.some((raw) => {
            const key = fold(raw).replace(/^#/, "");
            return key === tag || key.startsWith(tag + "/");
          });
        }
        case "property": {
          const [key, ...rest] = value.split("=");
          return Object.entries(note.properties).some(([k, v]) =>
            fold(k) === key && (!rest.length || fold(v) === rest.join("=")));
        }
        case "task":
          tasks ??= findNoteTasks(note.content);
          return tasks.some((t) => value === "any" || value === (t.done ? "done" : "open"));
        case "link":
          links ??= extractWikiLinks(note.content);
          return links.some((l) => (l.linkType === "wikilink" || l.linkType === "embed") &&
            fold(l.targetTitle) === value);
        case "is":
          return (value === "pinned" && note.isPinned) ||
            (value === "daily" && Boolean(note.dailyDate)) ||
            (value === "linked" && Boolean(note.documentId));
        case "content": return (content ??= fold(note.content)).includes(value);
        default:
          return fold([note.title, ...note.tags, ...note.aliases, note.documentTitle].join(" ")).includes(value)
            || (content ??= fold(note.content)).includes(value);
      }
    }
    return terms.length > 0 && terms.every((term) => matches(term) !== term.negative);
  });
}
