import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import JSZip from "jszip";
import { resetDbForTests } from "@/db";
import {
  isPrivateOrLocalIp,
  validateExternalUrlSyntax,
} from "@/lib/security/url-guard";
import {
  exportFlashcardsToAnkiTsv,
  exportStudyNotesToMarkdown,
} from "@/lib/learning/exporter";
import { transformObsidianMarkdown } from "@/components/shared/obsidian-markdown";
import {
  createNote,
  createNoteFolder,
  createNoteSchema,
  dailyNoteSchema,
  exportVaultToZip,
  extractHeadings,
  extractInlineTags,
  extractWikiLinks,
  getNoteBacklinksAndOutgoing,
  importVaultFromZip,
  listNotesAndHighlights,
  resolveNoteImageAsset,
  saveNoteImageAsset,
  updateNote,
  updateNoteSchema,
} from "@/features/notes/server";

describe("Security: SSRF IPv6 & IPv4-mapped bypass guards", () => {
  it("blocks IPv4-mapped IPv6 in both dotted-quad and WHATWG normalized hex forms", () => {
    const blockedUrls = [
      "http://[::ffff:127.0.0.1]/admin",
      "http://[::ffff:7f00:1]/admin",
      "http://[::ffff:169.254.169.254]/latest/meta-data/",
      "http://[::ffff:a9fe:a9fe]/latest/meta-data/",
      "http://[0:0:0:0:0:ffff:7f00:1]/",
      "http://[64:ff9b::127.0.0.1]/",
      "http://[fc00::1]/",
      "http://[fd12:3456:789a::1]/",
      "http://[fe80::1]/",
      "http://[::1]/",
      "http://[2001:db8::1]/",
    ];
    for (const u of blockedUrls) {
      expect(() => validateExternalUrlSyntax(u)).toThrow();
    }

    expect(isPrivateOrLocalIp("::ffff:7f00:1")).toBe(true);
    expect(isPrivateOrLocalIp("::ffff:169.254.169.254")).toBe(true);
    expect(isPrivateOrLocalIp("2606:4700:4700::1111")).toBe(false);
    expect(() =>
      validateExternalUrlSyntax("https://[2606:4700:4700::1111]/")
    ).not.toThrow();
  });
});

describe("Obsidian Markdown transformer: zero #tag corruption of generated links", () => {
  it("preserves wikilinks, embeds, doc/unit links, anchors, math, and code while transforming inline tags", () => {
    const input = [
      "Link [[Deep Learning#Attention|Self-Attention]] and embed ![[Summary#Key]].",
      "Doc [[doc:d1|Book]] and unit [[unit:3|Page 3]] plus [Anchor](#section-1).",
      "Inline math $a + #not-a-tag + [[NotLink]]$ and display:",
      "$$",
      "x = #not_tag + [[NotLink2]]",
      "$$",
      "Real tag #ai/llm and `#code-tag`.",
      "```ts",
      "const x = '[[NotInCode]] #NotInCode';",
      "```",
    ].join("\n");

    const out = transformObsidianMarkdown(input, {
      enableUnitLinks: true,
      enableObsidian: true,
    });

    expect(out).toContain(
      "[Self-Attention](#pw-wiki-Deep%20Learning::Attention)"
    );
    expect(out).toContain("[Summary › Key](#pw-embed-Summary::Key)");
    expect(out).toContain("[📖 Book](#pw-doc-d1)");
    expect(out).toContain("[📍 Page 3](#pw-unit-3)");
    expect(out).toContain("[Anchor](#section-1)");
    expect(out).toContain("[#ai/llm](#pw-tag-ai%2Fllm)");

    // Must NOT corrupt generated #pw-* hrefs with nested tag links
    expect(out).not.toContain("(#pw-tag-pw-");
    expect(out).not.toContain("#pw-tag-section-1");
    expect(out).not.toContain("#pw-tag-not-a-tag");
    expect(out).not.toContain("#pw-tag-code-tag");
    expect(out).not.toContain("#pw-wiki-NotLink");
    expect(out).not.toContain("#pw-wiki-NotInCode");
  });
});

describe("Wikilink & inline tag parser edge cases", () => {
  it("handles Windows CRLF code fences, multi-backtick inline code, unclosed brackets, and binary embeds", () => {
    const crlfMd =
      "Intro [[Real Note]] and broken [[not closed\r\nThen [[Second Note]] and ![[diagram.png]].\r\n```md\r\n[[Hidden In CRLF Fence]]\r\n```\r\nInline ``[[Hidden Double Backtick]]``.";
    const links = extractWikiLinks(crlfMd);
    expect(links.map((l) => l.targetTitle)).toEqual(["Real Note", "Second Note"]);
  });

  it("extracts headings and inline tags without false positives or dropping valid alphabetic tags", () => {
    const md = [
      "## Intro to C#",
      "Tags: #add #bad #decade and #ff00aa #123456",
      "Link to heading [[#Section-One]] should not become a tag.",
    ].join("\n");

    const headings = extractHeadings(md);
    expect(headings[0]?.text).toBe("Intro to C#");

    const tags = extractInlineTags(md);
    expect(tags).toEqual(["add", "bad", "decade"]);
  });
});

describe("Exporter escaping safety", () => {
  it("escapes HTML entities in Anki TSV while preserving separator and intentional unit label markup", () => {
    const tsv = exportFlashcardsToAnkiTsv({
      deckTag: "Algorithms & <Data>",
      flashcards: [
        {
          front: "Check x < y && a > b",
          back: "Use <script>alert(1)</script>\nLine 2",
          unitLabel: "Page 1 <Intro>",
        },
      ],
    });
    expect(tsv).toContain("Check x &lt; y &amp;&amp; a &gt; b");
    expect(tsv).toContain("Use &lt;script&gt;alert(1)&lt;/script&gt;<br>Line 2");
    expect(tsv).toContain("<br><br><i>[Page 1 &lt;Intro&gt;]</i>");
  });

  it("escapes YAML frontmatter tags cleanly in Markdown export", () => {
    const md = exportStudyNotesToMarkdown({
      title: 'Note: "Quoted"',
      notes: [
        {
          title: "T1",
          content: "Body",
          category: "general",
          tags: ["c++:core", "a # comment"],
          unitIndex: null,
          unitLabel: "",
          isPinned: false,
          createdAt: 1,
          updatedAt: 1,
        },
      ],
    });
    expect(md).toContain('  - "c++:core"');
    expect(md).toContain('  - "a # comment"');
  });
});

describe("Vault service & schema regression guards", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-audit-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("removes deleted inline #tags when updating note content", () => {
    const note = createNote(
      createNoteSchema.parse({
        title: "Tag Sync",
        content: "Body with #oldtag and #keeptag",
      })
    );
    expect(note.tags).toEqual(expect.arrayContaining(["oldtag", "keeptag"]));

    const updated = updateNote(note.id, {
      content: "Body with #keeptag and #newtag",
    });
    expect(updated).not.toBeNull();
    expect(updated!.tags).not.toContain("oldtag");
    expect(updated!.tags).toEqual(expect.arrayContaining(["keeptag", "newtag"]));
  });

  it("enforces Unicode word boundaries and masks code/links in unlinked mentions", () => {
    createNote(
      createNoteSchema.parse({
        title: "Art",
        content: "About visual art.",
      })
    );
    const partialOnly = createNote(
      createNoteSchema.parse({
        title: "Start Up",
        content: "We start every part carefully. Also `Art` in code.",
      })
    );
    const realMention = createNote(
      createNoteSchema.parse({
        title: "Museum",
        content: "Modern Art is inspiring.",
      })
    );

    const allNotes = listNotesAndHighlights({}).notes;
    const artNote = allNotes.find((n) => n.title === "Art")!;
    const bl = getNoteBacklinksAndOutgoing(artNote.id);
    expect(bl.unlinkedMentions.map((m) => m.sourceNoteId)).toEqual([
      realMention.id,
    ]);
    expect(bl.unlinkedMentions.some((m) => m.sourceNoteId === partialOnly.id)).toBe(
      false
    );
  });

  it("rejects duplicate sibling folders, invalid calendar dates, and unsafe property keys", () => {
    const parentA = createNoteFolder({ name: "Math", parentId: null, icon: "", sortOrder: 0 });
    expect(() =>
      createNoteFolder({ name: "math", parentId: null, icon: "", sortOrder: 1 })
    ).toThrow(/already exists/i);
    // Same name under a different parent is valid
    const nested = createNoteFolder({
      name: "Math",
      parentId: parentA.id,
      icon: "",
      sortOrder: 0,
    });
    expect(nested.parentId).toBe(parentA.id);

    expect(dailyNoteSchema.safeParse({ date: "2026-02-31" }).success).toBe(false);
    expect(dailyNoteSchema.safeParse({ date: "2026-02-29" }).success).toBe(false);
    expect(dailyNoteSchema.safeParse({ date: "2024-02-29" }).success).toBe(true);

    // Prototype-pollution keys are either rejected or stripped by Zod v4
    const protoRes = updateNoteSchema.safeParse({
      properties: JSON.parse('{"__proto__":"bad"}'),
    });
    if (protoRes.success) {
      expect(
        Object.prototype.hasOwnProperty.call(
          protoRes.data.properties || {},
          "__proto__"
        )
      ).toBe(false);
    }
    expect(
      updateNoteSchema.safeParse({
        properties: { constructor: "bad" },
      }).success
    ).toBe(false);
    expect(
      updateNoteSchema.safeParse({
        properties: { prototype: "bad" },
      }).success
    ).toBe(false);
    expect(
      updateNoteSchema.safeParse({ properties: { "bad:key": "x" } }).success
    ).toBe(false);
    expect(
      updateNoteSchema.safeParse({ properties: { status: "done" } }).success
    ).toBe(true);
  });

  it("handles corrupt ZIPs, invalid .canvas payloads, and nested subfolder image attachments cleanly", async () => {
    await expect(
      importVaultFromZip(Buffer.from("not a zip file", "utf8"))
    ).rejects.toThrow(/Invalid or corrupted ZIP/i);

    const badZip = new JSZip();
    badZip.file("broken.canvas", "{not-json");
    badZip.file("invalid-schema.canvas", JSON.stringify({ nodes: "nope" }));
    badZip.file("Good.md", "---\ntags: [\"a, b\", \"c:d\"]\n---\nHello world");
    const badZipBuf = await badZip.generateAsync({ type: "nodebuffer" });

    const importSummary = await importVaultFromZip(badZipBuf);
    expect(importSummary.notesImported).toBe(1);
    expect(importSummary.canvasesImported).toBe(0);
    expect(importSummary.warnings.length).toBeGreaterThanOrEqual(2);

    const importedGood = listNotesAndHighlights({}).notes.find(
      (n) => n.title === "Good"
    );
    expect(importedGood?.tags).toEqual(expect.arrayContaining(["a, b", "c:d"]));

    // Subfolder note with image attachment exports relative ../attachments/ path and re-imports
    const subFolder = createNoteFolder({
      name: "Physics",
      parentId: null,
      icon: "",
      sortOrder: 0,
    });
    const pngBytes = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      "base64"
    );
    const savedImg = saveNoteImageAsset(pngBytes, "wave chart.png");
    createNote(
      createNoteSchema.parse({
        title: "Optics",
        folderId: subFolder.id,
        content: `Figure:\n\n${savedImg.markdown}\n`,
      })
    );

    const exportedZipBuf = await exportVaultToZip();
    const parsedZip = await JSZip.loadAsync(exportedZipBuf);
    const opticsMd = await parsedZip.file("Physics/Optics.md")?.async("string");
    expect(opticsMd).toContain("../attachments/");

    const tmpDir2 = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-audit2-"));
    try {
      process.env.PAGEWISE_DATA_DIR = tmpDir2;
      resetDbForTests();
      const res = await importVaultFromZip(exportedZipBuf);
      expect(res.notesImported).toBeGreaterThanOrEqual(2);
      const reOptics = listNotesAndHighlights({}).notes.find(
        (n) => n.title === "Optics"
      );
      const m = /!\[[^\]]*\]\(\/api\/notes\/assets\/([^)]+)\)/.exec(
        reOptics?.content || ""
      );
      expect(m).toBeTruthy();
      expect(resolveNoteImageAsset(m![1])?.contentType).toBe("image/png");
    } finally {
      resetDbForTests();
      fs.rmSync(tmpDir2, { recursive: true, force: true });
    }
  });
});
