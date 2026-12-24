import path from "node:path";
import { parseObsidianFrontmatter } from "./vault-io-service";
import { normalizeSyncAliases, normalizeSyncTags, folderOfRelPath, serializeNoteToObsidianMd, sha256 } from "./vault-sync-helpers";
import type { prepareSyncFolders } from "./prepareSyncFolders";

type State = ReturnType<typeof prepareSyncFolders>;
type DiskItem = { relPath: string; hash: string; raw: string };

export function matchDiskNote(state: State, diskItem: DiskItem, handledNoteIds: Set<string>) {
  const { noteByRelPath, noteById, manifest, diskByRelLower } = state;
  const parsedFm = parseObsidianFrontmatter(diskItem.raw);
  const pwIdProp = parsedFm.pwId?.trim() || "";
  const relMatchedId = noteByRelPath.get(diskItem.relPath.toLowerCase()) || null;

  // Path identity (from the manifest) wins over the in-file pw_id when the
  // pw_id's own file is still present somewhere else — that is a copy, not
  // a move, and must not hijack the original note. If the pw_id's old path
  // disappeared, the file was moved/renamed and pw_id is the correct match.
  let matchedNoteId: string | null = null;
  if (relMatchedId && !handledNoteIds.has(relMatchedId)) {
    const pwEntry = pwIdProp ? manifest.entries[pwIdProp] : undefined;
    const pwIsUnhandledKnown =
      Boolean(pwIdProp) &&
      !handledNoteIds.has(pwIdProp) &&
      (noteById.has(pwIdProp) || Boolean(pwEntry));
    const pwPathStillOnDisk = Boolean(
      pwEntry && diskByRelLower.has(pwEntry.relPath.toLowerCase())
    );
    if (
      pwIsUnhandledKnown &&
      pwIdProp !== relMatchedId &&
      pwEntry &&
      !pwPathStillOnDisk
    ) {
      matchedNoteId = pwIdProp;
    } else {
      matchedNoteId = relMatchedId;
    }
  } else if (
    !relMatchedId &&
    pwIdProp &&
    !handledNoteIds.has(pwIdProp) &&
    (noteById.has(pwIdProp) || manifest.entries[pwIdProp])
  ) {
    matchedNoteId = pwIdProp;
  }

  const fileBaseTitle = path.posix
    .basename(diskItem.relPath)
    .replace(/\.md$/i, "");
  const relFolder = path.posix.dirname(diskItem.relPath);
  const cleanRelFolder = relFolder === "." ? "" : relFolder;
  return { parsedFm, matchedNoteId, fileBaseTitle, cleanRelFolder };
}

export function diffVaultNote(
  state: State, diskItem: DiskItem, note: State["dbNotes"][number],
  parsedFm: ReturnType<typeof parseObsidianFrontmatter>, fileBaseTitle: string, cleanRelFolder: string
) {
  const { folderPathById, manifest } = state;
  const dbSerialized = serializeNoteToObsidianMd(note);
  const dbHash = sha256(dbSerialized);
  const prevEntry = manifest.entries[note.id];
  const prevDiskHash = prevEntry?.diskHash || "";
  const prevDbHash = prevEntry?.dbHash || "";
  const diskMoved =
    Boolean(prevEntry) &&
    diskItem.relPath.toLowerCase() !== prevEntry.relPath.toLowerCase();
  const diskRenamed =
    Boolean(prevEntry) &&
    path.posix.basename(prevEntry.relPath).toLowerCase() !==
      path.posix.basename(diskItem.relPath).toLowerCase();
  const prevFolderPath = prevEntry
    ? folderOfRelPath(prevEntry.relPath)
    : cleanRelFolder;
  const dbFolderPath = note.folderId
    ? folderPathById.get(note.folderId) || ""
    : "";
  const dbTitleChanged =
    Boolean(prevEntry) &&
    prevEntry.title !== undefined &&
    note.title !== prevEntry.title;
  const dbFolderChanged =
    Boolean(prevEntry) &&
    dbFolderPath.toLowerCase() !== prevFolderPath.toLowerCase();
  const diskTitle =
    (parsedFm.title || "").trim() ||
    (diskRenamed ? fileBaseTitle : note.title) ||
    fileBaseTitle;
  const diskChanged =
    prevDiskHash !== "" ? diskItem.hash !== prevDiskHash : true;
  const dbContentChanged =
    prevDbHash !== "" ? dbHash !== prevDbHash : false;
  const dbChanged =
    dbContentChanged || dbTitleChanged || dbFolderChanged;
  const contentEqual = diskItem.hash === dbHash;
  const carryConflict = Boolean(prevEntry?.conflict);
  return {
    dbSerialized, dbHash, prevEntry, diskMoved, dbFolderPath, dbTitleChanged, dbFolderChanged,
    diskTitle, diskChanged, dbChanged, contentEqual, carryConflict,
  };
}

export function newDiskNote(
  newNoteId: string, folderId: string | null, fileBaseTitle: string, now: number,
  parsedFm: ReturnType<typeof parseObsidianFrontmatter>
) {
  const importedTitle =
    (parsedFm.title || fileBaseTitle || "Untitled").trim().slice(0, 300) ||
    "Untitled";
  const body = parsedFm.body;
  const mergedTags = normalizeSyncTags(parsedFm.tags, body);
  const cleanAliases = normalizeSyncAliases(parsedFm.aliases);
  const category = parsedFm.category || "general";
  const isPinned = parsedFm.isPinned ? 1 : 0;
  const dailyDate = parsedFm.dailyDate || null;
  const propertiesJson = JSON.stringify(parsedFm.properties);

  const newRecord = {
    id: newNoteId,
    documentId: null,
    folderId,
    title: importedTitle,
    content: body,
    category,
    tagsJson: JSON.stringify(mergedTags),
    aliasesJson: JSON.stringify(cleanAliases),
    propertiesJson,
    dailyDate,
    unitIndex: null,
    unitLabel: "",
    isPinned,
    sourceType: "import",
    createdAt: now,
    updatedAt: now,
  };
  return newRecord;
}
