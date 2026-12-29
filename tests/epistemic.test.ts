import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { matchRegisteredSlashCommand } from "@/core";
import { getDb, resetDbForTests, schema } from "@/db";
import { createKnowledgeClaim } from "@/features/memory/server";
import {
  exportOpenKnowledgeBundle,
  verifyOpenKnowledgeBundle,
} from "@/features/sovereignty/server";
import {
  detectMemoryContradictions,
  ensureEpistemicExporterRegistered,
  ensureEpistemicSlashCommandsRegistered,
  getCognitiveIndependenceSummary,
  recordCognitiveIndependenceEvent,
  runEpistemicAnalysis,
} from "@/features/epistemic/server";

let prevDataDir: string | undefined;
let tempDataDir = "";
let tempBundleDir = "";

beforeEach(() => {
  prevDataDir = process.env.PAGEWISE_DATA_DIR;
  tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-epi-data-"));
  tempBundleDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-epi-bundle-"));
  process.env.PAGEWISE_DATA_DIR = tempDataDir;
  resetDbForTests();
});

afterEach(() => {
  resetDbForTests();
  if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = prevDataDir;
  fs.rmSync(tempDataDir, { recursive: true, force: true });
  fs.rmSync(tempBundleDir, { recursive: true, force: true });
});

describe("Pillar 4 — Cognitive Augmentation & Independent Thinking", () => {
  it("detects cross-memory contradictions against active personal claims and separates Fact/Inference/Speculation/Limit", async () => {
    createKnowledgeClaim({
      statement:
        "Eventual consistency is always faster and never requires strong coordination.",
      stance: "believe",
      confidence: 0.85,
      domainTag: "distributed-systems",
      sourceExcerpt: "",
      provenanceOrigin: "human",
      privacyMode: "standard",
    });

    const matches = detectMemoryContradictions(
      "Eventual consistency is not always faster and sometimes requires coordination for leader locks.",
      { locale: "en" }
    );
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(matches[0].tensionScore).toBeGreaterThanOrEqual(0.5);

    const analysis = await runEpistemicAnalysis({
      mode: "critique",
      userArgument:
        "Measured latency in 2025 showed 12% overhead. Because consensus adds round-trips, eventual consistency is always better for every database.",
      locale: "en",
      preferAi: false,
    });

    expect(analysis.sourceType).toBe("offline_heuristic");
    expect(analysis.facts.length).toBeGreaterThanOrEqual(1);
    expect(analysis.speculations.length).toBeGreaterThanOrEqual(1);
    expect(analysis.knowledgeLimits.length).toBeGreaterThanOrEqual(1);
    expect(analysis.selfExplainPrompt.length).toBeGreaterThan(10);
  });

  it("enforces Phase 1 Local-Only privacy guard when running Epistemic Partner with preferAi=true", async () => {
    const db = getDb();
    const now = Date.now();
    db.insert(schema.documents)
      .values({
        id: "doc_epi_private",
        title: "Private Research Thesis",
        fileType: "md",
        fileName: "priv.md",
        filePath: "priv.md",
        privacyMode: "local_only",
        createdAt: now,
        lastOpenedAt: now,
      })
      .run();
    db.insert(schema.aiProviders)
      .values({
        id: "prov_epi_cloud",
        name: "Cloud OpenAI",
        providerType: "openai",
        baseUrl: "https://api.openai.com/v1",
        model: "gpt-4o-mini",
        isDefaultChat: 1,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    await expect(
      runEpistemicAnalysis({
        mode: "assumptions",
        userArgument: "This private thesis argues that local encryption suffices.",
        documentId: "doc_epi_private",
        locale: "en",
        preferAi: true,
      })
    ).rejects.toThrow(/Local-Only/i);
  });

  it("tracks Cognitive Independence Index, registers slash commands, and exports via pwkb-v1 plugin", async () => {
    ensureEpistemicSlashCommandsRegistered();
    ensureEpistemicExporterRegistered();

    const matched = matchRegisteredSlashCommand("/steelman local-first PKM", "reader");
    expect(matched?.cmd.id).toBe("epistemic-steelman");
    expect(matched?.arg).toBe("local-first PKM");

    recordCognitiveIndependenceEvent({
      eventKind: "think_first_draft",
      surface: "notes",
      userChars: 240,
    });
    recordCognitiveIndependenceEvent({
      eventKind: "self_explanation",
      surface: "reader",
      userChars: 180,
    });
    recordCognitiveIndependenceEvent({
      eventKind: "epistemic_critique",
      surface: "mastery",
      userChars: 300,
    });
    recordCognitiveIndependenceEvent({
      eventKind: "ai_offload",
      surface: "chat",
      aiChars: 600,
    });

    const summary = getCognitiveIndependenceSummary(14);
    expect(summary.independenceIndex).toBe(75);
    expect(summary.status).toBe("independent");
    expect(summary.avgUserDraftChars).toBe(240);

    const outDir = path.join(tempBundleDir, "pwkb-epi");
    exportOpenKnowledgeBundle({ targetDir: outDir });
    const verify = verifyOpenKnowledgeBundle(outDir);
    expect(verify.valid).toBe(true);
    expect(
      fs.existsSync(
        path.join(
          outDir,
          "extensions",
          "epistemic-cognitive-augmentation",
          "cognitive-independence.jsonl"
        )
      )
    ).toBe(true);
  });
});
