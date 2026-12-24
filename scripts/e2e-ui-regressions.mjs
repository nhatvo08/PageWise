// Run after npm run build. Uses only an isolated local server and fixtures.
import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { withSmokeServer } from "./smoke-server.mjs";

const phone = { width: 390, height: 844 };
const desktop = { width: 1366, height: 768 };
const menu = page => page.locator('header button[aria-label="Mở menu điều hướng"]:visible');

async function shot(page, name) {
  if (process.env.PAGEWISE_UI_SCREENSHOTS) {
    await page.screenshot({ path: join(process.env.PAGEWISE_UI_SCREENSHOTS, name + ".png") });
  }
}

async function centerIsClickable(locator) {
  await locator.waitFor();
  assert.ok(await locator.evaluate(el => {
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  }), String(locator));
}

async function quick(page, href) {
  if (page.viewportSize().width < 1024) await menu(page).click();
  else await page.getByRole("button", { name: "Tạo nhanh", exact: true }).click();
  await page.locator('a[href="' + href + '"]:visible').first().click();
}

async function checkQuickCreate(page, id, width) {
  await page.goto("/library");
  await page.locator('a[href*="/reader/' + id + '"]').first().waitFor();
  for (let i = 0; i < 2; i++) {
    await quick(page, "/library?upload=1");
    await page.getByText(/Kéo thả tệp/).first().waitFor();
    await page.getByRole("button", { name: "Hủy", exact: true }).first().click();
  }
  await page.goto("/courses");
  const search = page.locator("main input").first();
  await search.fill("zz-no-such-course");
  await page.getByText("Không tìm thấy môn học phù hợp").waitFor();
  await shot(page, "course-filter-" + width);
  await page.getByRole("button", { name: "Xóa tìm kiếm" }).click();
  await page.getByText("QA course", { exact: true }).waitFor();
  await quick(page, "/courses?new=1");
  await page.locator("main form input[required]").waitFor();

  await page.goto("/notes");
  await page.locator(".cm-content:visible").first().waitFor();
  const count = async () => (await (await page.request.get("/api/notes")).json()).notes.length;
  const before = await count();
  for (let i = 1; i <= 2; i++) {
    const created = page.waitForResponse(r => r.url().endsWith("/api/notes") && r.request().method() === "POST");
    await quick(page, "/notes?new=1");
    assert.ok((await created).ok());
    await page.waitForURL("**/notes");
    assert.equal(await count(), before + i);
  }
  console.log(width, "Same-page quick actions and course search passed");
}

async function checkNotes(page, width) {
  await page.goto("/notes");
  await page.locator(".cm-content:visible").first().waitFor();
  const drawer = page.locator('[data-vault-drawer="left"]');
  if (width < 768) {
    await page.waitForSelector('[data-panel-id="vault-left"]', { state: "detached" });
    await shot(page, "notes-editor-" + width);
    await page.locator('button[title="Thư mục & Ghi chú"]').tap();
    await drawer.waitFor();
  }
  const files = width < 768 ? drawer : page.locator('[data-panel-id="vault-left"]');
  for (const title of ["Ghi chú mới", "Thư mục mới", "Tạo Canvas mới"]) {
    await centerIsClickable(files.locator('button[title="' + title + '"]').first());
  }
  await shot(page, "notes-files-" + width);
  if (width < 768) {
    await drawer.locator('button[title="Ghi chú mới"]').first().tap();
    await drawer.waitFor({ state: "hidden" });
    await page.locator('button[title="Chi tiết ghi chú"]').tap();
    await page.locator('[data-vault-drawer="right"]').waitFor();
    await page.keyboard.press("Escape");
    await page.locator("[data-vault-drawer]").waitFor({ state: "hidden" });
  }
  console.log(width, "Note controls passed");
}

async function checkDrawer(page) {
  await page.goto("/");
  await page.getByTestId("daily-start").waitFor();
  await menu(page).press("Enter");
  const dialog = page.locator("dialog[open]");
  await dialog.waitFor();
  await page.keyboard.press("Tab");
  assert.ok(await dialog.evaluate(el => el.contains(document.activeElement)));
  await page.setViewportSize(desktop);
  await dialog.waitFor({ state: "detached" });
  await page.mouse.move(600, 440);
  await page.mouse.wheel(0, 400);
  await page.waitForFunction(() => scrollY > 0);
  console.log("Drawer focus and resize scroll recovery passed");
}

async function checkRatings(page, width) {
  await page.goto("/flashcards/review");
  await page.getByTestId("flip-card").tap();
  const ratings = [];
  page.on("request", r => {
    if (r.url().includes("/api/flashcards/") && r.method() === "PATCH") ratings.push(r.postDataJSON().rating);
  });
  await menu(page).click();
  await page.locator("dialog[open]").waitFor();
  await page.keyboard.press("3");
  await page.keyboard.press("Escape");
  await page.locator("dialog[open]").waitFor({ state: "detached" });
  await shot(page, "ratings-" + width);
  for (const key of ["again", "hard", "good", "easy"]) {
    await centerIsClickable(page.locator('[data-rating="' + key + '"]'));
  }
  const response = page.waitForResponse(r => r.url().includes("/api/flashcards/") && r.request().method() === "PATCH");
  await page.locator('[data-rating="easy"]').tap();
  assert.ok((await response).ok());
  assert.deepEqual(ratings, ["easy"]);
  console.log(width, "Rating hit targets and modal shortcut isolation passed");
}

async function checkSelection(page, reader, width) {
  await page.goto(reader);
  const passage = page.getByText("An example passage for selection.", { exact: true }).first();
  await passage.waitFor();
  await passage.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  });
  const toolbar = page.locator("[data-selection-popover]");
  await toolbar.waitFor();
  assert.ok(await toolbar.evaluate(el => {
    const bar = el.getBoundingClientRect();
    const text = getSelection().getRangeAt(0).getBoundingClientRect();
    return bar.left >= 0 && bar.right <= innerWidth && (bar.bottom <= text.top || bar.top >= text.bottom);
  }));
  await shot(page, "selection-" + width);
  await page.keyboard.press("Escape");
  await toolbar.waitFor({ state: "hidden" });
  console.log(width, "Reader selection passed");
}

async function checkScroll(page, url, name) {
  await page.goto(url);
  const view = page.locator("[data-chat-history]:visible").first();
  await view.getByText("Question 22", { exact: true }).first().waitFor({ state: "attached" });
  const atEnd = async () => page.waitForFunction(el =>
    el.scrollHeight > el.clientHeight && el.scrollHeight - el.scrollTop - el.clientHeight <= 2,
    await view.elementHandle()
  );
  const { width, height } = page.viewportSize();
  await atEnd();
  await page.setViewportSize({ width, height: height - 172 });
  await atEnd();
  assert.ok(await view.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await view.evaluate(el => { el.firstElementChild.style.paddingBottom = "140px"; });
  await atEnd();
  await view.evaluate(el => { el.firstElementChild.style.removeProperty("padding-bottom"); });
  await atEnd();
  // Simulate late layout from rendered code or an image while following replies.
  await view.evaluate(el => {
    const extra = document.createElement("div");
    extra.dataset.lateContent = "true";
    extra.style.height = "220px";
    el.firstElementChild.append(extra);
  });
  await atEnd();
  await view.evaluate(el => { el.scrollTop = 170; });
  const down = page.locator('button[title="Cuộn xuống cuối"]:visible').first();
  await down.waitFor();
  await view.evaluate(el => el.querySelector("[data-late-content]").remove());
  await page.setViewportSize({ width, height });
  await view.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
  assert.ok(await view.evaluate(el => Math.abs(el.scrollTop - 170) < 2));
  await shot(page, name + "-scrolled-" + width);
  await down.click();
  await atEnd();
  await down.waitFor({ state: "hidden" });
  await shot(page, name + "-bottom-" + width);
  console.log(width, name, "Scroll follow, reading position and jump to end passed");
}

async function checkChat(page, headers, reader) {
  const session = (await (await page.request.post("/api/chat/sessions", {
    headers, data: { title: "QA conversation" },
  })).json()).session;
  const messages = Array.from({ length: 24 }, (_, i) => ({
    id: "item-" + i, role: i % 2 ? "assistant" : "user", citations: [], attachments: [],
    content: i % 2 ? "Example\n\n```js\nconst line = '" + "x".repeat(160) + "';\n```\n\nEnd of answer." : "Question " + i,
  }));
  await page.route("**/api/ai/sessions?sessionId=*", route => route.fulfill({ json: { messages, activeRuns: [] } }));
  await page.route("**/api/chat/sessions?sessionId=" + session.id, route =>
    route.fulfill({ json: { session, messages, activeRuns: [] } }));
  await checkScroll(page, reader + "?tab=chat", "reader-chat");
  await checkScroll(page, "/chat?session=" + session.id, "chat");

  // Observe the session chosen by Send without contacting an AI service.
  await page.route("**/api/chat/stream", route => route.request().method() === "POST"
    ? route.fulfill({ status: 400, json: { error: "Mock response" } })
    : route.continue());
  const used = new Set([session.id]);
  for (let i = 0; i < 2; i++) {
    await quick(page, "/chat?new=1");
    await page.waitForURL("**/chat");
    await page.locator("[data-composer-viewport]").waitFor();
    const input = page.locator("textarea:visible").last();
    await input.fill("Mock question");
    const outgoing = page.waitForRequest(r => r.method() === "POST" && r.url().endsWith("/api/chat/stream"));
    await input.press("Enter");
    const { sessionId } = (await outgoing).postDataJSON();
    assert.ok(sessionId && !used.has(sessionId));
    used.add(sessionId);
    await page.getByText("Mock response", { exact: true }).first().waitFor();
  }
  console.log(page.viewportSize().width, "Distinct new chat session IDs passed");
}

await withSmokeServer(async origin => {
  const browser = await chromium.launch({
    ignoreDefaultArgs: ["--hide-scrollbars"],
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
    channel: !process.env.CHROMIUM_EXECUTABLE_PATH && process.platform === "win32" ? "msedge" : undefined,
  });
  const headers = { origin };
  try {
    const api = await browser.newPage({ baseURL: origin });
    const post = async (path, data) => {
      const res = await api.request.post("/api/" + path, { headers, data });
      assert.ok(res.ok(), path + " " + res.status());
    };
    const result = await api.request.post("/api/documents", {
      headers, multipart: { file: { name: "sample.md", mimeType: "text/markdown",
        buffer: Buffer.from("# Introduction to computer science\n\nAn example passage for selection.") } },
    });
    assert.equal(result.status(), 201);
    const { id } = await result.json();
    const reader = "/reader/" + id;
    await post("notes", { title: "QA note", content: "Review the sample passage and add a summary." });
    await post("courses", { title: "QA course", documentIds: [id] });
    await post("settings/providers", { name: "Mock", providerType: "openai-compatible",
      baseUrl: "http://127.0.0.1:1/v1", apiKey: "dummy", model: "gpt-4o-mini", isDefaultChat: true });
    for (const viewport of [desktop, phone, { width: 360, height: 800 }, { width: 820, height: 1180 }]) {
      const { width } = viewport;
      const page = await browser.newPage({ baseURL: origin, viewport, hasTouch: width < 1024, isMobile: width < 1024 });
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      page.setDefaultTimeout(15000);
      try {
        await checkNotes(page, width);
        await checkSelection(page, reader, width);
        if (width < 768) {
          await post("flashcards", { documentId: id, front: "Question " + width, back: "Answer" });
          await checkRatings(page, width);
        }
        if (width === desktop.width || width === phone.width) {
          await checkQuickCreate(page, id, width);
          await checkChat(page, headers, reader);
        }
        if (width === phone.width) await checkDrawer(page);
        assert.deepEqual(errors, []);
      } catch (error) {
        console.error(page.url(), errors, (await page.locator("body").innerText()).slice(-900));
        await shot(page, "failure-" + width);
        throw error;
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
});
