import "./helpers/legacy-route-context";
import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { getDb, getUploadsDir, resetDbForTests, schema } from "@/db";
import { extractJsonPayload } from "@/lib/ai/structured";
import {
  buildAttachmentContentDisposition,
  encodeRfc5987Value,
} from "@/lib/content-disposition";
import {
  createNote,
  createNoteSchema,
} from "@/features/notes/server";
import { POST as testProviderPOST } from "@/app/api/settings/providers/test/route";
import {
  PATCH as patchProviderPATCH,
  DELETE as deleteProviderDELETE,
} from "@/app/api/settings/providers/[id]/route";
import { POST as createProviderPOST } from "@/app/api/settings/providers/route";
import {
  isProviderEndpointChanged,
  requiresApiKeyReentry,
} from "@/lib/ai/provider-endpoint-security";
import { GET as downloadDocumentFile } from "@/app/api/documents/[id]/file/route";

describe("Phase 0 hardening: Content-Disposition for Unicode file names", () => {
  it("builds an ASCII-safe filename plus RFC 5987 UTF-8 filename*", () => {
    const header = buildAttachmentContentDisposition("bài giảng.docx");
    // No raw non-Latin-1 characters may reach HTTP headers
    expect(/[^\x00-\xff]/.test(header)).toBe(false);
    expect(header).toContain('filename="bai_giang.docx"');
    expect(header).toContain(
      `filename*=UTF-8''${encodeRfc5987Value("bài giảng.docx")}`
    );
  });

  it("produces a header accepted by the Fetch Headers implementation", () => {
    const header = buildAttachmentContentDisposition('Báo cáo "Q4"\nfinal.docx');
    const headers = new Headers({ "Content-Disposition": header });
    expect(headers.get("Content-Disposition")).toBe(header);
  });

  it("falls back to the provided fallback for empty/unsafe names", () => {
    expect(buildAttachmentContentDisposition("", "fallback.bin")).toContain(
      'filename="fallback.bin"'
    );
    expect(buildAttachmentContentDisposition('   ""   ', "x.bin")).toContain(
      "filename*=UTF-8''"
    );
  });
});

describe("Phase 0 hardening: LaTeX-aware JSON repair", () => {
  it.each([
    "\\rightarrow",
    "\\notin",
    "\\textbf{x}",
    "\\ne",
    "\\tfrac{1}{2}",
    "\\frac{a}{b}",
    "\\theta_0",
    "\\begin{pmatrix}",
    "\\alpha + \\sigma",
  ])("preserves LaTeX command %s instead of emitting control chars", (cmd) => {
    const raw = `{"formula":"$ ${cmd} $"}`;
    const payload = extractJsonPayload(raw, "object");
    expect(payload).toBeTruthy();
    const parsed = JSON.parse(payload!);
    expect(parsed.formula).toBe(`$ ${cmd} $`);
  });

  it("keeps genuine JSON escapes (newline, tab, quote, unicode) intact", () => {
    const raw = JSON.stringify({ text: 'line\nnew tab\tquote" uni\u00e9' });
    const payload = extractJsonPayload(raw, "object");
    expect(JSON.parse(payload!)).toEqual({
      text: 'line\nnew tab\tquote" uni\u00e9',
    });
  });
});

describe("Phase 0 hardening: provider endpoint change must not reuse stored API key", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-phase0-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const jsonReq = (body: unknown) =>
    new Request("http://localhost/api/settings/providers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  it("rejects testing a saved provider against a different baseUrl without a new API key", async () => {
    const created = await createProviderPOST(
      jsonReq({
        name: "Saved",
        providerType: "openai-compatible",
        baseUrl: "https://api.example.com/v1",
        apiKey: "sk-saved-secret",
        model: "gpt-4o-mini",
      })
    );
    expect(created.status).toBe(201);
    const { id } = await created.json();

    const res = await testProviderPOST(
      jsonReq({
        providerId: id,
        providerType: "openai-compatible",
        baseUrl: "https://attacker.example/v1",
        model: "gpt-4o-mini",
      })
    );
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(String(data.error)).toMatch(/API key/i);
  });

  it("rejects changing providerType without a new API key", async () => {
    const created = await createProviderPOST(
      jsonReq({
        name: "Saved2",
        providerType: "openai",
        baseUrl: "",
        apiKey: "sk-saved-2",
        model: "gpt-4o-mini",
      })
    );
    const { id } = await created.json();

    const res = await testProviderPOST(
      jsonReq({
        providerId: id,
        providerType: "anthropic",
        model: "claude-sonnet-4-20250514",
      })
    );
    expect(res.status).toBe(400);
  });

  it("classifies endpoint changes and key-reuse safely", () => {
    const base = {
      savedProviderType: "openai-compatible" as const,
      savedBaseUrl: "https://api.example.com/v1",
    };
    expect(
      isProviderEndpointChanged({ ...base, nextProviderType: "openai-compatible", nextBaseUrl: "https://api.example.com/v1/" })
    ).toBe(false);
    expect(
      isProviderEndpointChanged({ ...base, nextProviderType: "openai-compatible", nextBaseUrl: "https://attacker.example/v1" })
    ).toBe(true);
    expect(
      isProviderEndpointChanged({ ...base, nextProviderType: "anthropic", nextBaseUrl: undefined })
    ).toBe(true);

    const reuseBase = {
      ...base,
      nextProviderType: "openai-compatible" as const,
      nextBaseUrl: "https://attacker.example/v1",
      hasStoredKey: true,
    };
    // Same destination may reuse the stored key
    expect(requiresApiKeyReentry({ ...reuseBase, nextBaseUrl: "https://api.example.com/v1", hasNewKey: false })).toBe(false);
    // Changed destination without new key must be rejected
    expect(requiresApiKeyReentry({ ...reuseBase, hasNewKey: false })).toBe(true);
    // Supplying a new key or clearing the stored key is allowed
    expect(requiresApiKeyReentry({ ...reuseBase, hasNewKey: true })).toBe(false);
    expect(requiresApiKeyReentry({ ...reuseBase, hasNewKey: false, clearApiKey: true })).toBe(false);
    // No stored key -> nothing to leak
    expect(requiresApiKeyReentry({ ...reuseBase, hasStoredKey: false, hasNewKey: false })).toBe(false);
  });

  it("rejects PATCH that changes baseUrl while keeping the stored key", async () => {
    const created = await createProviderPOST(
      jsonReq({
        name: "Saved4",
        providerType: "openai-compatible",
        baseUrl: "https://api.example.com/v1",
        apiKey: "sk-saved-4",
        model: "gpt-4o-mini",
      })
    );
    const { id } = await created.json();

    const res = await patchProviderPATCH(
      jsonReq({ baseUrl: "https://attacker.example/v1" }),
      { params: Promise.resolve({ id }) }
    );
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(String(data.error)).toMatch(/API key/i);
  });

  it("allows PATCH when the baseUrl is unchanged or a new key is provided", async () => {
    const created = await createProviderPOST(
      jsonReq({
        name: "Saved5",
        providerType: "openai-compatible",
        baseUrl: "https://api.example.com/v1",
        apiKey: "sk-saved-5",
        model: "gpt-4o-mini",
      })
    );
    const { id } = await created.json();

    const same = await patchProviderPATCH(
      jsonReq({ name: "Renamed", baseUrl: "https://api.example.com/v1" }),
      { params: Promise.resolve({ id }) }
    );
    expect(same.status).toBe(200);

    const withKey = await patchProviderPATCH(
      jsonReq({ baseUrl: "https://new.example.com/v1", apiKey: "sk-new-5" }),
      { params: Promise.resolve({ id }) }
    );
    expect(withKey.status).toBe(200);
  });

  it("allows DELETE regardless of endpoint guard", async () => {
    const created = await createProviderPOST(
      jsonReq({
        name: "Saved6",
        providerType: "openai-compatible",
        baseUrl: "https://api.example.com/v1",
        apiKey: "sk-saved-6",
        model: "gpt-4o-mini",
      })
    );
    const { id } = await created.json();
    const res = await deleteProviderDELETE(
      new Request("http://localhost/api/settings/providers/" + id, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id }) }
    );
    expect(res.status).toBe(200);
  });
});

describe("Phase 0 smoke: notes service still works after hardening", () => {
  let tmpDir: string;
  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-phase0-notes-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });
  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
  it("creates a note with Unicode diacritics", () => {
    const note = createNote(
      createNoteSchema.parse({ title: "Bài giảng", content: "#Bài" })
    );
    expect(note.title).toBe("Bài giảng");
  });
});

describe("Phase 0 hardening: document file download route", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-phase0-file-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("serves a non-PDF document whose original name contains Vietnamese diacritics", async () => {
    const storedPath = "doc_unicode.docx";
    fs.writeFileSync(path.join(getUploadsDir(), storedPath), Buffer.from("PK fake docx"));
    const now = Date.now();
    getDb()
      .insert(schema.documents)
      .values({
        id: "doc_unicode",
        title: "Bài giảng",
        author: "",
        fileType: "docx",
        fileName: "bài giảng.docx",
        filePath: storedPath,
        fileSize: 10,
        totalUnits: 1,
        currentUnit: 1,
        readingProgress: 0,
        tocJson: "[]",
        tagsJson: "[]",
        folder: "",
        ocrStatus: "none",
        scannedPagesJson: "[]",
        createdAt: now,
        lastOpenedAt: now,
      })
      .run();

    const res = await downloadDocumentFile(
      new Request("http://localhost/api/documents/doc_unicode/file"),
      { params: Promise.resolve({ id: "doc_unicode" }) }
    );
    expect(res.status).toBe(200);
    const disposition = res.headers.get("Content-Disposition") || "";
    expect(disposition).toContain('filename="bai_giang.docx"');
    expect(disposition).toContain("filename*=UTF-8''");
    expect(res.headers.get("Content-Security-Policy")).toBe("sandbox");
  });
});
