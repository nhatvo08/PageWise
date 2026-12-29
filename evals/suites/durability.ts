import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { getDb, getSqlite, getUploadsDir, schema } from "@/db";
import { createDataBackupZip, inspectBackupZip, restoreDataBackupZip } from "@/features/settings/server";
import { ensureMemoryExporterRegistered, restoreNoteRevision } from "@/features/memory/server";
import { exportOpenKnowledgeBundle, importOpenKnowledgeBundle } from "@/features/sovereignty/server";
import { isolated } from "../core/isolated";
import { Evidence } from "../core/evidence";
import type { EvalSuite } from "../core";

const documentId = "legacy";
const dates = { createdAt: 123, updatedAt: 456 };

function seedHistory() {
  const db = getDb();
  db.insert(schema.highlights).values({ id: "highlight", documentId, selectedText: "Hàng đợi", ...dates }).run();
  db.insert(schema.notes).values({ id: "note", documentId, title: "Learning", content: "FIFO",
    provenanceOrigin: "ai_verified_by_human", privacyMode: "local_only",
    propertiesJson: JSON.stringify({ highlightId: "highlight" }), ...dates }).run();
  db.insert(schema.noteRevisions).values({ id: "revision", noteId: "note", content: "LIFO", contentHash: "snapshot", ...dates }).run();
  for (const id of ["queue", "bfs"]) {
    db.insert(schema.concepts).values({ id, documentId, slug: id, title: id, masteryTier: "practicing", ...dates }).run();
  }
  db.insert(schema.conceptEdges).values({ id: "edge", sourceConceptId: "queue", targetConceptId: "bfs",
    relationType: "prerequisite", ...dates }).run();
  db.insert(schema.flashcards).values({ id: "card", documentId, highlightId: "highlight", conceptId: "queue",
    front: "Queue?", back: "FIFO", dueAt: 123, ...dates }).run();
  db.insert(schema.flashcardReviews).values({ id: "review", documentId, flashcardId: "card", rating: "good",
    stateBefore: 0, stateAfter: 1, difficultyAfter: 3, stabilityAfter: 1, scheduledDays: 1, reviewedAt: 789 }).run();
  db.insert(schema.learningEvidenceEvents).values({ id: "event", documentId, conceptId: "queue",
    eventType: "flashcard_review", outcomeScore: 1, ...dates }).run();
  db.insert(schema.knowledgeClaims).values({ id: "claim", statement: "FIFO", originDocumentId: documentId,
    originNoteId: "note", conceptId: "queue", revisionCount: 1, ...dates }).run();
  db.insert(schema.claimRevisions).values({ id: "change", claimId: "claim", previousStatement: "LIFO",
    newStatement: "FIFO", previousConfidence: 0.3, newConfidence: 0.9, previousStance: "tentative",
    newStance: "believe", ...dates }).run();
}

function snapshot() {
  const db = getDb();
  return Object.fromEntries([
    schema.documents, schema.notes, schema.highlights, schema.noteRevisions, schema.concepts,
    schema.conceptEdges, schema.learningEvidenceEvents, schema.flashcards, schema.flashcardReviews,
    schema.knowledgeClaims, schema.claimRevisions,
  ].map((table, index) => [index, JSON.stringify(db.select().from(table).orderBy(table.id).all())]));
}

export const durabilitySuite: EvalSuite = {
  id: "durability", name: "Legacy migration, ZIP restore and knowledge relationships",
  pillar: "integrity", minTier: "standard", description: "Compare full rows, foreign keys, files and revision history.",
  async run(ctx) {
    const e = new Evidence(this);
    return isolated(async dir => {
      const migrations = path.join(ctx.rootDir, "drizzle");
      const first = fs.readdirSync(migrations).find(x => /^0000.*\.sql$/.test(x))!;
      const old = new Database(path.join(dir, "pagewise.db"));
      try {
        old.exec(fs.readFileSync(path.join(migrations, first), "utf8"));
        old.prepare("INSERT INTO documents(id,title,file_type,file_name,file_path,created_at,last_opened_at) VALUES(?,?,?,?,?,?,?)")
          .run(documentId, "Hàng đợi", "md", "queue.md", "queue.md", 123, 456);
      } finally { old.close(); }
      const doc = getDb().select().from(schema.documents).get();
      const journal = JSON.parse(fs.readFileSync(path.join(migrations, "meta", "_journal.json"), "utf8"));
      e.check("data.migration", doc?.title === "Hàng đợi" && doc.privacyMode === "standard" &&
        getSqlite().prepare("SELECT count(*) FROM __drizzle_migrations").pluck().get() === journal.entries.length);
      const raw = () => path.join(getUploadsDir(), "queue.md");
      fs.writeFileSync(raw(), "FIFO");
      seedHistory();
      const original = snapshot();
      const compare = (phase: string) => {
        const actual = snapshot();
        const lost = Object.keys(original).filter(k => original[k] !== actual[k]);
        e.metric("data." + phase + "_changed_tables", lost.length, "tables", "lower");
        e.check("data." + phase, !lost.length && fs.readFileSync(raw(), "utf8") === "FIFO" &&
          getSqlite().pragma("integrity_check", { simple: true }) === "ok" && !getSqlite().prepare("PRAGMA foreign_key_check").all().length,
          "Changed table indices " + lost.join(","));
      };
      const zip = await createDataBackupZip();
      for (const [index, broken] of [zip.subarray(0, zip.length / 2), Buffer.from("bad zip")].entries()) {
        const rejected = await inspectBackupZip(broken).then(() => false, () => true);
        e.check("data.corrupt_backup_" + index, rejected);
      }
      getSqlite().exec("DELETE FROM flashcards");
      fs.writeFileSync(raw(), "lost");
      await restoreDataBackupZip(zip);
      compare("backup_restore");
      const targetDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eval-ledger-"));
      try {
        ensureMemoryExporterRegistered();
        exportOpenKnowledgeBundle({ targetDir });
        await isolated(async () => {
          importOpenKnowledgeBundle({ targetDir, dryRun: true });
          e.check("data.dry_run", !getDb().select().from(schema.documents).get());
          importOpenKnowledgeBundle({ targetDir, dryRun: false });
          compare("bundle_import");
          importOpenKnowledgeBundle({ targetDir, dryRun: false });
          compare("repeat_import");
          e.check("data.restore_revision", restoreNoteRevision("note", "revision").content === "LIFO");
        });
      } finally { fs.rmSync(targetDir, { recursive: true, force: true }); }
      return e.finish();
    });
  },
};
