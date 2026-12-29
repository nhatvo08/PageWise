import { sovereigntyExporterRegistry } from "@/core";
import { getDb, schema } from "@/db";

const EFFICACY_EXPORTER_ID = "efficacy-and-higher-order-bloom";

export function ensureEfficacyExporterRegistered(): void {
  if (sovereigntyExporterRegistry.has(EFFICACY_EXPORTER_ID)) return;
  sovereigntyExporterRegistry.register({
    id: EFFICACY_EXPORTER_ID,
    description:
      "Knowledge Mastery v2 & Empirical Efficacy Lab: Higher-Order Bloom (Analyze/Evaluate/Create) submissions (JSONL) and N-of-1 Self-Experiments (JSON).",
    order: 50,
    exportFiles() {
      const db = getDb();
      const submissions = db.select().from(schema.higherOrderSubmissions).all();
      const experiments = db.select().from(schema.learningExperiments).all();
      const subJsonl = submissions.map((s) => JSON.stringify(s)).join("\n");
      return [
        {
          relPath: "higher-order-submissions.jsonl",
          content: subJsonl ? `${subJsonl}\n` : "",
        },
        {
          relPath: "learning-experiments.json",
          content: JSON.stringify(experiments, null, 2),
        },
      ];
    },
  });
}
