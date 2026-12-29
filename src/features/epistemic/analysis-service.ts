import { desc } from "drizzle-orm";
import type { ProvenanceOrigin } from "@/core";
import { getDb, schema } from "@/db";
import { createId, safeJsonParse } from "@/lib/utils";
import { createLanguageModelFromConfig } from "@/lib/ai/provider-factory";
import { generateStructuredJson } from "@/lib/ai/structured";
import { resolveAiTaskRuntime } from "@/features/settings/server";
import {
  analyzeArgumentDeterministically,
  detectMemoryContradictions,
} from "./contradiction-detector";
import {
  getCognitiveIndependenceSummary,
  recordCognitiveIndependenceEvent,
} from "./independence-service";
import {
  aiEpistemicStructuredSchema,
  runEpistemicAnalysisSchema,
  type ContradictionMatch,
  type EpistemicAnalysisItem,
  type EpistemicFinding,
  type EpistemicMode,
  type EpistemicOverview,
  type RunEpistemicAnalysisInput,
} from "./schemas";

function buildEpistemicPrompt(opts: {
  mode: EpistemicMode;
  userArgument: string;
  contradictions: ContradictionMatch[];
  locale: "vi" | "en";
}): { system: string; prompt: string } {
  const { mode, userArgument, contradictions, locale } = opts;
  const conflictContext =
    contradictions.length > 0
      ? contradictions
          .map((c) => `- [${c.claimStance}] ${c.claimStatement} (${c.reason})`)
          .join("\n")
      : "(none)";

  if (locale === "vi") {
    return {
      system:
        "Bạn là Đối tác Phản biện Tư duy Độc lập (Epistemic Partner) của PageWise. Triết lý: phát triển năng lực suy luận độc lập của con người, KHÔNG suy nghĩ thay. Luôn tách bạch rõ: Dữ kiện có nguồn (facts), Suy luận (inferences), Suy đoán chưa kiểm chứng (speculations), và Giới hạn hiểu biết (knowledgeLimits). Trả về JSON đúng schema.",
      prompt: `Chế độ phản biện: ${mode}\nLập luận của người dùng:\n"""\n${userArgument}\n"""\n\nQuan điểm cũ có dấu hiệu mâu thuẫn trong Bộ nhớ Cá nhân:\n${conflictContext}\n\nHãy phân tích sắc bén, chỉ rõ giả định ngầm/góc nhìn đối lập/lỗ hổng logic tùy theo chế độ "${mode}", và kết thúc bằng 1 câu selfExplainPrompt yêu cầu người dùng tự giải thích lại cơ chế cốt lõi.`,
    };
  }

  return {
    system:
      "You are PageWise's Epistemic Thinking Partner. Philosophy: strengthen human independent reasoning rather than replacing it. Always separate grounded facts, logical inferences, unverified speculations, and limits of knowledge. Return strict JSON matching the schema.",
    prompt: `Critique mode: ${mode}\nUser argument:\n"""\n${userArgument}\n"""\n\nPotentially conflicting claims from the user's Personal Intellectual Memory:\n${conflictContext}\n\nDeliver a rigorous critique matching mode "${mode}" and end with one sharp selfExplainPrompt asking the user to explain the causal mechanism in their own words.`,
  };
}

function serializeAnalysisRow(
  row: typeof schema.epistemicAnalyses.$inferSelect
): EpistemicAnalysisItem {
  return {
    id: row.id,
    mode: row.mode as EpistemicMode,
    userArgument: row.userArgument,
    documentId: row.documentId,
    noteId: row.noteId,
    claimId: row.claimId,
    sourceType: row.sourceType as "ai" | "offline_heuristic",
    facts: safeJsonParse<string[]>(row.factsJson, []),
    inferences: safeJsonParse<string[]>(row.inferencesJson, []),
    speculations: safeJsonParse<string[]>(row.speculationsJson, []),
    knowledgeLimits: safeJsonParse<string[]>(row.limitsJson, []),
    findings: safeJsonParse<EpistemicFinding[]>(row.findingsJson, []),
    contradictions: safeJsonParse<ContradictionMatch[]>(
      row.contradictionsJson,
      []
    ),
    selfExplainPrompt: row.selfExplainPrompt,
    provenanceOrigin: row.provenanceOrigin as ProvenanceOrigin,
    createdAt: row.createdAt,
  };
}

/**
 * Runs an Epistemic Partner critique with cross-memory contradiction detection
 * and strict Fact / Inference / Speculation / Limit separation.
 * Respects Phase 1's `local_only` privacy boundary via `resolveAiTaskRuntime`
 * and degrades seamlessly to deterministic 0-AI analysis when offline.
 */
export async function runEpistemicAnalysis(
  raw: RunEpistemicAnalysisInput
): Promise<EpistemicAnalysisItem> {
  const input = runEpistemicAnalysisSchema.parse(raw);
  const now = Date.now();
  const contradictions = detectMemoryContradictions(input.userArgument, {
    excludeClaimId: input.claimId,
    locale: input.locale,
  });

  let result = analyzeArgumentDeterministically({
    mode: input.mode,
    userArgument: input.userArgument,
    contradictions,
    locale: input.locale,
  });
  let sourceType: "ai" | "offline_heuristic" = "offline_heuristic";

  if (input.preferAi) {
    // Propagates ApiError(403, PRIVACY_LOCAL_ONLY_BLOCKED) if document is local_only on a Cloud provider!
    const runtime = resolveAiTaskRuntime("epistemicPartner", {
      documentId: input.documentId ?? undefined,
      locale: input.locale,
    });
    if (runtime.config) {
      try {
        const prompts = buildEpistemicPrompt({
          mode: input.mode,
          userArgument: input.userArgument,
          contradictions,
          locale: input.locale,
        });
        const { data: aiOut } = await generateStructuredJson({
          model: createLanguageModelFromConfig(runtime.config),
          repairModel: runtime.repairConfig
            ? createLanguageModelFromConfig(runtime.repairConfig)
            : undefined,
          providerType: runtime.config.providerType,
          providerConfig: runtime.config,
          maxRetries: 0,
          schema: aiEpistemicStructuredSchema,
          system: prompts.system,
          prompt: prompts.prompt,
        });
        result = {
          facts: aiOut.facts,
          inferences: aiOut.inferences,
          speculations: aiOut.speculations,
          knowledgeLimits: aiOut.knowledgeLimits,
          findings: aiOut.findings,
          selfExplainPrompt:
            aiOut.selfExplainPrompt || result.selfExplainPrompt,
        };
        sourceType = "ai";
      } catch {
        // Non-fatal fallback to deterministic analysis if upstream LLM fails
      }
    }
  }

  const db = getDb();
  const id = createId("epis");
  const record: typeof schema.epistemicAnalyses.$inferInsert = {
    id,
    mode: input.mode,
    userArgument: input.userArgument,
    documentId: input.documentId ?? null,
    noteId: input.noteId ?? null,
    claimId: input.claimId ?? null,
    sourceType,
    factsJson: JSON.stringify(result.facts),
    inferencesJson: JSON.stringify(result.inferences),
    speculationsJson: JSON.stringify(result.speculations),
    limitsJson: JSON.stringify(result.knowledgeLimits),
    findingsJson: JSON.stringify(result.findings),
    contradictionsJson: JSON.stringify(contradictions),
    selfExplainPrompt: result.selfExplainPrompt,
    provenanceOrigin: "ai_inferred",
    createdAt: now,
  };
  db.insert(schema.epistemicAnalyses).values(record).run();

  // Log Think-First independent reasoning effort in the Cognitive Independence Ledger
  recordCognitiveIndependenceEvent(
    {
      eventKind:
        input.mode === "self_explain" ? "self_explanation" : "epistemic_critique",
      surface: "mastery",
      entityId: id,
      userChars: input.userArgument.length,
      aiChars: JSON.stringify(result.findings).length,
    },
    now
  );

  return {
    id,
    mode: input.mode,
    userArgument: input.userArgument,
    documentId: input.documentId ?? null,
    noteId: input.noteId ?? null,
    claimId: input.claimId ?? null,
    sourceType,
    facts: result.facts,
    inferences: result.inferences,
    speculations: result.speculations,
    knowledgeLimits: result.knowledgeLimits,
    findings: result.findings,
    contradictions,
    selfExplainPrompt: result.selfExplainPrompt,
    provenanceOrigin: "ai_inferred",
    createdAt: now,
  };
}

export function listEpistemicAnalyses(limit = 20): EpistemicAnalysisItem[] {
  const db = getDb();
  return db
    .select()
    .from(schema.epistemicAnalyses)
    .orderBy(desc(schema.epistemicAnalyses.createdAt))
    .limit(limit)
    .all()
    .map(serializeAnalysisRow);
}

export function getEpistemicOverview(): EpistemicOverview {
  return {
    independence: getCognitiveIndependenceSummary(14),
    recentAnalyses: listEpistemicAnalyses(20),
  };
}
