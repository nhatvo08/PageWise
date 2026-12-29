import fs from "node:fs";
import path from "node:path";
import { getSqlite, resetDbForTests } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { searchChunksFts } from "@/lib/ai/retrieval";
import type { EvalSuite } from "../core";
import { Evidence } from "../core/evidence";
import { isolated } from "../core/isolated";

function seed(n: number) {
  const db = getSqlite();
  const doc = db.prepare("INSERT INTO documents(id,title,file_type,file_name,file_path,created_at,last_opened_at) VALUES(?,?,'md',?,?,1,1)");
  const chunk = db.prepare("INSERT INTO document_chunks(document_id,chunk_index,unit_index,unit_label,heading,content) VALUES(?,0,1,'Unit','Archive',?)");
  const note = db.prepare("INSERT INTO notes(id,document_id,title,content,created_at,updated_at) VALUES(?,?,'Study',?,1,1)");
  const card = db.prepare("INSERT INTO flashcards(id,document_id,front,back,due_at,created_at) VALUES(?,?,?,?,1,1)");
  db.transaction(() => {
    for (let i = 0; i < n; i++) {
      const id = "book" + i;
      doc.run(id, "Study " + i, id + ".md", id + ".md");
      chunk.run(id, "Index chapter " + i + " on scheduling and retention.");
      for (let j = 0; j < 10; j++) {
        const key = id + "_" + j;
        note.run(key, id, "Notes " + key);
        card.run(key, id, "Review " + key, "Answer " + key);
      }
    }
  })();
}

export const scaleSuite: EvalSuite = {
  id: "scale", name: "Workspace scaling", pillar: "performance", minTier: "nightly",
  description: "Measure SQLite reopen, ingestion, lookup, FTS, RSS, and online backup for four sizes.",
  async run() {
    const e = new Evidence(this);
    for (const n of [10, 100, 1000, 10000]) {
      await isolated(async dir => {
        const prefix = "scale." + n + ".";
        const metric = (name: string, t: number) => {
          const m = e.metric(prefix + name, performance.now() - t, "ms", "lower");
          m.deltaMode = "percent";
          m.warnDelta = 40;
          m.minAbsDelta = 10;
        };
        seed(n);
        resetDbForTests();
        let start = performance.now();
        const db = getSqlite();
        metric("open", start);
        const counts = ["documents", "notes", "flashcards"].map(table => db.prepare("SELECT count(*) FROM " + table).pluck().get());
        e.check(prefix + "counts", counts.join() === [n, n * 10, n * 10].join());
        start = performance.now();
        const doc = await ingestDocument({ fileName: "benchmark.md", buffer: Buffer.from("# Archive\n\nOnline backup preserves study history.") });
        metric("ingest", start);
        start = performance.now();
        const hits = searchChunksFts(doc.id, "backup", 5);
        metric("search", start);
        start = performance.now();
        const rows = db.prepare("SELECT id FROM flashcards WHERE document_id = ? ORDER BY due_at").all("book" + (n - 1));
        metric("query", start);
        const backup = path.join(dir, "snapshot.db");
        start = performance.now();
        await db.backup(backup);
        metric("backup", start);
        e.check(prefix + "data", hits.length > 0 && rows.length === 10 && fs.statSync(backup).size > 0);
        e.metric(prefix + "rss", process.memoryUsage().rss / 1048576, "MiB", "lower");
      });
    }
    return e.finish();
  },
};
