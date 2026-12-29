import { sovereigntyExporterRegistry } from "@/core";
import { getDb, schema } from "@/db";

const MEMORY_EXPORTER_ID = "personal-intellectual-memory";

/**
 * Registers Pillar 1 (Personal Intellectual Memory) as a `pwkb-v1` Open Knowledge
 * Bundle exporter plugin so claims, belief evolution revisions, acquisition contexts,
 * note revision history, and epistemic knowledge edges are always included and
 * SHA-256 verified in every 20-year open export.
 */
export function ensureMemoryExporterRegistered(): void {
  if (sovereigntyExporterRegistry.has(MEMORY_EXPORTER_ID)) return;

  sovereigntyExporterRegistry.register({
    id: MEMORY_EXPORTER_ID,
    description:
      "Personal Intellectual Memory: knowledge claims, append-only belief evolution & correction log (JSONL), acquisition contexts, note revisions (JSONL), and epistemic knowledge edges.",
    order: 20,
    exportFiles() {
      const db = getDb();
      const claims = db.select().from(schema.knowledgeClaims).all();
      const revisions = db.select().from(schema.claimRevisions).all();
      const contexts = db.select().from(schema.acquisitionContexts).all();
      const edges = db.select().from(schema.knowledgeEdges).all();
      const noteRevs = db.select().from(schema.noteRevisions).all();

      const revJsonl = revisions.map((r) => JSON.stringify(r)).join("\n");
      const noteRevJsonl = noteRevs.map((r) => JSON.stringify(r)).join("\n");

      return [
        {
          relPath: "claims.json",
          content: JSON.stringify(claims, null, 2),
        },
        {
          relPath: "belief-evolution.jsonl",
          content: revJsonl ? `${revJsonl}\n` : "",
        },
        {
          relPath: "acquisition-contexts.json",
          content: JSON.stringify(contexts, null, 2),
        },
        {
          relPath: "knowledge-edges.json",
          content: JSON.stringify(edges, null, 2),
        },
        {
          relPath: "note-revisions.jsonl",
          content: noteRevJsonl ? `${noteRevJsonl}\n` : "",
        },
      ];
    },
  });
}
