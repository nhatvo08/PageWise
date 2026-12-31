import { describe, expect, it, vi } from "vitest";
import { apiFetch } from "@/shared/api/http-client";
import {
  createClaimApi, createKnowledgeEdgeApi, createNoteSnapshotApi, deleteClaimApi,
  deleteKnowledgeEdgeApi, fetchMemoryOverview, fetchNoteRevisionsApi, restoreNoteRevisionApi,
  reviseClaimApi, upsertAcquisitionContextApi,
} from "@/features/memory";
import {
  CLAIM_CHANGE_TYPES, CLAIM_STANCES, CLAIM_STATUSES, KNOWLEDGE_EDGE_RELATIONS,
  MEMORY_ENTITY_TYPES, READING_INTENTS, createClaimSchema, createKnowledgeEdgeSchema,
  noteRevisionActionSchema, reviseClaimSchema, upsertAcquisitionContextSchema,
} from "@/features/memory/server";
import {
  createExperimentApi, fetchEfficacyLabOverviewApi, generateHigherOrderTaskApi,
  submitHigherOrderWorkApi, updateExperimentStatusApi,
} from "@/features/efficacy";
import {
  EXPERIMENT_METRICS, EXPERIMENT_STATUSES, HIGHER_ORDER_STAGES, LEARNING_METHOD_TAGS,
  createExperimentSchema, generateBloomTaskSchema, patchExperimentSchema, submitBloomWorkSchema,
} from "@/features/efficacy/server";
import {
  fetchEpistemicOverviewApi, recordIndependenceEventApi, runEpistemicAnalysisApi,
} from "@/features/epistemic";
import {
  EPISTEMIC_MODES, INDEPENDENCE_EVENT_KINDS, INDEPENDENCE_SURFACES,
  aiEpistemicStructuredSchema, analyzeArgumentDeterministically,
  recordIndependenceEventSchema, runEpistemicAnalysisSchema,
} from "@/features/epistemic/server";
import {
  fetchSovereigntyOverview, patchEntityPrivacyOrProvenance, runBundleExport,
  runBundleImport, runBundleVerify, runCascadePurge,
} from "@/features/sovereignty";
import { bundleActionSchema, cascadePurgeSchema, privacyPatchSchema } from "@/features/sovereignty/server";

vi.mock("@/shared/api/http-client", () => ({ apiFetch: vi.fn(async () => ({})) }));

function lastBody(path: string, method = "POST"): unknown {
  const request = vi.mocked(apiFetch).mock.lastCall;
  expect(request?.[0]).toBe(path);
  expect(request?.[1]?.method).toBe(method);
  return JSON.parse(String(request?.[1]?.body));
}

describe("Client requests against the server schemas", () => {
  it("loads each overview without sending a mutation", async () => {
    for (const [load, path] of [
      [fetchMemoryOverview, "/api/memory"],
      [fetchEfficacyLabOverviewApi, "/api/efficacy"],
      [fetchEpistemicOverviewApi, "/api/epistemic"],
      [fetchSovereigntyOverview, "/api/sovereignty/bundle"],
    ] as const) {
      await load();
      expect(apiFetch).toHaveBeenLastCalledWith(path);
    }
  });

  it("keeps reserved characters inside the claim, edge or note ID", async () => {
    const id = "a/b?x&y";
    const encoded = "a%2Fb%3Fx%26y";
    await deleteClaimApi(id);
    expect(apiFetch).toHaveBeenLastCalledWith("/api/memory/claims/" + encoded, { method: "DELETE" });
    await deleteKnowledgeEdgeApi(id);
    expect(apiFetch).toHaveBeenLastCalledWith("/api/memory/edges?id=" + encoded, { method: "DELETE" });
    await fetchNoteRevisionsApi(id);
    expect(apiFetch).toHaveBeenLastCalledWith("/api/memory/note-revisions?noteId=" + encoded);
    const revision = reviseClaimSchema.parse({ changeReason: "new evidence", status: "archived" });
    await reviseClaimApi(id, revision);
    const sent = reviseClaimSchema.parse(lastBody("/api/memory/claims/" + encoded, "PATCH"));
    expect(sent).toEqual(revision);
    expect(CLAIM_STATUSES).toContain(sent.status);
    expect(CLAIM_CHANGE_TYPES).toContain(sent.changeType);
  });

  it("retains schema defaults, privacy and direction of memory links", async () => {
    const claim = createClaimSchema.parse({ statement: "First claim", privacyMode: "local_only" });
    await createClaimApi(claim);
    const saved = createClaimSchema.parse(lastBody("/api/memory/claims"));
    expect(CLAIM_STANCES).toContain(saved.stance);
    expect(saved.privacyMode).toBe("local_only");
    const context = upsertAcquisitionContextSchema.parse({ entityType: "claim", entityId: "a" });
    await upsertAcquisitionContextApi(context);
    const result = upsertAcquisitionContextSchema.parse(lastBody("/api/memory/contexts", "PUT"));
    expect(READING_INTENTS).toContain(result.readingIntent);
    for (const relationType of KNOWLEDGE_EDGE_RELATIONS) {
      const edge = createKnowledgeEdgeSchema.parse({
        sourceType: "note", sourceId: "a", targetType: "claim", targetId: "b", relationType,
      });
      await createKnowledgeEdgeApi(edge);
      const sent = createKnowledgeEdgeSchema.parse(lastBody("/api/memory/edges"));
      expect(MEMORY_ENTITY_TYPES).toContain(sent.sourceType);
      expect(sent).toEqual(edge);
    }
  });

  it("distinguishes snapshots from restoring a particular revision", async () => {
    const path = "/api/memory/note-revisions";
    await createNoteSnapshotApi("n", "before editing");
    expect(noteRevisionActionSchema.parse(lastBody(path))).toMatchObject({
      action: "snapshot", noteId: "n", changeSummary: "before editing",
    });
    await restoreNoteRevisionApi("n", "r");
    expect(noteRevisionActionSchema.parse(lastBody(path))).toMatchObject({
      action: "restore", noteId: "n", revisionId: "r",
    });
  });

  it("keeps imports dry by default and preserves explicit opt-outs", async () => {
    const targetDir = "example";
    const body = () => bundleActionSchema.parse(lastBody("/api/sovereignty/bundle"));
    await runBundleImport({ targetDir });
    expect(body()).toEqual({ action: "import", targetDir, dryRun: true, includeRawFiles: true });
    await runBundleImport({ targetDir, dryRun: false, includeRawFiles: false });
    expect(body()).toEqual({ action: "import", targetDir, dryRun: false, includeRawFiles: false });
    await runBundleExport({ targetDir, includeRawFiles: false });
    expect(body()).toEqual({ action: "export", targetDir, includeRawFiles: false });
    await runBundleVerify(targetDir);
    expect(body()).toEqual({ action: "verify", targetDir });
    const note = { entityType: "note", entityId: "n" } as const;
    await patchEntityPrivacyOrProvenance({ ...note, privacyMode: "local_only" });
    expect(privacyPatchSchema.parse(lastBody("/api/sovereignty/privacy", "PATCH")))
      .toEqual({ ...note, privacyMode: "local_only" });
    await runCascadePurge({ ...note, confirmEntityId: "n" });
    expect(cascadePurgeSchema.parse(lastBody("/api/sovereignty/purge")))
      .toEqual({ ...note, confirmEntityId: "n", vacuum: false });
  });

  it("supports every learning stage and distinguishes generation from submission", async () => {
    for (const stage of HIGHER_ORDER_STAGES) {
      const input = { stage, conceptIds: ["a"] };
      await generateHigherOrderTaskApi(input);
      const path = "/api/efficacy/bloom";
      expect(generateBloomTaskSchema.parse(lastBody(path))).toMatchObject({ ...input, action: "generate" });
      await submitHigherOrderWorkApi({
        ...input, promptText: "Explain this", rubric: ["reasoning"],
        learnerResponse: "Here is a complete explanation.", selfRubricScores: [1],
      });
      expect(submitBloomWorkSchema.parse(lastBody(path))).toMatchObject({
        ...input, action: "submit", promoteToClaim: false,
      });
    }
  });

  it("serializes both experimental arms and updates only the selected experiment", async () => {
    const path = "/api/efficacy/experiments";
    const [methodA, methodB] = LEARNING_METHOD_TAGS;
    for (const metricTarget of EXPERIMENT_METRICS) {
      const input = { title: "Recall", methodA, methodB, metricTarget };
      await createExperimentApi(input);
      expect(createExperimentSchema.parse(lastBody(path))).toMatchObject(input);
    }
    for (const status of EXPERIMENT_STATUSES) {
      await updateExperimentStatusApi("e", status);
      expect(patchExperimentSchema.parse(lastBody(path, "PATCH"))).toEqual({ id: "e", status });
    }
  });

  it("honors offline analysis and keeps the fallback compatible with the finding schema", async () => {
    const userArgument = "Practice improves retention.";
    for (const mode of EPISTEMIC_MODES) {
      await runEpistemicAnalysisApi({ mode, userArgument, preferAi: false });
      const parsed = runEpistemicAnalysisSchema.parse(lastBody("/api/epistemic"));
      expect(parsed).toMatchObject({ mode, userArgument, preferAi: false });
      const analysis = analyzeArgumentDeterministically({ ...parsed, contradictions: [] });
      expect(aiEpistemicStructuredSchema.safeParse(analysis).success).toBe(true);
    }
    for (const eventKind of INDEPENDENCE_EVENT_KINDS) {
      await recordIndependenceEventApi({ eventKind, userChars: 12 });
      const event = recordIndependenceEventSchema.parse(lastBody("/api/epistemic/independence"));
      expect(INDEPENDENCE_SURFACES).toContain(event.surface);
      expect(event).toMatchObject({ eventKind, userChars: 12, aiChars: 0 });
    }
  });
});
