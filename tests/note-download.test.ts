import { describe, expect, it } from "vitest";
import { createNoteFile, noteFilename, noteToMarkdown } from "@/features/notes";

const draft = {
  title: 'Bài 2: "Đồ thị" / ví dụ',
  content: "Dòng vừa sửa\n\n- [x] [[Bài 1|Đọc lại]]\n\n" + "~~~js\nconst n = 2;\n~~~",
  aliases: ["Graph"],
  tags: ["Toán", "bài tập"],
  properties: { status: "Đang học", title: "duplicate", "unsafe\nkey": "extra" },
  isPinned: true,
  unitIndex: 0,
  unitLabel: "Mở đầu",
};

describe("single-note downloads", () => {
  it("keeps unsaved Markdown and emits Obsidian metadata without requiring an id", async () => {
    const file = await createNoteFile(draft, "md", "vi");
    expect(file.type).toBe("text/markdown;charset=utf-8");
    const text = await file.text();
    expect(text).toContain('title: "Bài 2: \\"Đồ thị\\" / ví dụ"');
    expect(text).toContain('aliases:\n  - "Graph"');
    expect(text).toContain('tags:\n  - "Toán"\n  - "bài tập"');
    expect(text).toContain('status: "Đang học"');
    expect(text).toContain("pagewise_unit: 0");
    expect(text).not.toMatch(/duplicate|unsafe|pw_id|undefined/);
    expect(text.endsWith("---\n" + draft.content + "\n")).toBe(true);
  });

  it("retains linked note identifiers and dates in vault frontmatter", () => {
    const text = noteToMarkdown({ ...draft, id: "note_1", documentId: "doc_1", createdAt: 0 });
    expect(text).toContain('pw_id: "note_1"');
    expect(text).toContain('pagewise_document_id: "doc_1"');
    expect(text).toContain("created: 1970-01-01T00:00:00.000Z");
  });

  it("preserves the complete snapshot in a JSON file", async () => {
    const file = await createNoteFile(draft, "json", "en");
    expect(file.type).toBe("application/json;charset=utf-8");
    expect(JSON.parse(await file.text())).toEqual(draft);
  });

  it("makes portable filenames while retaining Vietnamese and whole Unicode characters", () => {
    expect(noteFilename(draft.title, "docx")).toBe("Bài 2 Đồ thị ví dụ.docx");
    expect(noteFilename(" .. / ", "md")).toBe("PageWise.md");
    expect(noteFilename("nul", "txt")).toBe("_nul.txt");
    const long = noteFilename("A" + "📖".repeat(100), "html");
    expect(new TextEncoder().encode(long).length).toBeLessThanOrEqual(185);
    expect(long).toBe("A" + "📖".repeat(44) + ".html");
  });
});
