import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { asSchema, type ToolSet } from "ai";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { resetDbForTests } from "@/db";
import { officeOpSchema } from "@/features/artifacts/server";
import { buildArtifactTools, buildNoteTools } from "@/features/chat/server";
import { buildMetaTools, savePreferences } from "@/features/chat-extensions/server";
import { quizResponseSchema } from "@/features/quiz/server";
import {
  openAiSafeJsonValue,
  openAiSafeRecord,
  sanitizeExternalJsonSchema,
} from "@/lib/ai/json-schema-compat";

function findPropertyNamesPaths(node: unknown, currentPath = "$"): string[] {
  if (!node || typeof node !== "object") return [];
  if (Array.isArray(node)) {
    return node.flatMap((item, idx) =>
      findPropertyNamesPaths(item, `${currentPath}[${idx}]`)
    );
  }
  const hits: string[] = [];
  for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
    const nextPath = `${currentPath}.${k}`;
    if (k === "propertyNames") hits.push(nextPath);
    hits.push(...findPropertyNamesPaths(v, nextPath));
  }
  return hits;
}

async function assertToolSetHasNoPropertyNames(tools: ToolSet) {
  for (const [name, t] of Object.entries(tools)) {
    const inputSchema = (t as { inputSchema?: unknown }).inputSchema;
    if (!inputSchema) continue;
    const resolved = await asSchema(inputSchema as never).jsonSchema;
    expect(
      findPropertyNamesPaths(resolved),
      `Tool "${name}" emitted unsupported propertyNames`
    ).toEqual([]);
  }
}

describe("OpenAI JSON Schema compatibility helpers", () => {
  it("openAiSafeRecord emits no propertyNames while enforcing value types and key regex", async () => {
    const schema = openAiSafeRecord(
      z.number(),
      /^[A-Z]+[1-9]\d*$/,
      "Invalid cell ref"
    );
    const json = await asSchema(schema).jsonSchema;
    expect(findPropertyNamesPaths(json)).toEqual([]);
    expect(json).toMatchObject({
      type: "object",
      additionalProperties: { type: "number" },
    });

    expect(schema.safeParse({ A1: 10, BC22: 3.5 }).success).toBe(true);
    expect(schema.safeParse({ "123": 10 }).success).toBe(false);
    expect(schema.safeParse({ A1: "not-a-number" }).success).toBe(false);
  });

  it("openAiSafeJsonValue emits no propertyNames and accepts JSON values", async () => {
    const json = await asSchema(openAiSafeJsonValue).jsonSchema;
    expect(findPropertyNamesPaths(json)).toEqual([]);
    expect(JSON.stringify(json)).not.toContain('"$ref":"#"');

    for (const valid of ["abc", 42, true, null, [1, "x"], { a: 1 }]) {
      expect(openAiSafeJsonValue.safeParse(valid).success).toBe(true);
    }
    expect(openAiSafeJsonValue.safeParse(undefined).success).toBe(false);
  });

  it("sanitizeExternalJsonSchema recursively strips string propertyNames without mutating input", () => {
    const source: Record<string, unknown> = {
      type: "object",
      propertyNames: { type: "string", pattern: "^[a-z]+$" },
      properties: {
        nested: {
          type: "object",
          propertyNames: { type: "string" },
          additionalProperties: {
            type: "object",
            propertyNames: { minLength: 1 },
            additionalProperties: { type: "string" },
          },
        },
        itemsList: {
          type: "array",
          items: {
            anyOf: [
              { type: "string" },
              {
                type: "object",
                propertyNames: { type: "string" },
                additionalProperties: true,
              },
            ],
          },
        },
      },
      $defs: {
        mapDef: {
          type: "object",
          propertyNames: { type: "string" },
          additionalProperties: { type: "number" },
        },
      },
    };

    const snapshot = JSON.stringify(source);
    const cleaned = sanitizeExternalJsonSchema(source);
    expect(findPropertyNamesPaths(cleaned)).toEqual([]);
    expect(JSON.stringify(source)).toBe(snapshot);
  });
});

describe("PageWise AI schemas emit no JSON Schema propertyNames", () => {
  let tmpDir: string;
  const previousDataDir = process.env.PAGEWISE_DATA_DIR;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-schema-compat-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    if (previousDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = previousDataDir;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("officeOpSchema and artifact tools emit no propertyNames and still validate cell refs", async () => {
    const json = await asSchema(officeOpSchema).jsonSchema;
    expect(findPropertyNamesPaths(json)).toEqual([]);

    expect(
      officeOpSchema.safeParse({
        op: "set_cells",
        cells: { A1: "Total", B2: 42 },
      }).success
    ).toBe(true);
    expect(
      officeOpSchema.safeParse({
        op: "set_cells",
        cells: { "1A": "bad" },
      }).success
    ).toBe(false);

    const artifactTools = buildArtifactTools({
      locale: "en",
      sessionId: "s1",
      existingRows: [],
    });
    await assertToolSetHasNoPropertyNames(artifactTools);
  });

  it("note tools emit no propertyNames", async () => {
    const noteTools = buildNoteTools({
      locale: "en",
      read: true,
      write: true,
      library: true,
    });
    await assertToolSetHasNoPropertyNames(noteTools);
  });

  it("chat-extension meta tools emit no propertyNames", async () => {
    savePreferences({ metaTools: true });
    const metaTools = buildMetaTools({ surface: "reader" });
    expect(Object.keys(metaTools).length).toBeGreaterThan(0);
    await assertToolSetHasNoPropertyNames(metaTools);
  });

  it("quizResponseSchema emits no propertyNames and still validates optionExplanations", async () => {
    const json = await asSchema(quizResponseSchema).jsonSchema;
    expect(findPropertyNamesPaths(json)).toEqual([]);

    expect(
      quizResponseSchema.safeParse({
        questions: [
          {
            type: "mcq",
            question: "What is 2 + 2?",
            options: ["3", "4"],
            optionExplanations: { "3": "Too low", "4": "Correct" },
            correctAnswer: "4",
          },
        ],
      }).success
    ).toBe(true);
    expect(
      quizResponseSchema.safeParse({
        questions: [
          {
            type: "mcq",
            question: "What is 2 + 2?",
            options: ["3", "4"],
            optionExplanations: { "4": 123 },
            correctAnswer: "4",
          },
        ],
      }).success
    ).toBe(false);
  });
});
