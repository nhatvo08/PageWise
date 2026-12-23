import { it, expect, beforeEach, afterEach, vi } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resetDbForTests } from "@/db";
import { ingestDocument } from "@/lib/adapters";
let dir: string;
const original = process.env.PAGEWISE_DATA_DIR;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "pagewise-v2-"));
  process.env.PAGEWISE_DATA_DIR = dir;
  resetDbForTests();
});
afterEach(() => {
  resetDbForTests();
  rmSync(dir, { recursive: true, force: true });
  if (original === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = original;
  vi.clearAllMocks();
});
import { createCourse } from "@/features/courses/server";
vi.mock("@/lib/ai/provider-factory", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai/provider-factory")>()),
  getActiveChatProvider: () => ({ providerType: "openai", model: "test" }),
  getActiveFastProvider: () => null,
  createLanguageModelFromConfig: () => ({}),
}));
const mock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/ai/structured", () => ({ generateStructuredJson: mock }));
async function seed() {
  const docs = await Promise.all(
    ["A", "B"].map((name) =>
      ingestDocument({ fileName: name + ".txt", buffer: Buffer.from(name + " evidence on photosynthesis, pigments and chlorophyll") }),
    ),
  );
  return createCourse({
    title: "Science",
    description: "",
    color: "#123456",
    examDate: "2030-04-20",
    documentIds: docs.map((d) => d.id),
  });
}
import {
  generateStudioArtifact,
  getCourseStudioItem,
  insertCourseStudioItem,
  generateStudyPlan,
  readStudyPlan,
  updateStep,
  generateGraph,
  readGraph,
} from "@/features/courses/server";
import { POST } from "@/app/api/courses/[id]/studio/[itemId]/audio/ask/route";
it("creates six rich artifacts backed by indexed citations", async () => {
  const c = await seed();
  mock.mockResolvedValue({
    data: {
      title: "Biology",
      summary: "Plants",
      columns: ["Topic"],
      items: [{ title: "Light", points: ["Energy"], label: "1", cells: [2], narration: "Study light", cite: 1 }],
    },
  });
  for (const kind of ["slide_deck", "data_table", "slide_overview", "timeline", "infographic", "interactive_report"] as const) {
    const item = await generateStudioArtifact(c.id, { kind, locale: "en", customInstructions: "" });
    expect(getCourseStudioItem(c.id, item.id).kind).toBe(kind);
    expect(item.citations.length).toBeGreaterThan(0);
    if (kind === "timeline") expect(item.payload.events).toHaveLength(1);
    else expect(item.payload.code).toBeTruthy();
  }
});
it("stores and revises study progress and caches only supported contradiction pairs", async () => {
  const c = await seed();
  mock.mockResolvedValueOnce({ data: { steps: [] } });
  const plan = await generateStudyPlan(c.id, { locale: "en", weights: { [c.documents[1].id]: 5 } });
  expect(plan.steps[0].documentId).toBe(c.documents[1].id);
  updateStep(c.id, { id: plan.steps[0].id, status: "done" });
  expect(readStudyPlan(c.id)?.steps[0].status).toBe("done");
  mock.mockResolvedValue({
    data: {
      concepts: [{ name: "Light", definition: "Energy", sources: [1, 2] }],
      edges: [],
      contradictions: [
        { claim: "difference", a: 1, b: 2 },
        { claim: "same", a: 1, b: 1 },
      ],
    },
  });
  const graph = await generateGraph(c.id, { locale: "en", force: false });
  expect(graph.contradictions).toHaveLength(1);
  expect(readGraph(c.id)).toEqual(graph);
  await generateGraph(c.id, { locale: "en", force: false });
  expect(mock).toHaveBeenCalledTimes(2);
});
it("inserts a grounded Q&A after the chosen turn without changing original audio offsets", async () => {
  const c = await seed(),
    item = insertCourseStudioItem({
      courseId: c.id,
      title: "Light",
      kind: "audio",
      contentMarkdown: "Light",
      payload: { turns: [{ speaker: "A", text: "photosynthesis" }], locale: "en" },
      sourceDocIds: c.documents.map((d) => d.id),
    });
  mock.mockResolvedValue({
    data: {
      turns: [
        { text: "Energy", cite: 1 },
        { text: "Light", cite: 1 },
      ],
    },
  });
  const res = await POST(
    new Request("http://localhost/", { method: "POST", body: JSON.stringify({ turn: 0, question: "photosynthesis" }) }),
    { params: Promise.resolve({ id: c.id, itemId: item.id }) },
  );
  expect(res.status).toBe(200);
  const saved = getCourseStudioItem(c.id, item.id);
  expect(saved.payload.questions).toHaveLength(1);
  expect(saved.payload.turns).toHaveLength(1);
  expect(saved.citations).toHaveLength(2);
});
