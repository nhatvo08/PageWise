import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import JSZip from "jszip";
import { withSmokeServer } from "./smoke-server.mjs";

async function checkSettings(page, request, headers, noteId, exists) {
  await page.goto("/settings?tab=diagnostics");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Tải bản sao lưu|Download backup/ }).click();
  const saved = await download;
  assert.match(saved.suggestedFilename(), /pagewise-backup-.+\.zip/);
  assert.ok((await request.delete("/api/notes/" + noteId, { headers })).ok());
  assert.equal(await exists(), false);
  await page.locator('input[accept=".zip"]').first().setInputFiles(await saved.path());
  const confirm = page.getByRole("button", { name: /Xác nhận khôi phục|Confirm restore/ });
  await confirm.waitFor();
  assert.equal(await exists(), false);
  const restored = page.waitForResponse(r => r.url().endsWith("/api/settings/backup") && r.request().method() === "POST");
  const reload = page.waitForEvent("load");
  await confirm.click();
  assert.ok((await restored).ok());
  await reload;
  assert.equal(await exists(), true);
  await page.getByRole("button", { name: /Thay token|Rotate token/ }).waitFor();
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: /Thay token|Rotate token/ }).click();
  await page.getByText(/^(Đã lưu|Saved)$/).first().waitFor();
  const { token } = await (await request.get("/api/settings/clipper")).json();
  assert.notEqual(token, "local-smoke");
  for (const key of ["local-smoke", token]) {
    const result = await request.post("/api/clipper", {
      headers: { ...headers, "x-pagewise-clipper-token": key }, data: { mode: "note", selectedText: "Selection" },
    });
    assert.equal(result.status(), key === token ? 201 : 401);
  }
  console.log("Settings download, preview and token rotation passed");
  const provider = await request.post("/api/settings/providers", { headers, data: {
    name: "Offline test", providerType: "openai-compatible", baseUrl: "http://localhost:11434/v1",
    apiKey: "dummy", model: "gpt-4o-mini", isDefaultChat: true,
  } });
  assert.ok(provider.ok());
  await page.goto("/chat?new=1");
  await page.getByRole("button", { name: /Tùy chỉnh Chat AI|AI Chat Preferences/ }).first().click();
  const dialog = page.getByRole("dialog", { name: /Cài đặt Chat AI|AI Chat Settings/ });
  await dialog.getByRole("button", { name: "Extension Studio" }).click();
  await dialog.getByRole("button", { name: /Plugin & thư viện|Plugins & gallery/i }).first().click();
  await dialog.locator('[data-playbook="research-critic"]').click();
  await dialog.locator('[data-playbook="research-critic"]:disabled').waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await page.locator("textarea:visible").last().fill("/crit");
  await page.getByText(/\/critique/).first().waitFor();
  console.log("Playbook install and slash completion passed");
}

function launchBrowser() {
  return chromium.launch(process.env.CHROMIUM_EXECUTABLE_PATH
    ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH }
    : process.platform === "win32" ? { channel: "msedge" } : {});
}

await withSmokeServer(async origin => {
  const browser = await launchBrowser();
  const page = await browser.newPage({ baseURL: origin });
  const request = page.request;
  const headers = { origin };
  page.setDefaultTimeout(20000);
  const mobile = { width: 390, height: 844 };
  const desktop = { width: 1366, height: 768 };
  const errors = [];
  page.on("pageerror", err => errors.push(err.message));
  try {
    const manifest = await (await request.get("/manifest.webmanifest")).json();
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.start_url, "/flashcards/review");
    for (const size of [192, 512]) {
      const entry = manifest.icons.find(i => i.sizes === size + "x" + size);
      const icon = await request.get(entry.src);
      assert.equal(icon.headers()["content-type"], "image/png");
      assert.equal((await icon.body()).readUInt32BE(16), size);
    }
    for (const viewport of [mobile, { width: 820, height: 1180 }, desktop]) {
      await page.setViewportSize(viewport);
      for (const url of ["/", "/settings", "/library"]) {
        await page.goto(url);
        await page.locator("button:visible").first().waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), url);
      }
    }
    assert.equal(await page.locator('link[rel="manifest"]').getAttribute("href"), "/manifest.webmanifest");
    console.log("Manifest, icons and responsive navigation passed");
    const upload = page.waitForResponse(r => r.url().endsWith("/api/documents") && r.status() === 201);
    await page.locator('input[type="file"][multiple]').setInputFiles([
      { name: "e2e-reader.md", mimeType: "text/markdown", buffer: Buffer.from("# E2E Reader\n\nPhotosynthesis chlorophyll.") },
      { name: "invalid.md", mimeType: "application/octet-stream", buffer: Buffer.alloc(0) },
    ]);
    const { id } = await (await upload).json();
    await page.getByText(/invalid\.md/).first().waitFor();
    await page.getByText(/e2e.reader/i).first().waitFor();
    console.log("Mixed upload passed");
    await page.goto("/");
    const start = page.getByTestId("daily-start");
    await start.click();
    await page.waitForURL("**/reader/" + id + "?unit=1");
    const related = await request.post("/api/documents", {
      headers, multipart: { file: {
        name: "peer.md", mimeType: "text/markdown",
        buffer: Buffer.from("# Peer book\n\nPhotosynthesis chlorophyll biology."),
      } },
    });
    assert.equal(related.status(), 201);
    const peer = await related.json();
    const passage = page.getByText("Photosynthesis chlorophyll.", { exact: true }).first();
    await passage.waitFor();
    await passage.evaluate(node => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      node.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    });
    await page.getByTestId("compare-docs").click();
    await page.locator('a[href="/reader/' + peer.id + '?unit=1"]').first().click();
    await page.waitForURL("**/reader/" + peer.id + "?unit=1");
    await page.goBack();
    await page.waitForURL("**/reader/" + id + "?unit=1");
    console.log("Daily session and cross-document navigation passed");
    await page.getByText(/Photosynthesis chlorophyll/).first().waitFor();
    await page.keyboard.press("Control+f");
    const find = page.getByTestId("document-find");
    await find.fill("chlorophyll");
    await find.press("Escape");
    await find.waitFor({ state: "hidden" });
    await page.keyboard.press("Alt+n");
    await page.locator('[data-quick-note-unit="1"]').waitFor();
    console.log("Reader shortcuts passed");

    for (let i = 0; i < 5; i++) {
      const res = await request.post("/api/flashcards", {
        headers, data: { documentId: id, front: "Question " + i, back: "Answer " + i },
      });
      assert.equal(res.status(), 201);
    }
    const phone = await browser.newPage({ baseURL: origin, viewport: mobile, isMobile: true, hasTouch: true });
    phone.setDefaultTimeout(20000);
    phone.on("pageerror", err => errors.push(err.message));
    await phone.goto("/reader/" + id);
    await phone.getByText("Photosynthesis chlorophyll.", { exact: true }).first().waitFor();
    assert.ok(await phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await phone.goto(manifest.start_url);
    for (let i = 0; i < 5; i++) {
      await phone.getByText(/Question [0-4]/).first().waitFor();
      await phone.getByTestId("flip-card").tap();
      await phone.getByText(/Answer [0-4]/).first().waitFor();
      const rating = phone.waitForResponse(r => r.url().includes("/api/flashcards/") && r.request().method() === "PATCH");
      await phone.locator('[data-rating="good"]').tap();
      assert.ok((await rating).ok());
    }
    await phone.getByTestId("flip-card").waitFor({ state: "hidden" });
    await phone.close();
    console.log("Touch reader and five mobile reviews passed");

    const note = await request.post("/api/notes", { headers, data: { title: "Snapshot", content: "Restore me" } });
    const saved = (await note.json()).note;
    const response = await request.get("/api/settings/backup");
    assert.match(response.headers()["content-disposition"], /pagewise-backup-\d{8}-\d{4}\.zip/);
    const buffer = await response.body();
    assert.ok((await JSZip.loadAsync(buffer)).file("pagewise.db"));
    assert.ok((await request.delete("/api/notes/" + saved.id, { headers })).ok());
    const exists = async () => (await (await request.get("/api/notes")).json()).notes.some(n => n.id === saved.id);
    assert.equal(await exists(), false);
    for (const dryRun of ["1", "0"]) {
      const result = await request.post("/api/settings/backup", {
        headers, multipart: { file: { name: "snapshot.zip", mimeType: "application/zip", buffer }, dryRun },
      });
      assert.ok(result.ok(), await result.text());
      assert.equal(await exists(), dryRun === "0");
    }
    await page.setViewportSize(desktop);
    await checkSettings(page, request, headers, saved.id, exists);
    assert.deepEqual(errors, []);
    console.log("Backup, preview and restore passed");
  } catch (error) {
    console.error(page.url(), errors, (await page.locator("body").innerText()).slice(-1400));
    throw error;
  } finally {
    await browser.close();
  }
});

const credentials = { username: "reader", password: crypto.randomUUID() };
await withSmokeServer(async origin => {
  assert.equal((await fetch(origin + "/api/settings/backup")).status, 401);
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({
      httpCredentials: credentials, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
    });
    await page.goto(origin + "/flashcards/review");
    await page.locator('link[rel="manifest"]').waitFor({ state: "attached" });
    const session = await page.context().newCDPSession(page);
    const result = await session.send("Page.getAppManifest");
    assert.equal(JSON.parse(result.data).display, "standalone");
    console.log("Authenticated LAN manifest passed");
  } finally {
    await browser.close();
  }
}, credentials);
