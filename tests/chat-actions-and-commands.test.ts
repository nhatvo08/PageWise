import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { resetDbForTests } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { buildDocumentReadTools } from "@/features/chat/document-tools";
import { buildChatSystemPrompt } from "@/features/chat/prompts";
import { matchSlashCommand } from "@/features/chat/slash-commands";

describe("Phase 3: Safe Action Card Tools, General Mode & Slash Commands", () => {
  let tmpDir: string;
  let docId: string;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p3-act-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();

    const doc = await ingestDocument({
      buffer: Buffer.from("# Algorithms\n\n## Sorting\nMerge sort runs in O(n log n).", "utf8"),
      fileName: "algo.md",
    });
    docId = doc.id;
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("emits propose-only Action Card payloads without mutating the database", async () => {
    const tools = buildDocumentReadTools({
      documentId: docId,
      totalUnits: 1,
      tocJson: "[]",
      locale: "vi",
    });

    const runTool = async (name: string, input: Record<string, unknown>) =>
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (tools as any)[name].execute(input, { toolCallId: "tc_act", messages: [] });

    const noteCard = await runTool("propose_create_note", {
      title: "Merge Sort Complexity",
      contentMarkdown: "Merge sort is O(n log n) worst-case.",
      unitIndex: 1,
      category: "key_idea",
      tags: ["sorting"],
    });
    expect(noteCard.__pwActionCard.kind).toBe("create_note");
    expect(noteCard.__pwActionCard.title).toBe("Merge Sort Complexity");

    const fcCard = await runTool("propose_create_flashcards", {
      cards: [
        {
          front: "Time complexity of Merge Sort?",
          back: "O(n log n)",
          unitIndex: 1,
          cardType: "qa",
        },
      ],
    });
    expect(fcCard.__pwActionCard.kind).toBe("create_flashcards");
    expect(fcCard.__pwActionCard.cards).toHaveLength(1);

    const bmCard = await runTool("propose_create_bookmark", {
      unitIndex: 1,
      title: "Sorting Basics",
      note: "Review before exam",
    });
    expect(bmCard.__pwActionCard.kind).toBe("create_bookmark");

    const hlCard = await runTool("propose_create_highlight_note", {
      unitIndex: 1,
      exactQuote: "Merge sort runs in O(n log n).",
      color: "green",
      note: "Core bound",
    });
    expect(hlCard.__pwActionCard.kind).toBe("create_highlight");
  });

  it("supports general mode with customSystemPrompt without forcing tutor persona", () => {
    const prompt = buildChatSystemPrompt({
      locale: "en",
      docTitle: "Algorithms",
      docAuthor: "CLRS",
      mode: "general",
      customSystemPrompt: "Respond like a senior systems engineer.",
      learnerProfileBlock: "LEARNER_PROFILE_MARKER",
      tocBlock: "",
      contextBlock: "Merge sort runs in O(n log n).",
      selectionBlock: "",
      userNotesBlock: "",
    });
    expect(prompt).toContain("GENERAL / VERSATILE ASSISTANT MODE");
    expect(prompt).toContain("Respond like a senior systems engineer.");
    expect(prompt).not.toContain("LEARNER_PROFILE_MARKER");
  });

  it("parses slash commands cleanly and applies runtime overrides", () => {
    const web = matchSlashCommand("/web latest merge sort benchmarks");
    expect(web?.cmd.id).toBe("web");
    expect(web?.arg).toBe("latest merge sort benchmarks");
    expect(web?.cmd.runtimePatch?.webSearch).toBe(true);

    const page = matchSlashCommand("/explain-page");
    expect(page?.cmd.id).toBe("explain-page");
    expect(page?.cmd.capturePageIfPossible).toBe(true);
    expect(page?.cmd.overrideScope).toBe("unit");

    expect(matchSlashCommand("normal message")).toBeNull();
  });
});
