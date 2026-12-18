import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { resetDbForTests } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { searchChunksFtsAcrossDocs } from "@/lib/ai/retrieval";
import { getNoteById } from "@/features/notes/server";
import {
  commitCourseFlashcards,
  convertStudioItemToSource,
  createCourse,
  exportStudioItemToVaultNotes,
  getCourseDetail,
  insertCourseStudioItem,
} from "@/features/courses/server";

describe("Course Notebook Phase 2: Studio Loop (Convert-to-Source, Export-to-Notes, FSRS Flashcards)", () => {
  let tmpDir: string;
  let doc1Id: string;
  let doc2Id: string;

  beforeEach(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-nb-p2-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();

    const d1 = await ingestDocument({
      buffer: Buffer.from(
        "# Distributed Systems\n\n## Raft Consensus\nRaft elects a single leader per term and replicates log entries sequentially.",
        "utf8"
      ),
      fileName: "raft.md",
    });
    const d2 = await ingestDocument({
      buffer: Buffer.from(
        "# Paxos Notes\n\n## Multi-Paxos\nPaxos achieves consensus across unreliable networks via Prepare and Accept phases.",
        "utf8"
      ),
      fileName: "paxos.md",
    });
    doc1Id = d1.id;
    doc2Id = d2.id;
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("converts a Studio artifact into an indexed Course Source searchable by FTS5 and exports a copy to Vault /notes", async () => {
    const course = createCourse({
      title: "Distributed Systems 101",
      description: "Consensus protocols",
      color: "#2563eb",
      documentIds: [doc1Id, doc2Id],
    });

    const item = insertCourseStudioItem({
      courseId: course.id,
      kind: "comparison",
      title: "Raft vs Paxos Matrix",
      contentMarkdown:
        "| Protocol | Leader |\n| --- | --- |\n| Raft | Strong single leader quorum |\n| Paxos | Proposer-Acceptor phases |",
      sourceDocIds: [doc1Id, doc2Id],
      citations: [
        {
          index: 1,
          documentId: doc1Id,
          documentTitle: "Distributed Systems",
          unitIndex: 1,
          unitLabel: "Mục 1",
          heading: "Raft Consensus",
          snippet: "Raft elects a single leader per term",
        },
      ],
    });

    // 1. Convert Studio item -> Course Source
    const converted = await convertStudioItemToSource(course.id, item.id);
    expect(converted.item.convertedDocumentId).toBe(converted.documentId);
    expect(converted.course.documents).toHaveLength(3);
    expect(
      converted.course.documents.find((d) => d.id === converted.documentId)?.role
    ).toBe("reference");

    // Verify FTS5 immediately indexes the newly converted source
    const hits = searchChunksFtsAcrossDocs(
      [converted.documentId],
      "Strong single leader quorum",
      5
    );
    expect(hits.length).toBeGreaterThan(0);

    // 2. Export Studio item -> Vault /notes
    const exported = exportStudioItemToVaultNotes(course.id, item.id);
    expect(exported.item.exportedNoteId).toBe(exported.noteId);
    const vaultNote = getNoteById(exported.noteId);
    expect(vaultNote).not.toBeNull();
    expect(vaultNote?.title).toBe("Raft vs Paxos Matrix");
    expect(vaultNote?.content).toContain("Proposer-Acceptor phases");
    expect(vaultNote?.tags).toContain("comparison");
  });

  it("commits curated cross-document FSRS flashcards and updates course mastery stats", () => {
    const course = createCourse({
      title: "Consensus Course",
      description: "",
      color: "#059669",
      documentIds: [doc1Id, doc2Id],
    });

    const res = commitCourseFlashcards(course.id, [
      {
        front: "How many leaders does Raft elect per term?",
        back: "At most one leader per term.",
        cardType: "qa",
        documentId: doc1Id,
        documentTitle: "Distributed Systems",
        unitIndex: 1,
        unitLabel: "Mục 1",
      },
      {
        front: "Paxos uses {{c1::Prepare}} and {{c2::Accept}} phases.",
        back: "Two-phase consensus protocol.",
        cardType: "cloze",
        documentId: doc2Id,
        documentTitle: "Paxos Notes",
        unitIndex: 1,
        unitLabel: "Mục 1",
      },
    ]);

    expect(res.createdCount).toBe(2);
    expect(res.cardIds).toHaveLength(2);

    const detail = getCourseDetail(course.id);
    expect(detail.mastery.totalFlashcardsCount).toBe(2);
    expect(detail.mastery.dueFlashcardsCount).toBe(2);
  });
});
