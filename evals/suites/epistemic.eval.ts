import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { matchRegisteredSlashCommand } from "../../src/core";
import { resetDbForTests } from "../../src/db";
import { createKnowledgeClaim } from "../../src/features/memory/server";
import {
  detectMemoryContradictions,
  ensureEpistemicSlashCommandsRegistered,
  getCognitiveIndependenceSummary,
  recordCognitiveIndependenceEvent,
  runEpistemicAnalysis,
} from "../../src/features/epistemic/server";
import { clampScore, type EvalGate, type EvalMetric, type EvalSuite } from "../core";

export const epistemicSuite: EvalSuite = {
  id: "epistemic",
  name: "Cognitive Augmentation & Independent Thinking Gates",
  pillar: "independence",
  minTier: "quick",
  description:
    "Verifies cross-memory contradiction detection, 4-layer epistemic separation (Fact/Inference/Speculation/Limit), Epistemic slash commands, and Cognitive Independence Index.",

  async run() {
    const start = performance.now();
    const prevDataDir = process.env.PAGEWISE_DATA_DIR;
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-eval-epi-"));
    process.env.PAGEWISE_DATA_DIR = tempDir;
    resetDbForTests();

    const gates: EvalGate[] = [];
    const metrics: EvalMetric[] = [];

    try {
      ensureEpistemicSlashCommandsRegistered();

      // 1. Cross-memory contradiction detection
      createKnowledgeClaim({
        statement: "Spaced repetition is always unnecessary when notes are well-organized.",
        stance: "believe",
        confidence: 0.8,
        domainTag: "learning",
        sourceExcerpt: "",
        provenanceOrigin: "human",
        privacyMode: "standard",
      });
      const conflicts = detectMemoryContradictions(
        "Spaced repetition is required because well-organized notes alone cannot prevent forgetting.",
        { locale: "en" }
      );
      gates.push({
        id: "epistemic.memory_contradiction_detection",
        label: "Detects contradictions against active Personal Memory claims",
        passed: conflicts.length >= 1,
        severity: "hard",
        details: `${conflicts.length} conflict(s) detected`,
      });

      // 2. 4-layer Epistemic Separation + Self-Explanation prompt
      const analysis = await runEpistemicAnalysis({
        mode: "critique",
        userArgument:
          "Studies in 2024 measured 30% higher retention. Because retrieval strengthens memory, cramming will never work for anyone.",
        locale: "en",
        preferAi: false,
      });
      const separationOk =
        analysis.facts.length >= 1 &&
        analysis.speculations.length >= 1 &&
        analysis.knowledgeLimits.length >= 1 &&
        analysis.selfExplainPrompt.length > 10;
      gates.push({
        id: "epistemic.four_layer_separation",
        label: "Separates Facts, Inferences, Speculations, and Knowledge Limits",
        passed: separationOk,
        severity: "hard",
      });

      // 3. Slash commands + Cognitive Independence Index
      const slashOk = Boolean(
        matchRegisteredSlashCommand("/critique test claim", "reader") &&
          matchRegisteredSlashCommand("/assumptions test claim", "standalone") &&
          matchRegisteredSlashCommand("/steelman test claim", "course") &&
          matchRegisteredSlashCommand("/contradictions test claim", "reader")
      );
      recordCognitiveIndependenceEvent({
        eventKind: "think_first_draft",
        surface: "notes",
        userChars: 200,
      });
      recordCognitiveIndependenceEvent({
        eventKind: "self_explanation",
        surface: "reader",
        userChars: 150,
      });
      recordCognitiveIndependenceEvent({
        eventKind: "ai_offload",
        surface: "chat",
        aiChars: 500,
      });
      const indep = getCognitiveIndependenceSummary(14);
      const indepOk =
        slashOk &&
        indep.independenceIndex !== null &&
        indep.independenceIndex >= 70 &&
        indep.status === "independent";
      gates.push({
        id: "epistemic.slash_and_independence_index",
        label: "Epistemic slash commands & Cognitive Independence Index verified",
        passed: indepOk,
        severity: "hard",
        details: `index=${indep.independenceIndex}% (${indep.status})`,
      });

      const passedCount = gates.filter((g) => g.passed).length;
      const passRate = gates.length > 0 ? passedCount / gates.length : 0;
      metrics.push({
        id: "epistemic.gate_pass_rate",
        label: "Cognitive Augmentation Gate Pass Rate",
        value: Number(passRate.toFixed(3)),
        unit: "ratio",
        direction: "higher",
        warnDelta: 0.01,
        failDelta: 0.01,
      });

      return {
        suiteId: this.id,
        name: this.name,
        pillar: this.pillar,
        minTier: this.minTier,
        status: passedCount === gates.length ? "pass" : "fail",
        score: clampScore(passRate * 100),
        durationMs: Math.round(performance.now() - start),
        gates,
        metrics,
      };
    } finally {
      resetDbForTests();
      if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
      else process.env.PAGEWISE_DATA_DIR = prevDataDir;
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  },
};
