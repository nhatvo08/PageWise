import crypto from "crypto";
import fs from "fs";
import path from "path";
import type Database from "better-sqlite3";
import type { ImageOcclusionData } from "@/contracts";
import { hasClozeSyntax } from "./cloze";
import {
  type ApkgFlashcardInput,
  buildAnkiModels,
  buildOcclusionHtml,
  formatTextForAnkiHtml,
  MODEL_BASIC_ID,
  MODEL_CLOZE_ID,
} from "./anki-models";

const FIELD_SEPARATOR = "\u001f";

interface MediaFileEntry {
  index: number;
  fileName: string;
  buffer: Buffer;
}

export const ANKI_COLLECTION_SCHEMA_SQL = `
  CREATE TABLE col (
    id integer primary key,
    crt integer not null,
    mod integer not null,
    scm integer not null,
    ver integer not null,
    dty integer not null,
    usn integer not null,
    ls integer not null,
    conf text not null,
    models text not null,
    decks text not null,
    dconf text not null,
    tags text not null
  );
  CREATE TABLE notes (
    id integer primary key,
    guid text not null,
    mid integer not null,
    mod integer not null,
    usn integer not null,
    tags text not null,
    flds text not null,
    sfld text not null,
    csum integer not null,
    flags integer not null,
    data text not null
  );
  CREATE TABLE cards (
    id integer primary key,
    nid integer not null,
    did integer not null,
    ord integer not null,
    mod integer not null,
    usn integer not null,
    type integer not null,
    queue integer not null,
    due integer not null,
    ivl integer not null,
    factor integer not null,
    reps integer not null,
    lapses integer not null,
    left integer not null,
    odue integer not null,
    odid integer not null,
    flags integer not null,
    data text not null
  );
  CREATE TABLE revlog (
    id integer primary key,
    cid integer not null,
    usn integer not null,
    ease integer not null,
    ivl integer not null,
    lastIvl integer not null,
    factor integer not null,
    time integer not null,
    type integer not null
  );
  CREATE TABLE graves (
    usn integer not null,
    oid integer not null,
    type integer not null
  );
  CREATE INDEX ix_notes_usn ON notes (usn);
  CREATE INDEX ix_cards_usn ON cards (usn);
  CREATE INDEX ix_revlog_usn ON revlog (usn);
  CREATE INDEX ix_cards_nid ON cards (nid);
  CREATE INDEX ix_cards_sched ON cards (did, queue, due);
  CREATE INDEX ix_revlog_cid ON revlog (cid);
  CREATE INDEX ix_notes_csum ON notes (csum);
`;

function ankiFieldChecksum(firstField: string): number {
  const stripped = firstField.replace(/<[^>]+>/g, "");
  const hex = crypto
    .createHash("sha1")
    .update(stripped, "utf8")
    .digest("hex")
    .slice(0, 8);
  return parseInt(hex, 16);
}

function makeAnkiGuid(seed: string): string {
  return crypto
    .createHash("sha1")
    .update(seed, "utf8")
    .digest("base64url")
    .slice(0, 10);
}

function sanitizeTag(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^a-zA-Z0-9_\p{L}-]/gu, "")
    .slice(0, 48);
}

function extractClozeOrdinals(front: string): number[] {
  const found = new Set<number>();
  const re = /\{\{c(\d+)::/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(front)) !== null) {
    const n = Number(m[1]);
    if (Number.isInteger(n) && n >= 1) found.add(n);
  }
  return found.size > 0 ? Array.from(found).sort((a, b) => a - b) : [1];
}

export function createAssetRegistry(assetsDir?: string) {
  const mediaFiles: MediaFileEntry[] = [];
  const mediaIndexByFile = new Map<string, number>();

  const registerAsset = (assetUrl: string): string | null => {
    if (!assetsDir) return null;
    const baseName = path.posix.basename(assetUrl.replace(/\\/g, "/"));
    if (!baseName || baseName === "." || baseName === "..") return null;

    if (mediaIndexByFile.has(baseName)) {
      return baseName;
    }

    const diskPath = path.join(assetsDir, baseName);
    if (!fs.existsSync(diskPath)) return null;
    const buf = fs.readFileSync(diskPath);
    const idx = mediaFiles.length;
    mediaFiles.push({ index: idx, fileName: baseName, buffer: buf });
    mediaIndexByFile.set(baseName, idx);
    return baseName;
  };

  return { mediaFiles, registerAsset };
}

export function insertAnkiCollectionRow(
  sqlite: Database.Database,
  params: { deckId: number; deckName: string; nowMs: number; nowSec: number }
) {
  const { deckId, deckName, nowMs, nowSec } = params;
  const models = buildAnkiModels(nowSec, deckId);
  const decks = {
    "1": {
      id: 1,
      name: "Default",
      mod: nowSec,
      usn: -1,
      lrnToday: [0, 0],
      revToday: [0, 0],
      newToday: [0, 0],
      timeToday: [0, 0],
      collapsed: false,
      browserCollapsed: false,
      desc: "",
      dyn: 0,
      conf: 1,
      extendNew: 10,
      extendRev: 50,
    },
    [String(deckId)]: {
      id: deckId,
      name: deckName,
      mod: nowSec,
      usn: -1,
      lrnToday: [0, 0],
      revToday: [0, 0],
      newToday: [0, 0],
      timeToday: [0, 0],
      collapsed: false,
      browserCollapsed: false,
      desc: "Exported from PageWise",
      dyn: 0,
      conf: 1,
      extendNew: 10,
      extendRev: 50,
    },
  };

  const dconf = {
    "1": {
      id: 1,
      name: "Default",
      mod: 0,
      usn: 0,
      maxTaken: 60,
      autoplay: true,
      timer: 0,
      replayq: true,
      new: {
        bury: true,
        delays: [1, 10],
        initialFactor: 2500,
        ints: [1, 4, 7],
        order: 1,
        perDay: 20,
      },
      rev: {
        bury: true,
        ease4: 1.3,
        fuzz: 0.05,
        ivlFct: 1,
        maxIvl: 36500,
        perDay: 200,
      },
      lapse: {
        delays: [10],
        leechAction: 0,
        leechFails: 8,
        minInt: 1,
        mult: 0,
      },
    },
  };

  const conf = {
    activeDecks: [deckId],
    curDeck: deckId,
    newSpread: 0,
    collapseTime: 1200,
    timeLim: 0,
    estTimes: true,
    dueCounts: true,
    curModel: String(MODEL_BASIC_ID),
    nextPos: 1,
    sortType: "noteFld",
    sortBackwards: false,
    addToCur: true,
  };

  sqlite
    .prepare(
      `INSERT INTO col (id, crt, mod, scm, ver, dty, usn, ls, conf, models, decks, dconf, tags)
       VALUES (1, ?, ?, ?, 11, 0, 0, 0, ?, ?, ?, ?, '{}')`
    )
    .run(
      nowSec,
      nowMs,
      nowMs,
      JSON.stringify(conf),
      JSON.stringify(models),
      JSON.stringify(decks),
      JSON.stringify(dconf)
    );
}

function buildFlashcardFields(
  card: ApkgFlashcardInput,
  registerAsset: (assetUrl: string) => string | null
) {
  const isCloze = card.cardType === "cloze" || hasClozeSyntax(card.front);
  let occlusionData: ImageOcclusionData | null = null;
  if (card.cardType === "image_occlusion" && card.occlusionJson) {
    try {
      occlusionData = JSON.parse(card.occlusionJson) as ImageOcclusionData;
    } catch {
      occlusionData = null;
    }
  }

  let mid = MODEL_BASIC_ID;
  let field1 = "";
  let field2 = "";
  let cardOrds = [0];

  if (occlusionData) {
    const mediaFile = registerAsset(occlusionData.imageAssetUrl);
    if (mediaFile) {
      field1 = buildOcclusionHtml(
        occlusionData,
        mediaFile,
        false,
        formatTextForAnkiHtml(card.front)
      );
      field2 = buildOcclusionHtml(
        occlusionData,
        mediaFile,
        true,
        formatTextForAnkiHtml(card.back)
      );
    } else {
      field1 = formatTextForAnkiHtml(card.front);
      field2 = formatTextForAnkiHtml(card.back);
    }
  } else if (isCloze) {
    mid = MODEL_CLOZE_ID;
    field1 = formatTextForAnkiHtml(card.front);
    field2 = formatTextForAnkiHtml(card.back);
    cardOrds = extractClozeOrdinals(card.front).map((n) => n - 1);
  } else {
    field1 = formatTextForAnkiHtml(card.front);
    field2 = formatTextForAnkiHtml(card.back);
  }

  return { mid, field1, field2, cardOrds };
}

export function insertFlashcardsIntoSqlite(
  sqlite: Database.Database,
  params: {
    deckId: number;
    deckName: string;
    nowMs: number;
    nowSec: number;
    flashcards: ApkgFlashcardInput[];
    registerAsset: (assetUrl: string) => string | null;
  }
) {
  const { deckId, deckName, nowMs, nowSec, flashcards, registerAsset } = params;
  const insertNote = sqlite.prepare(
    `INSERT INTO notes (id, guid, mid, mod, usn, tags, flds, sfld, csum, flags, data)
     VALUES (?, ?, ?, ?, -1, ?, ?, ?, ?, 0, '')`
  );
  const insertCard = sqlite.prepare(
    `INSERT INTO cards (id, nid, did, ord, mod, usn, type, queue, due, ivl, factor, reps, lapses, left, odue, odid, flags, data)
     VALUES (?, ?, ?, ?, ?, -1, 0, 0, ?, 0, 0, 0, 0, 0, 0, 0, 0, '')`
  );

  let noteIdCounter = nowMs;
  let cardIdCounter = nowMs + 100_000;
  let dueCounter = 1;
  const deckTag = sanitizeTag(deckName) || "pagewise";

  const insertAll = sqlite.transaction(() => {
    for (const card of flashcards) {
      const { mid, field1, field2, cardOrds } = buildFlashcardFields(
        card,
        registerAsset
      );

      const nid = ++noteIdCounter;
      const unitTag = card.unitLabel ? sanitizeTag(card.unitLabel) : "";
      const tags = ` pagewise ${deckTag}${unitTag ? ` ${unitTag}` : ""} `;
      const flds = `${field1}${FIELD_SEPARATOR}${field2}`;
      const sfld = field1.replace(/<[^>]+>/g, "").slice(0, 120);

      insertNote.run(
        nid,
        makeAnkiGuid(`${card.id}:${nid}`),
        mid,
        nowSec,
        tags,
        flds,
        sfld,
        ankiFieldChecksum(field1)
      );

      for (const ord of cardOrds) {
        insertCard.run(
          ++cardIdCounter,
          nid,
          deckId,
          ord,
          nowSec,
          dueCounter++
        );
      }
    }
  });

  insertAll();
}
