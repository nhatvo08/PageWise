import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import JSZip from "jszip";
import { NextRequest } from "next/server";
import {
  evaluateApiMutation,
  getBasicAuthConfig,
  verifyBasicAuth,
  verifyClipperToken,
} from "@/lib/security/request-guard";
import {
  parseFormDataWithLimit,
  readRequestBodyWithLimit,
} from "@/lib/security/request-body";
import { assertSafeZipArchive } from "@/lib/adapters/zip-safety";
import {
  isHttpUrl,
  isPrivateOrLocalIp,
  resolveSafeExternalUrl,
  validateExternalUrlSyntax,
} from "@/lib/security/url-guard";
import { formatErrorResponse } from "@/shared/api/route-handler";
import {
  encryptSecret,
  decryptSecret,
  resetCryptoCacheForTests,
} from "@/lib/crypto";
import { assertSafeSyncDirectory } from "@/features/notes/server";
import { middleware } from "@/middleware";
import { POST as clipperPOST, OPTIONS as clipperOPTIONS } from "@/app/api/clipper/route";
import { resetDbForTests } from "@/db";
import { POST as createProviderPOST } from "@/app/api/settings/providers/route";
import {
  PATCH as patchProviderPATCH,
  DELETE as deleteProviderDELETE,
} from "@/app/api/settings/providers/[id]/route";
import { getActiveEmbeddingProvider } from "@/lib/ai/provider-factory";

const headers = (values: Record<string, string>) => new Headers(values);

describe("Phase 2 security: request guard", () => {
  it("allows same-origin JSON mutations and rejects cross-site or simple requests", () => {
    expect(
      evaluateApiMutation({
        method: "POST",
        headers: headers({
          "content-type": "application/json; charset=utf-8",
          origin: "http://localhost:3000",
          "sec-fetch-site": "same-origin",
        }),
        pathname: "/api/notes",
        requestHost: "localhost:3000",
      }).ok
    ).toBe(true);

    expect(
      evaluateApiMutation({
        method: "POST",
        headers: headers({
          "content-type": "application/json",
          origin: "https://evil.example",
        }),
        pathname: "/api/notes",
        requestHost: "localhost:3000",
      })
    ).toMatchObject({ ok: false, status: 403 });

    expect(
      evaluateApiMutation({
        method: "POST",
        headers: headers({
          "content-type": "application/json",
          "sec-fetch-site": "cross-site",
        }),
        pathname: "/api/notes",
        requestHost: "localhost:3000",
      })
    ).toMatchObject({ ok: false, status: 403 });

    expect(
      evaluateApiMutation({
        method: "POST",
        headers: headers({
          "content-type": "text/plain",
          origin: "http://localhost:3000",
        }),
        pathname: "/api/notes",
        requestHost: "localhost:3000",
      })
    ).toMatchObject({ ok: false, status: 415 });

    expect(
      evaluateApiMutation({
        method: "POST",
        headers: headers({ "content-type": "multipart/form-data; boundary=abc" }),
        pathname: "/api/documents",
        requestHost: "localhost:3000",
      }).ok
    ).toBe(true);

    expect(
      evaluateApiMutation({
        method: "DELETE",
        headers: headers({}),
        pathname: "/api/notes/note_1",
        requestHost: "localhost:3000",
      }).ok
    ).toBe(true);
  });

  it("exempts configured Clipper origins from host-origin checks but still requires JSON", () => {
    expect(
      evaluateApiMutation({
        method: "POST",
        headers: headers({
          "content-type": "application/json",
          origin: "chrome-extension://allowed",
        }),
        pathname: "/api/clipper",
        requestHost: "localhost:3000",
      }).ok
    ).toBe(true);
    expect(
      evaluateApiMutation({
        method: "POST",
        headers: headers({
          "content-type": "text/plain",
          origin: "chrome-extension://allowed",
        }),
        pathname: "/api/clipper",
        requestHost: "localhost:3000",
      })
    ).toMatchObject({ ok: false, status: 415 });
  });

  it("verifies Basic Auth and Clipper tokens safely", () => {
    const auth = `Basic ${btoa("alice:s3cret")}`;
    expect(verifyBasicAuth(auth, "alice", "s3cret")).toBe(true);
    expect(verifyBasicAuth(auth, "alice", "wrong")).toBe(false);
    expect(verifyBasicAuth("Bearer abc", "alice", "s3cret")).toBe(false);

    expect(getBasicAuthConfig({})).toEqual({ mode: "disabled" });
    expect(getBasicAuthConfig({ PAGEWISE_BASIC_AUTH_USER: "u" })).toEqual({
      mode: "misconfigured",
    });
    expect(
      getBasicAuthConfig({
        PAGEWISE_BASIC_AUTH_USER: "u",
        PAGEWISE_BASIC_AUTH_PASS: "p",
      })
    ).toEqual({ mode: "enabled", user: "u", pass: "p" });

    expect(verifyClipperToken("tok", "tok")).toBe(true);
    expect(verifyClipperToken("bad", "tok")).toBe(false);
    expect(verifyClipperToken(undefined, "")).toBe(true);
  });

  it("blocks cross-site/plain-text mutations through the Next middleware", () => {
    const req = new NextRequest("http://localhost:3000/api/notes", {
      method: "POST",
      headers: { "content-type": "text/plain", origin: "http://localhost:3000" },
      body: "{}",
    });
    const res = middleware(req);
    expect(res.status).toBe(415);
  });

  it("allows the local app directly and refuses unauthenticated network access", () => {
    expect(middleware(new NextRequest("http://localhost:3000/notes")).status).toBe(200);
    expect(middleware(new NextRequest("http://127.0.0.1:3000/api/notes")).status).toBe(200);
    expect(middleware(new NextRequest("http://example.org/api/notes")).status).toBe(403);
  });

  it("enforces Basic Auth when configured", () => {
    process.env.PAGEWISE_BASIC_AUTH_USER = "alice";
    process.env.PAGEWISE_BASIC_AUTH_PASS = "s3cret";
    try {
      const blocked = middleware(new NextRequest("http://localhost:3000/notes"));
      expect(blocked.status).toBe(401);
      expect(blocked.headers.get("WWW-Authenticate")).toContain("Basic");

      const allowed = middleware(
        new NextRequest("http://localhost:3000/notes", {
          headers: { authorization: `Basic ${btoa("alice:s3cret")}` },
        })
      );
      expect(allowed.status).not.toBe(401);
    } finally {
      delete process.env.PAGEWISE_BASIC_AUTH_USER;
      delete process.env.PAGEWISE_BASIC_AUTH_PASS;
    }
  });

  it("never leaks internal error messages in 500 responses", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const res = formatErrorResponse(
        new Error("ENOENT: /secret/path/data/pagewise.db failed")
      );
      expect(res.status).toBe(500);
      const data = await res.json();
      expect(data.error).toBe("Internal server error");
      expect(JSON.stringify(data)).not.toContain("/secret/path");
    } finally {
      errorSpy.mockRestore();
    }
  });
});

describe("Phase 2 security: upload/ZIP/SSRF hardening", () => {
  it("limits request bodies and multipart form data by actual bytes", async () => {
    const big = new Request("http://localhost/upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "x".repeat(500),
    });
    await expect(readRequestBodyWithLimit(big, 50)).rejects.toMatchObject({
      status: 413,
    });

    const small = new Request("http://localhost/upload", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "hello",
    });
    expect((await readRequestBodyWithLimit(small, 50)).toString()).toBe("hello");

    const validForm = new Request("http://localhost/upload", {
      method: "POST",
      headers: {
        "content-type": "multipart/form-data; boundary=b1",
      },
      body: `--b1\r\nContent-Disposition: form-data; name="field"\r\n\r\nvalue\r\n--b1--\r\n`,
    });
    const form = await parseFormDataWithLimit(validForm, 1024);
    expect(form.get("field")).toBe("value");

    const tooBigForm = new Request("http://localhost/upload", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=b2" },
      body: `--b2\r\nContent-Disposition: form-data; name="file"; filename="a.bin"\r\nContent-Type: application/octet-stream\r\n\r\n${"x".repeat(500)}\r\n--b2--\r\n`,
    });
    await expect(parseFormDataWithLimit(tooBigForm, 50)).rejects.toMatchObject({
      status: 413,
    });
  });

  it("rejects zip entries over the uncompressed caps", async () => {
    const zip = new JSZip();
    zip.file("big.txt", "x".repeat(5000));
    const buffer = await zip.generateAsync({ type: "nodebuffer" });
    await expect(
      assertSafeZipArchive(buffer, { maxEntryBytes: 100 })
    ).rejects.toThrow(/uncompressed|size/i);

    const smallZip = new JSZip();
    smallZip.file("small.txt", "ok");
    const smallBuffer = await smallZip.generateAsync({ type: "nodebuffer" });
    await expect(assertSafeZipArchive(smallBuffer)).resolves.toBeUndefined();
  });

  it("expands SSRF blocked ranges and accepts only HTTP(S) URLs", async () => {
    expect(() => validateExternalUrlSyntax("http://198.18.0.1/")).toThrow();
    expect(() => validateExternalUrlSyntax("http://198.51.100.1/")).toThrow();
    expect(() => validateExternalUrlSyntax("http://203.0.113.5/")).toThrow();
    expect(isPrivateOrLocalIp("2002:7f00:1::")).toBe(true);
    expect(isPrivateOrLocalIp("2001:0:4136:e378::1")).toBe(true);
    expect(isHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isHttpUrl("https://example.com/article")).toBe(true);
    await expect(resolveSafeExternalUrl("http://127.0.0.1/")).rejects.toThrow();
  });

  it("rejects UNC and PageWise internal sync directories", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p2-dir-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    try {
      expect(() =>
        assertSafeSyncDirectory("\\\\server\\share\\vault")
      ).toThrow();
      expect(() =>
        assertSafeSyncDirectory(path.join(tmpDir, "uploads"))
      ).toThrow();
      expect(() =>
        assertSafeSyncDirectory(path.join(tmpDir, "note-assets"))
      ).toThrow();
      const safe = path.join(tmpDir, "obsidian-vault");
      expect(assertSafeSyncDirectory(safe)).toBe(path.resolve(safe));
      if (process.platform === "win32") {
        const systemRoot = process.env.SystemRoot || process.env.windir;
        if (systemRoot) {
          expect(() => assertSafeSyncDirectory(systemRoot)).toThrow();
        }
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("Phase 2 security: crypto secret and Clipper CORS/token", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p2-crypto-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    delete process.env.PAGEWISE_SECRET;
    resetDbForTests();
    resetCryptoCacheForTests();
  });

  afterEach(() => {
    resetDbForTests();
    resetCryptoCacheForTests();
    delete process.env.PAGEWISE_SECRET;
    delete process.env.PAGEWISE_CLIPPER_ORIGINS;
    delete process.env.PAGEWISE_CLIPPER_TOKEN;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("fails closed on an empty or too-short encryption secret", () => {
    fs.writeFileSync(path.join(tmpDir, ".secret"), "   \n", "utf8");
    resetCryptoCacheForTests();
    expect(() => encryptSecret("sk-test")).toThrow(/secret/i);

    fs.writeFileSync(path.join(tmpDir, ".secret"), "a".repeat(64), "utf8");
    resetCryptoCacheForTests();
    const encrypted = encryptSecret("sk-test");
    expect(decryptSecret(encrypted)).toBe("sk-test");

    process.env.PAGEWISE_SECRET = "short";
    resetCryptoCacheForTests();
    expect(() => encryptSecret("sk-test")).toThrow(/PAGEWISE_SECRET/i);
    delete process.env.PAGEWISE_SECRET;
    resetCryptoCacheForTests();
  });

  it("enforces the Clipper CORS allowlist and optional token", async () => {
    process.env.PAGEWISE_CLIPPER_ORIGINS = "chrome-extension://allowed";
    process.env.PAGEWISE_CLIPPER_TOKEN = "clipper-secret";

    const makeReq = (origin: string, token?: string) =>
      new Request("http://localhost:3000/api/clipper", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: origin,
          ...(token ? { "X-PageWise-Clipper-Token": token } : {}),
        },
        body: JSON.stringify({
          mode: "note",
          url: "https://example.com/article",
          title: "Clipped",
          selectedText: "Selected text",
        }),
      });

    const wrongToken = await clipperPOST(makeReq("chrome-extension://allowed", "wrong"));
    expect(wrongToken.status).toBe(401);

    const otherOrigin = await clipperPOST(
      makeReq("https://evil.example", "clipper-secret")
    );
    expect(otherOrigin.status).toBe(201);
    expect(otherOrigin.headers.get("Access-Control-Allow-Origin")).toBeNull();

    const allowed = await clipperPOST(
      makeReq("chrome-extension://allowed", "clipper-secret")
    );
    expect(allowed.status).toBe(201);
    expect(allowed.headers.get("Access-Control-Allow-Origin")).toBe(
      "chrome-extension://allowed"
    );

    const preflight = await clipperOPTIONS(
      new Request("http://localhost:3000/api/clipper", {
        method: "OPTIONS",
        headers: { Origin: "https://evil.example" },
      })
    );
    expect(preflight.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });
});

describe("Phase 2 security: default embedding provider promotion", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-p2-provider-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const createProvider = async (
    name: string,
    embeddingModel: string,
    isDefaultEmbedding: boolean
  ): Promise<string> => {
    const res = await createProviderPOST(
      new Request("http://localhost:3000/api/settings/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          providerType: "openai-compatible",
          baseUrl: "https://api.example.com/v1",
          apiKey: "sk-test",
          model: "gpt-4o-mini",
          embeddingModel,
          isDefaultEmbedding,
        }),
      })
    );
    expect(res.status).toBe(201);
    const data = await res.json();
    return data.id as string;
  };

  it("promotes another embedding provider when the default is deleted or loses its model", async () => {
    const first = await createProvider(
      "Embed A",
      "text-embedding-3-small",
      true
    );
    const second = await createProvider(
      "Embed B",
      "text-embedding-3-large",
      false
    );
    expect(getActiveEmbeddingProvider()?.id).toBe(first);

    const deleted = await deleteProviderDELETE(
      new Request("http://localhost:3000/api/settings/providers/" + first, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: first }) }
    );
    expect(deleted.status).toBe(200);
    expect(getActiveEmbeddingProvider()?.id).toBe(second);

    const third = await createProvider(
      "Embed C",
      "text-embedding-3-small",
      true
    );
    const patched = await patchProviderPATCH(
      new Request("http://localhost:3000/api/settings/providers/" + third, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ embeddingModel: "" }),
      }),
      { params: Promise.resolve({ id: third }) }
    );
    expect(patched.status).toBe(200);
    expect(getActiveEmbeddingProvider()?.id).toBe(second);
  });
});
