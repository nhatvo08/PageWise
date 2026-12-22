import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { brotliCompressSync, deflateSync, gzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, resetDbForTests, schema } from "@/db";
import { importLibraryUrl, importUrlSchema } from "@/features/library/server";
import * as network from "@/lib/security/safe-fetch";
import * as media from "@/lib/adapters/media";
import JSZip from "jszip";

const source = "https://example.org/path/doc";
const input = (url = source) => importUrlSchema.parse({ url, folder: "Study", tags: ["web"] });

function respond(body: Buffer | string, mime = "text/html", url = source, status = 200) {
  return vi.spyOn(network, "fetchExternalFollowingSafeRedirects").mockResolvedValue({
    url: new URL(url),
    response: new Response(typeof body === "string" ? body : new Uint8Array(body), {
      status, headers: { "content-type": mime },
    }),
  });
}

describe("Library URL import", () => {
  let dir: string;
  beforeEach(() => {
    vi.stubEnv("PAGEWISE_URL_RENDER", "0");
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-url-test-"));
    vi.stubEnv("PAGEWISE_DATA_DIR", dir);
    resetDbForTests();
  });
  afterEach(() => {
    resetDbForTests();
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("accepts bare hosts, international names and valid ports, rejecting credentials and non-web links", () => {
    expect(input("  example.org:8080/post?q=1#faq ").url).toBe("https://example.org:8080/post?q=1#faq");
    expect(input("//münchen.example/a b").url).toBe("https://xn--mnchen-3ya.example/a%20b");
    for (const url of ["data:text/html,hi", "file:///var", "ftp://example.org", "user:pass@example.org", "https://a@b.com", "bad url"]) {
      expect(importUrlSchema.safeParse({ url }).success).toBe(false);
    }
  });

  it("saves the final source, metadata, sections, tables, images and searchable text without navigation or scripts", async () => {
    const fetch = respond([
      '<html><head><base href="/docs/v2/"><title>Site</title>',
      '<meta property="og:title" content="Bài học"><meta name="author" content="Nguyễn An"></head>',
      '<body><nav>Skip menu</nav><main><article><h1>Bài học</h1><p>First chapter</p>',
      '<a href="part">Next</a><img data-src="../diagram.png" onerror="bad()">',
      '<img srcset="lo.png 1x, hi.png 2x"><script>tracker()</script></article>',
      '<article><h2>Chapter two</h2><table><tr><td>Alpha</td><td>Beta</td></tr></table>',
      '<pre><code class="language-js">let x = 1;</code></pre><a href="javascript:bad()">Unsafe</a>',
      '</article></main></body></html>',
    ].join(""), "text/html", "https://final.example/read");
    const result = await importLibraryUrl(input(), "vi");
    expect(fetch).toHaveBeenCalledWith(source, expect.objectContaining({
      maxResponseBytes: 10 * 1024 * 1024, signal: expect.any(AbortSignal),
    }), 6);
    expect(result.title).toBe("Bài học");
    expect(result.totalUnits).toBeGreaterThanOrEqual(2);
    const doc = getDb().select().from(schema.documents).get()!;
    expect(doc).toMatchObject({ author: "Nguyễn An", sourceUrl: "https://final.example/read", folder: "Study", tagsJson: '["web"]' });
    const html = JSON.parse(doc.renderedJson!).map((s: { content: string }) => s.content).join("");
    expect(html).toContain("https://final.example/docs/v2/part");
    expect(html).toContain("https://final.example/docs/diagram.png");
    expect(html).toContain("https://final.example/docs/v2/hi.png");
    expect(html).toContain('class="language-js"');
    expect(html).not.toMatch(/Skip menu|onerror|tracker|javascript:/);
    const chunks = getDb().select().from(schema.documentChunks).all().map((c) => c.content).join(" ");
    expect(chunks).toMatch(/First chapter[\s\S]*Alpha Beta/);
  });

  it("recovers JSON-LD from a JavaScript shell as inert paragraphs", async () => {
    const article = { headline: "Study", author: { name: "An" }, articleBody: "First paragraph\nSecond paragraph <img src=x>" };
    respond('<html><head><script type="application/ld+json">' + JSON.stringify({ "@graph": [article] }) +
      '</script></head><body><main>Loading...</main></body></html>');
    const result = await importLibraryUrl(input());
    expect(result.title).toBe("Study");
    const doc = getDb().select().from(schema.documents).get()!;
    expect(doc.author).toBe("An");
    expect(doc.renderedJson).toContain("Second paragraph &lt;img");
    expect(doc.renderedJson).not.toContain("Loading");
  });

  it("imports a public post from a dynamic shell without indexing private application state", async () => {
    const post = { title: "Guide", contentHtml: '<h2>Part one</h2><p>Read me</p><script>bad()</script>' };
    const data = JSON.stringify({ props: { pageProps: { post, settings: "irrelevant data" } } })
      .replaceAll("<", "\\u003c");
    respond('<main>Loading…</main><script id="__NEXT_DATA__" type="application/json">' + data + '</script>');
    expect((await importLibraryUrl(input())).title).toBe("Guide");
    const doc = getDb().select().from(schema.documents).get()!;
    expect(doc.renderedJson).toContain("Read me");
    expect(doc.renderedJson).not.toMatch(/irrelevant data|bad\(\)|Loading/);
  });

  it("keeps the wiki heading and article while omitting language menus and categories", async () => {
    respond('<main class="mw-body"><header><h1 id="firstHeading">Earth</h1>Languages</header>' +
      '<section id="mw-content-text"><div class="mw-parser-output"><p>Earth is a planet.</p>' +
      '<span class="mw-editsection">Edit</span></div></section><div>Categories</div></main>');
    await importLibraryUrl(input());
    const doc = getDb().select().from(schema.documents).get()!;
    expect(doc.renderedJson).toContain("<h1>Earth</h1>");
    expect(doc.renderedJson).toContain("Earth is a planet.");
    expect(doc.renderedJson).not.toMatch(/Languages|Edit|Categories/);
  });

  it("decodes legacy HTML metadata and keeps Vietnamese file names", async () => {
    respond(Buffer.from('<html><head><meta charset="windows-1252"><title>Caf\xe9</title></head><body><main>Pi\xf1ata</main></body></html>', "latin1"),
      "text/html", "https://example.org/B%C3%A0i.html");
    expect((await importLibraryUrl(input())).title).toBe("Café");
    expect(getDb().select().from(schema.documents).get()?.fileName).toBe("Bài.html");
    expect(getDb().select().from(schema.documentChunks).get()?.content).toContain("Piñata");
  });

  it("uses the PPTX adapter for a direct download with no file extension", async () => {
    const zip = new JSZip();
    zip.file("ppt/slides/slide1.xml", '<p:sld xmlns:p="p" xmlns:a="a"><p:cSld><p:spTree><p:sp><p:txBody><a:p><a:r><a:t>Lecture one</a:t></a:r></a:p></p:txBody></p:sp></p:spTree></p:cSld></p:sld>');
    respond(await zip.generateAsync({ type: "nodebuffer" }), "application/vnd.openxmlformats-officedocument.presentationml.presentation");
    expect(await importLibraryUrl(input())).toMatchObject({ fileType: "pptx", totalUnits: 1 });
  });

  it("handles YouTube transcripts after redirection", async () => {
    respond("video page", "text/html", "https://youtu.be/dQw4w9WgXcQ");
    vi.spyOn(media, "fetchYouTubeTranscript").mockResolvedValue({
      videoId: "dQw4w9WgXcQ", title: "Video", author: "Author",
      cues: [{ startSeconds: 1, endSeconds: 5, text: "A caption" }],
    });
    await importLibraryUrl(input());
    expect(getDb().select().from(schema.documents).get()).toMatchObject({
      sourceUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", tagsJson: '["web","youtube","transcript"]',
    });
  });

  it("imports pasted Markdown without downloading anything", async () => {
    const fetch = vi.spyOn(network, "fetchExternalFollowingSafeRedirects");
    const result = await importLibraryUrl({ ...input(), pastedText: "# My page\n\nCopied text." });
    expect(fetch).not.toHaveBeenCalled();
    expect(result.title).toBe("My page");
    expect(getDb().select().from(schema.documents).get()?.sourceUrl).toBe(source);
  });

  it.each([
    ["<html><head><title>Site</title></head><body><script>run()</script></body></html>", "text/html", 200, 422],
    ["<html><body><main>Loading…</main></body></html>", "text/html", 200, 422],
    ["<html><body><main>Verify you are human</main></body></html>", "text/html", 200, 422],
    ["<html><body><form><input type=password></form></body></html>", "text/html", 200, 422],
    ["no", "text/html", 403, 400],
    ["partial", "text/plain", 206, 400],
    ["abc", "image/png", 200, 415],
    ["\u0000bin", "application/octet-stream", 200, 415],
  ] as const)("rejects unusable responses without persisting %s", async (body, mime, status, expected) => {
    respond(body, mime, source, status);
    await expect(importLibraryUrl(input())).rejects.toMatchObject({ status: expected });
    expect(getDb().select().from(schema.documents).all()).toHaveLength(0);
  });

  it("retains subtitles and timestamps from a direct WebVTT link", async () => {
    respond("WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nLesson one\n", "text/vtt");
    expect((await importLibraryUrl(input())).fileType).toBe("md");
    const doc = getDb().select().from(schema.documents).get()!;
    expect(doc.renderedJson).toContain("Lesson one");
    expect(doc.renderedJson).toContain("00:01");
  });

  it("keeps local addresses blocked", async () => {
    await expect(importLibraryUrl(input("http://127.0.0.1/"))).rejects.toMatchObject({ status: 400 });
  });

  it("defaults to automatic and validates the selected mode", () => {
    expect(input().renderMode).toBe("auto");
    expect(importUrlSchema.safeParse({ url: source, renderMode: "unknown" }).success).toBe(false);
  });

  it("keeps static import and pasted text independent of the browser", async () => {
    const fetch = respond("<main>Static content</main><script>run()</script>");
    await importLibraryUrl({ ...input(), renderMode: "static" });
    await importLibraryUrl({ ...input(), renderMode: "javascript", pastedText: "# Paste\n\nBody" });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(getDb().select().from(schema.documents).all()).toHaveLength(2);
  });

  it("reports browser unavailability for JS shells without saving a placeholder", async () => {
    respond("<main>Loading…</main><script src='/app.js'></script>");
    await expect(importLibraryUrl(input(), "vi")).rejects.toThrow(/Chromium/);
    expect(getDb().select().from(schema.documents).all()).toHaveLength(0);
  });

  it("refuses login walls before opening a browser even in forced mode", async () => {
    respond("<main>Verify you are human</main><script>run()</script>");
    await expect(importLibraryUrl({ ...input(), renderMode: "javascript" })).rejects.toThrow(/sign-in/);
  });

  it.runIf(process.env.PAGEWISE_TEST_BROWSER === "1").each(["auto", "javascript"] as const)(
    "renders a delayed article in %s mode with only public GET resources", async renderMode => {
      vi.stubEnv("PAGEWISE_URL_RENDER", "1");
      const initial = renderMode === "auto" ? "Loading…" : "Static excerpt";
      const fetch = vi.spyOn(network, "fetchExternalFollowingSafeRedirects").mockImplementation(async raw => {
        const url = new URL(raw);
        if (url.pathname === "/path/doc") return {
          url, response: new Response('<main>' + initial + '</main><script src="/app.js"></script>',
            { headers: { "content-type": "text/html" } }),
        };
        if (url.pathname === "/app.js") return {
          url, response: new Response([
            'fetch("https://127.0.0.1/private").catch(() => {});',
            'fetch("/post", { method: "POST" }).catch(() => {});',
            'setTimeout(async () => {',
            '  const result = await (await fetch("/article")).json();',
            '  history.replaceState(null, "", "/changed");',
            '  document.title = "Dynamic title";',
            '  document.querySelector("main").innerHTML = result.html;',
            '}, 650);',
          ].join("\n"), { headers: { "content-type": "application/javascript" } }),
        };
        if (url.pathname !== "/article") throw new Error("Unexpected request");
        return { url, response: Response.json({
          html: '<h1>Lesson</h1><p style="display:none">Hidden draft</p><p>Đọc sau khi tải</p><a href="more" onclick="alert()">Next</a>',
        }) };
      });
      const result = await importLibraryUrl({ ...input(), renderMode }, "vi");
      expect(result.title).toBe("Dynamic title");
      const doc = getDb().select().from(schema.documents).get()!;
      expect(doc.sourceUrl).toBe(source);
      expect(doc.renderedJson).toContain("https://example.org/path/more");
      expect(getDb().select().from(schema.documentChunks).all().map(c => c.content).join(" ")).toContain("Đọc sau khi tải");
      expect(fs.readFileSync(path.join(dir, "uploads", doc.filePath), "utf8")).not.toMatch(/script|onclick|Loading|Static excerpt|Hidden draft/);
      expect(fetch.mock.calls.map(([raw]) => raw)).toEqual([source, "https://example.org/app.js", "https://example.org/article"]);
    }, 30000
  );

  it("bounds expanded gzip, deflate and Brotli responses", async () => {
    const bytes = Buffer.from("example".repeat(100));
    for (const [type, compressed] of [["gzip", gzipSync(bytes)], ["br", brotliCompressSync(bytes)], ["deflate", deflateSync(bytes)]] as const) {
      expect(await network.decodeHttpBody(compressed, type, 800)).toEqual(bytes);
      await expect(network.decodeHttpBody(compressed, type, 100)).rejects.toMatchObject({ code: "ERR_BUFFER_TOO_LARGE" });
    }
  });
});
