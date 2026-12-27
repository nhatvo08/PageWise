import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { extractWebMeta } from "@/core";
import { resetDbForTests } from "@/db";
import { ingestDocument } from "@/lib/adapters";
import { isMhtmlBuffer, parseMhtmlBuffer } from "@/lib/adapters/web/mhtml";
import { archiveWebImages, rewriteHtmlMediaUrls } from "@/lib/adapters/web/media-archiver";
import { resolveSafeDocumentMediaPath } from "@/lib/security/media-path";

// Valid 1x1 transparent PNG
const TINY_PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
const TINY_PNG_DATA_URL = `data:image/png;base64,${TINY_PNG_B64}`;

describe("MHTML Parser & Local Web Media Archiver", () => {
  let tmpDir: string;
  let prevDataDir: string | undefined;

  beforeEach(() => {
    prevDataDir = process.env.PAGEWISE_DATA_DIR;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-mhtml-test-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    if (prevDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = prevDataDir;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("parses MHTML archives with quoted-printable HTML and embedded base64 images", () => {
    const boundary = "----MultipartBoundary--Test1234";
    const mhtml = [
      "MIME-Version: 1.0",
      "Subject: Saved Facebook Guide",
      "Snapshot-Content-Location: https://example.com/guide",
      `Content-Type: multipart/related; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      "Content-Type: text/html; charset=utf-8",
      "Content-Transfer-Encoding: quoted-printable",
      "Content-Location: https://example.com/guide",
      "",
      "<html><body><article><h1>Hello MHTML</h1><p>Offline=20content</p><img src=3D\"https://cdn.example.com/pic.png\" /></article></body></html>",
      `--${boundary}`,
      "Content-Type: image/png",
      "Content-Transfer-Encoding: base64",
      "Content-Location: https://cdn.example.com/pic.png",
      "",
      TINY_PNG_B64,
      `--${boundary}--`,
      "",
    ].join("\r\n");

    const buf = Buffer.from(mhtml, "utf8");
    expect(isMhtmlBuffer(buf, "saved.mhtml")).toBe(true);

    const parsed = parseMhtmlBuffer(buf);
    expect(parsed.sourceUrl).toBe("https://example.com/guide");
    expect(parsed.subject).toBe("Saved Facebook Guide");
    expect(parsed.html).toContain("Offline content");
    expect(parsed.assets).toHaveLength(1);
    expect(parsed.assets[0].originalUrl).toBe("https://cdn.example.com/pic.png");
    expect(parsed.assets[0].buffer?.length).toBeGreaterThan(20);
  });

  it("archives inline & client images safely while rejecting SVG data URLs", async () => {
    const svgUrl = "data:image/svg+xml;base64,PHN2Zz48c2NyaXB0PmFsZXJ0KDEpPC9zY3JpcHQ+PC9zdmc+";
    const res = await archiveWebImages({
      urls: ["https://fbcdn.test/img1.png", TINY_PNG_DATA_URL, svgUrl],
      clientAssets: [
        { originalUrl: "https://fbcdn.test/img1.png", dataUrl: TINY_PNG_DATA_URL },
      ],
      enabled: false,
    });

    expect(res.assets).toHaveLength(2);
    expect(res.urlMap.get("https://fbcdn.test/img1.png")).toBe("__PW_MEDIA__/web_01.png");
    expect(res.urlMap.get(TINY_PNG_DATA_URL)).toBe("__PW_MEDIA__/web_02.png");
    expect(res.urlMap.has(svgUrl)).toBe(false);

    const rewritten = rewriteHtmlMediaUrls(
      `<p><img src="https://fbcdn.test/img1.png" alt="ok" /></p>`,
      res.urlMap
    );
    expect(rewritten).toContain('src="__PW_MEDIA__/web_01.png"');
  });

  it("ingests an MHTML upload and serves extracted images via /api/documents/[id]/media/", async () => {
    const boundary = "----PWBound99";
    const mhtml = [
      "MIME-Version: 1.0",
      "Snapshot-Content-Location: https://blog.example.com/offline-test",
      `Content-Type: multipart/related; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      "Content-Type: text/html; charset=utf-8",
      "Content-Transfer-Encoding: 8bit",
      "",
      `<html><body><article><h1>Offline Test</h1><p>This article carries an archived image.</p><img src="https://blog.example.com/hero.png" /></article></body></html>`,
      `--${boundary}`,
      "Content-Type: image/png",
      "Content-Transfer-Encoding: base64",
      "Content-Location: https://blog.example.com/hero.png",
      "",
      TINY_PNG_B64,
      `--${boundary}--`,
      "",
    ].join("\r\n");

    const saved = await ingestDocument({
      buffer: Buffer.from(mhtml, "utf8"),
      fileName: "offline-test.mhtml",
      folder: "Web",
      tags: ["archive"],
    });

    expect(saved.id).toBeTruthy();
    const resolved = resolveSafeDocumentMediaPath(saved.id, ["web_01.png"]);
    expect(resolved).not.toBeNull();
    expect(resolved?.contentType).toBe("image/png");
    expect(fs.existsSync(resolved!.filePath)).toBe(true);

    // Ensure mediaMeta has bound /api/documents/<id>/media/ URLs
    const { getDb, schema } = await import("@/db");
    const { eq } = await import("drizzle-orm");
    const row = getDb().select().from(schema.documents).where(eq(schema.documents.id, saved.id)).get();
    const meta = extractWebMeta(JSON.parse(row!.mediaMetaJson || "{}"));
    expect(meta?.captureSource).toBe("mhtml");
    expect(meta?.coverImage).toBe(`/api/documents/${saved.id}/media/web_01.png`);
    expect(row!.renderedJson).toContain(`/api/documents/${saved.id}/media/web_01.png`);
  });
});
