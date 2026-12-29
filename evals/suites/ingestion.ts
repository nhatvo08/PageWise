import { parseDocumentBuffer } from "@/lib/adapters";
import { included, partition } from "../datasets/benchmark";
import { documents } from "../datasets/documents";
import type { EvalSuite } from "../core";
import { Evidence } from "../core/evidence";

export const ingestionSuite: EvalSuite = {
  id: "document-ingestion", name: "Cross-format document fidelity", minTier: "quick", pillar: "ai_quality",
  description: "Compare PDF, EPUB, DOCX, HTML and Markdown extraction with generated references.",
  async run(ctx) {
    const e = new Evidence(this);
    const failures: string[] = [];
    const observed: Record<string, boolean[]> = {};
    for (let i = 0; i < 50; i++) {
      if (!included(partition(i), ctx.tier)) continue;
      const { start, end, vi, formula, files } = await documents(i);
      const results = [];
      for (const [ext, buffer] of Object.entries(files)) {
        const name = "fixture" + i + "." + ext;
        function record(key: string, passed: boolean) {
          (observed[key] ??= []).push(passed);
          if (!passed) failures.push(name + "/" + key);
        }
        const parsed = await parseDocumentBuffer(buffer, name);
        const text = (ext === "pdf" ? parsed.chunks.map(c => c.content) : parsed.sections.map(s => s.plainText)).join(" ").replace(/\s+/g, " ");
        const present = text.includes(start) && text.includes(end);
        results.push(present);
        record("text_fidelity", present);
        record("reading_order", present && text.indexOf(start) < text.indexOf(end));
        record("chunk_index", parsed.chunks.some(c => c.content.includes(start) && c.unitIndex >= 1));
        if (ext === "pdf") {
          record("page_mapping", parsed.chunks.some(c => c.unitIndex === 1 && c.content.includes(start)) && parsed.totalUnits === 2);
          record("scan_detection", parsed.ocrStatus === "needed" && parsed.scannedPages?.join() === "2");
        } else {
          record("unicode", text.includes(vi));
          record("formula", text.includes(formula));
          record("heading", parsed.toc.some(t => t.title.includes("Simulation")) || parsed.sections.some(s => s.heading.includes("Simulation")));
          if (ext === "html" || ext === "epub") {
            record("table", /Mass.*Speed.*kg.*m\/s/.test(text) && parsed.sections.some(s => /<table/i.test(s.content)));
          }
        }
      }
      (observed.cross_format ??= []).push(results.every(Boolean));
    }
    e.metric("ingestion.documents", observed.text_fidelity.length, "files");
    e.metric("ingestion.table_formula_cases", observed.table.length, "files");
    for (const [key, values] of Object.entries(observed)) {
      e.target("ingestion." + key, values.filter(Boolean).length / values.length, 1, "higher",
        key === "text_fidelity" || key === "chunk_index" ? "hard" : "soft");
    }
    e.details.failures = failures;
    if (failures.length) e.notes.push(failures.slice(0, 6).join(", "));
    return e.finish();
  },
};
