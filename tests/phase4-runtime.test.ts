import "./helpers/legacy-route-context";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { getDb, resetDbForTests, schema } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { encryptSecret } from "@/lib/crypto";
import {
  createFlashcard,
  getDailyReviewProgress,
} from "@/features/flashcards/server";
import {
  createCourse,
  generateCourseExam,
  streamCourseChatReply,
} from "@/features/courses/server";
import { POST as searchPOST } from "@/app/api/search/route";

function insertProvider() {
  const db = getDb();
  const now = Date.now();
  db.insert(schema.aiProviders)
    .values({
      id: "prov_phase4",
      name: "Phase 4 Mock",
      providerType: "openai-compatible",
      baseUrl: "https://api.example.com/v1",
      apiKeyEncrypted: encryptSecret("sk-phase4-test"),
      apiKeyMasked: "sk-p••••test",
      model: "gpt-4o-mini",
      embeddingModel: "",
      temperature: 0.3,
      maxTokens: 1000,
      isDefaultChat: 1,
      isDefaultFast: 0,
      isDefaultEmbedding: 0,
      createdAt: now,
      updatedAt: now,
    })
    .run();
}

describe("Phase 4 runtime/data contracts", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p4-runtime-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("counts only Review/Relearning cards against the daily review quota", async () => {
    const doc = await ingestDocument({
      buffer: Buffer.from("# Quota\n\n## Unit 1\nContent.", "utf8"),
      fileName: "quota.md",
    });
    const db = getDb();
    const now = Date.now();
    const cards = ["new", "learning", "review", "relearning"].map((label) =>
      createFlashcard({
        documentId: doc.id,
        front: `Card ${label}`,
        back: "Answer",
        cardType: "qa",
        unitIndex: 1,
        unitLabel: "Unit 1",
      })
    );
    const states = [0, 1, 2, 3];
    cards.forEach((card, idx) => {
      db.insert(schema.flashcardReviews)
        .values({
          id: `frev_p4_${idx}`,
          flashcardId: card.id,
          documentId: doc.id,
          rating: "good",
          stateBefore: states[idx],
          stateAfter: states[idx] === 0 ? 1 : states[idx],
          stabilityAfter: 1,
          difficultyAfter: 5,
          scheduledDays: 1,
          hintUsed: 0,
          recallScore: null,
          reviewedAt: now - idx,
        })
        .run();
    });

    const progress = getDailyReviewProgress({ nowMs: now });
    expect(progress.newStudiedToday).toBe(1);
    expect(progress.reviewsDoneToday).toBe(2);
  });

  it("rejects an explicitly empty course document selection instead of treating it as all documents", async () => {
    const doc = await ingestDocument({
      buffer: Buffer.from(
        "# Course Doc\n\n## Unit 1\nCross-document course content.",
        "utf8"
      ),
      fileName: "course-doc.md",
    });
    insertProvider();
    const course = createCourse({
      title: "Phase 4 Course",
      description: "",
      color: "#2563eb",
      documentIds: [doc.id],
    });

    await expect(
      streamCourseChatReply(course.id, {
        message: "Summarize this course",
        history: [],
        documentIds: [],
        mode: "standard",
        locale: "en",
      })
    ).rejects.toMatchObject({ status: 400 });

    await expect(
      generateCourseExam(course.id, {
        count: 3,
        quizType: "mixed",
        bloomLevel: "understand",
        focusWeakSpots: false,
        documentIds: [],
        locale: "en",
      })
    ).rejects.toMatchObject({ status: 400 });
  });

  it("serves the POST search contract used by the in-PDF search bar", async () => {
    const doc = await ingestDocument({
      buffer: Buffer.from(
        "# Photosynthesis\n\n## Unit 1\nPhotosynthesis converts sunlight into chemical energy.",
        "utf8"
      ),
      fileName: "search-contract.md",
    });
    const res = await searchPOST(
      new Request("http://localhost/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: doc.id,
          query: "photosynthesis sunlight",
          limit: 20,
        }),
      })
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data.results)).toBe(true);
  });
});
