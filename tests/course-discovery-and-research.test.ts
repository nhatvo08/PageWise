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
  discoverSources,
  updateCourse,
  getCourseDetail,
  setCourseDocuments,
  mentionedIds,
  parseCourseCommand,
  createCourseChatSession,
  getCourseChatSession,
  listCourseStudioItems,
} from "@/features/courses/server";
import { POST } from "@/app/api/courses/[id]/deep-research/route";
const safe = vi.hoisted(() => vi.fn());
vi.mock("@/lib/security/safe-fetch", async (original) => ({
  ...(await original<typeof import("@/lib/security/safe-fetch")>()),
  fetchExternalFollowingSafeRedirects: safe,
}));
vi.mock("ai", async (original) => ({
  ...(await original<typeof import("ai")>()),
  generateText: vi.fn(async () => ({ text: "Comparative synthesis [1]" })),
}));
it("searches both Wikipedias via safe fetch, isolating provider errors", async () => {
  safe.mockImplementation(async (url: string) => {
    if (url.includes("vi.wiki")) throw Error("timeout");
    return { response: Response.json({ query: { search: [{ title: "Cell", pageid: 10, snippet: "<b>Cell</b>" }] } }) };
  });
  const { items, failed } = await discoverSources("Cell", "wiki");
  expect(safe).toHaveBeenCalledTimes(2);
  expect(items[0].summary).toBe("Cell");
  expect(failed).toHaveLength(1);
});
it("persists instructions and scopes a turn to a group or document", async () => {
  const c = await seed();
  updateCourse(c.id, {
    notebookConfig: { customInstructions: "Focus", responseLength: "deep", strictGrounding: true, persona: "critic" },
  });
  setCourseDocuments(c.id, {
    documents: c.documents.map((d, i) => ({ documentId: d.id, role: "core", groupName: "Week" + i, notes: "Notes" })),
  });
  const course = getCourseDetail(c.id);
  expect(course.notebookConfig?.persona).toBe("critic");
  expect(mentionedIds(course, ["group:Week1"])).toEqual([c.documents[1].id]);
  expect(mentionedIds(course, [c.documents[0].id])).toEqual([c.documents[0].id]);
  expect(parseCourseCommand("/deep-research pigments", "en").deep).toBe(true);
});
it("streams the four research steps, enforces source scope and saves followups and report", async () => {
  const course = await seed(),
    session = createCourseChatSession(course.id, { mode: "standard", title: "Test" });
  mock.mockResolvedValue({ data: { queries: ["photosynthesis", "chlorophyll", "pigments"] } });
  const res = await POST(
    new Request("http://localhost/", {
      method: "POST",
      body: JSON.stringify({
        message: "Explain chlorophyll",
        documentIds: [course.documents[1].id],
        save: true,
        sessionId: session.id,
      }),
    }),
    { params: Promise.resolve({ id: course.id }) },
  );
  const data = await res.text();
  expect(data).toContain("Comparative synthesis");
  expect(data.match(/"step":\d/g)).toHaveLength(4);
  const msg = getCourseChatSession(course.id, session.id).messages.at(-1);
  expect(msg?.followups).toHaveLength(3);
  expect(msg?.citations?.map((x) => x.documentId)).toEqual([course.documents[1].id]);
  expect(listCourseStudioItems(course.id)).toHaveLength(1);
});

it("locates the matching row or time instead of the start of a multi-line chunk", async () => {
  const { citationAnchor } = await import("@/features/courses/server");
  expect(citationAnchor("R1 | Name\n\nR2 | chlorophyll", "chlorophyll")).toBe("R2 | chlorophyll");
  expect(citationAnchor("[00:01] Hello\n[02:10] plants", "plants")).toBe("[02:10] plants");
});
it("reads public YouTube candidates without running search page scripts", async () => {
  safe.mockResolvedValueOnce({
    response: new Response(
      '<script>var data={"videoRenderer":{"videoId":"1234abc5678","title":{"runs":[{"text":"Plants"}]}}}</script>',
    ),
  });
  const result = await discoverSources("plants", "youtube");
  expect(result.items[0].url).toBe("https://www.youtube.com/watch?v=1234abc5678");
});
