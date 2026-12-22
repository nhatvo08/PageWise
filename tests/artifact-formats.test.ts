import { describe, expect, it } from "vitest";
import {
  artifactExtension, boardSchema, buildArtifactSeed, buildArtifactRefinePrompt,
  buildVersionedStudioArtifacts, chartSchema, createArtifactRevisionSchema,
  detectStudioArtifactsInMarkdown, flashcardsSchema, parseArtifactData,
  parseSlideDeckFromCode, parseWorkbookFromCode, resolveArtifactKind, serializeSheetToCsv,
  type TemplateKind,
} from "@/features/artifacts";
import { inspectFileBufferToArtifact } from "@/features/artifacts/server";

const kinds: TemplateKind[] = [
  "docx", "xlsx", "pptx", "whiteboard", "svg", "mermaid", "chart", "html",
  "latex", "flashcards", "markdown", "react", "json", "ics", "csv", "code",
];

describe("Artifact Studio templates", () => {
  it.each(kinds)("keeps the %s format when the assistant edits the template", kind => {
    for (const locale of ["en", "vi"] as const) {
      const seed = buildArtifactSeed(kind, locale);
      const revision = createArtifactRevisionSchema.parse({
        sessionId: "s", artifactKey: "draft:123", source: "user",
        ...seed, content: seed.code, metadata: { aiCountBefore: 0 },
      });
      const row = { ...revision, metadata: revision.metadata!, id: "1", version: 1, createdAt: 1 };
      const [artifact] = buildVersionedStudioArtifacts([], [row]);
      const prompt = buildArtifactRefinePrompt({
        artifact, locale, latestCode: seed.code, instruction: "Improve",
      });
      const ai = detectStudioArtifactsInMarkdown(prompt);
      expect(ai).toHaveLength(1);
      expect(ai[0]).toMatchObject({ kind, artifactKey: row.artifactKey, title: seed.title });
      const versions = buildVersionedStudioArtifacts(ai, [row, {
        ...row, id: "2", metadata: { aiCountBefore: 1 },
      }]);
      expect(versions.map(a => a.source)).toEqual(["user","ai","user"]);
      expect(versions.map(a => a.version)).toEqual([1,2,3]);
    }
  });

  it("validates chart, card and board data before rendering", () => {
    expect(parseArtifactData(buildArtifactSeed("chart", "vi").code, chartSchema)?.values).toHaveLength(5);
    expect(parseArtifactData(buildArtifactSeed("whiteboard", "en").code, boardSchema)?.cards).toHaveLength(3);
    expect(parseArtifactData(buildArtifactSeed("flashcards", "en").code, flashcardsSchema)?.cards).toHaveLength(2);
    expect(parseArtifactData('{"labels":["x"],"values":[1,2]}', chartSchema)).toBeNull();
    expect(parseArtifactData('{"cards":[]}', flashcardsSchema)).toBeNull();
    expect(parseArtifactData('{"cards":[{"text":"x","x":-1,"y":5}]}', boardSchema)).toBeNull();
    expect(parseArtifactData('{"cards":', boardSchema)).toBeNull();
  });

  it("loads editable office formats from short fences and streams partial charts", () => {
    const fences = ["docs", "slides", "sheets"].map(language =>
      ["```" + language, "# Title", "```"].join("\n")
    ).join("\n") + '\n```chart title="Graph"\n{"labels":["first"]';
    const parts = detectStudioArtifactsInMarkdown(fences, { allowUnclosed: true });
    expect(parts.map(a => a.kind)).toEqual(["docx", "pptx", "xlsx", "chart"]);
    expect(parts[3].isStreaming).toBe(true);
    expect(parseWorkbookFromCode(buildArtifactSeed("xlsx", "vi").code, "xlsx").sheets[0].rows[4][1]).toBe("=SUM(B2:B4)");
    expect(parseSlideDeckFromCode(buildArtifactSeed("pptx", "vi").code).slides).toHaveLength(2);
  });

  it("round-trips a TSV with commas, quotes and tabs in cells", () => {
    const rows = [["ID", "Data"], ["1", 'a,b\t"c"']];
    const tsv = serializeSheetToCsv(rows, "\t");
    expect(parseWorkbookFromCode(tsv, "csv", "Sheet1", "\t").sheets[0].rows).toEqual(rows);
    expect(artifactExtension("csv", "tsv")).toBe("tsv");
  });

  it.each(["mp3","wav","ogg","webm"])("keeps %s binary data out of the source editor", async ext => {
    const file = await inspectFileBufferToArtifact({
      fileName: "sample." + ext, buffer: Buffer.from([255, 251]), id: "audio",
      origin: "workspace_file", fileUrl: "/sample",
    });
    expect(file).toMatchObject({ kind: "audio", code: "", metadata: { fileUrl: "/sample" } });
  });

  it.each(["chart","whiteboard","flashcards","latex"] as const)("reopens exported %s sources", async kind => {
    const code = buildArtifactSeed(kind, "vi").code;
    const fileName = "example." + artifactExtension(kind, kind);
    expect(resolveArtifactKind(fileName)).toBe(kind);
    const file = await inspectFileBufferToArtifact({
      fileName, buffer: Buffer.from(code), id: "file", origin: "attachment", fileUrl: "/sample",
    });
    expect(file).toMatchObject({ kind, code });
  });
});
