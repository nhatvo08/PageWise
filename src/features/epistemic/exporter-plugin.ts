import { sovereigntyExporterRegistry } from "@/core";
import { getDb, schema } from "@/db";

const EPISTEMIC_EXPORTER_ID = "epistemic-cognitive-augmentation";

export function ensureEpistemicExporterRegistered(): void {
  if (sovereigntyExporterRegistry.has(EPISTEMIC_EXPORTER_ID)) return;
  sovereigntyExporterRegistry.register({
    id: EPISTEMIC_EXPORTER_ID,
    description:
      "Cognitive Augmentation & Independent Thinking: structured epistemic critiques (JSONL) and Cognitive Independence ledger (JSONL).",
    order: 40,
    exportFiles() {
      const db = getDb();
      const analyses = db.select().from(schema.epistemicAnalyses).all();
      const indepEvents = db
        .select()
        .from(schema.cognitiveIndependenceEvents)
        .all();

      const aJsonl = analyses.map((r) => JSON.stringify(r)).join("\n");
      const iJsonl = indepEvents.map((r) => JSON.stringify(r)).join("\n");
      return [
        { relPath: "epistemic-analyses.jsonl", content: aJsonl ? `${aJsonl}\n` : "" },
        {
          relPath: "cognitive-independence.jsonl",
          content: iJsonl ? `${iJsonl}\n` : "",
        },
      ];
    },
  });
}
