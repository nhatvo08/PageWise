import { describe, it, expect, vi } from "vitest";
import type { NoteItem, NoteFolderItem } from "@/contracts";
import {
  buildVaultMap, enqueueVaultWrite, findNoteTasks, searchVault, usesVaultFilters,
  extractSectionByHeading, listNoteBlocks, resolveNoteBlock,
} from "@/features/notes";
import { jsonCanvasDataSchema } from "@/features/notes/server";

const note: NoteItem = {
  id: "a", title: "Đồ thị", content: "- [ ] Đọc [[B#Phần|tham khảo]]\n[[Beta]]\n`[[C]]`",
  category: "general", tags: ["Khoa/AI"], aliases: ["Graph"], properties: { status: "Đang làm" },
  dailyDate: null, folderId: "sub", unitIndex: null, unitLabel: "", isPinned: true,
  sourceType: "manual", documentId: null, createdAt: 0, updatedAt: 0,
};
const b = { ...note, id: "b", title: "B", aliases: ["Beta"], content: "![[Graph]]", tags: ["KhoaHoc"] };
const folders: NoteFolderItem[] = [
  { id: "sub", name: "Tuần 1", parentId: "top", icon: "", sortOrder: 1, createdAt: 0, updatedAt: 0 },
  { id: "top", name: "Dự án", parentId: null, icon: "", sortOrder: 1, createdAt: 0, updatedAt: 0 },
];

describe("Vault queries and connected maps", () => {
  it("keeps unfiltered text on the FTS route and detects quoted and excluded terms", () => {
    expect(usesVaultFilters("đồ thị")).toBe(false);
    expect(usesVaultFilters("https://example.org")).toBe(false);
    expect(usesVaultFilters('"do thi"')).toBe(true);
    expect(usesVaultFilters("abc -file:B")).toBe(true);
  });
  it("intersects nested paths, tags, aliases, properties and task filters without accents", () => {
    const query = 'path:"du an/tuan 1" alias:graph tag:#khoa property:status="dang lam" task:open is:pinned';
    expect(searchVault([note, b], folders, query)).toEqual([note]);
    expect(searchVault([note, b], folders, "tag:khoa")).toEqual([note]);
    expect(searchVault([note, b], folders, '"do thi" -content:doc')).toEqual([]);
    expect(searchVault([note, b], folders, "link:B -task:done")).toEqual([note]);
    expect(searchVault([note, b], folders, "link:C")).toEqual([]);
  });
  it("does not recurse forever on cyclic folder data", () => {
    const cycle = folders.map((f) => ({ ...f, parentId: f.parentId ?? "sub" }));
    expect(searchVault([note], cycle, 'path:"tuan 1"')).toHaveLength(1);
  });
  it("keeps exact task lines across CRLF, blockquotes, lists, code and unfinished fences", () => {
    const src = ["~~~", "- [ ] no", "~~~", "  > - [X] ok", "1. [ ] `code`", "- [ ]no", "```", "- [ ] ignored"].join("\r\n");
    expect(findNoteTasks(src)).toEqual([
      { line: 4, done: true, text: "ok" }, { line: 5, done: false, text: "`code`" },
    ]);
  });
  it("deduplicates directed links, resolves aliases and embeds and keeps reference IDs", () => {
    const map = buildVaultMap([note, b], folders);
    expect(jsonCanvasDataSchema.safeParse(map).success).toBe(true);
    expect(map.nodes[0]).toMatchObject({ file: "Dự án/Tuần 1/Đồ thị.md", pwNoteId: "a" });
    expect(map.nodes[0].text).toBeUndefined();
    expect(map.edges).toHaveLength(2);
    expect(map.edges[1]).toMatchObject({ fromNode: map.nodes[1].id, toNode: map.nodes[0].id, pwLineStyle: "dashed" });
  });
  it("never guesses between duplicate titles outside the results or links to itself", () => {
    const a = { ...note, content: "[[B]] [[Graph]] [[doc:1|B]]" };
    const map = buildVaultMap([a, b], [], [a, b, { ...b, id: "other" }]);
    expect(map.edges).toHaveLength(1);
    expect(map.edges[0]).toMatchObject({ fromNode: map.nodes[1].id, toNode: map.nodes[0].id });
    expect(buildVaultMap([a], []).edges).toEqual([]);
  });
});

describe("Obsidian block references", () => {
  it("returns only the requested multiline paragraph, preserving Markdown and line numbers", () => {
    const text = "# Heading\r\nFirst line\r\n**Second** ^idea-2\r\n\r\nPrivate";
    expect(resolveNoteBlock(text, "^idea-2")).toMatchObject({ line: 2 });
    expect(extractSectionByHeading(text, "^idea-2")).toBe("First line\n**Second**");
    expect(extractSectionByHeading(text, "Heading")).toContain("Private");
  });
  it("supports a standalone marker after a list and separate markers on individual items", () => {
    const text = "- One\n- Two\n\n^checklist\n\n- Three ^third\n- Four ^fourth";
    expect(listNoteBlocks(text).map(b => b.content)).toEqual(["- One\n- Two", "- Three", "- Four"]);
  });
  it("ignores code and refuses ambiguous block IDs or missing anchors", () => {
    const text = "~~~\nExample ^code\n~~~\nA ^dup\nB ^dup\n`Hidden ^code`";
    expect(listNoteBlocks(text)).toHaveLength(2);
    expect(extractSectionByHeading(text, "^dup")).toBeNull();
    expect(resolveNoteBlock(text, "^code")).toBeNull();
  });
});

describe("Ordered autosave", () => {
  it("serializes writes across tab switches and lets unrelated notes save independently", async () => {
    let release!: () => void;
    const slow = enqueueVaultWrite("note:a", () => new Promise<void>((resolve) => { release = resolve; }));
    const next = vi.fn(async () => {});
    const pending = enqueueVaultWrite("note:a", next);
    await enqueueVaultWrite("note:b", async () => {});
    expect(next).not.toHaveBeenCalled();
    release();
    await Promise.all([slow, pending]);
    expect(next).toHaveBeenCalledOnce();
  });
  it("does not repeat failed writes or block the next edit", async () => {
    const failed = vi.fn(async () => { throw new Error("offline"); });
    const first = enqueueVaultWrite("canvas:a", failed);
    const second = enqueueVaultWrite("canvas:a", async () => {});
    await expect(first).rejects.toThrow("offline");
    await second;
    expect(failed).toHaveBeenCalledOnce();
  });
});
