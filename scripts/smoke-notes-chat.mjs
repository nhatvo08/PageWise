// Run through npm run smoke:local -- --browser after a production build.
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { smokeChatHistory } from "./smoke-chat-history.mjs";
import { smokeChatLayout } from "./smoke-chat-layout.mjs";

async function checkChatDialogs(page) {
  const open = page.getByRole("button", { name: /Tùy chỉnh Chat AI|AI Chat Preferences/ }).first();
  const dialog = page.getByRole("dialog", { name: /Cài đặt Chat AI|AI Chat Settings/ });
  const general = /Chung & Giọng nói|General & Voice/;
  const models = "Models & Providers";
  const timings = [];

  // Measure from the actual click, excluding Playwright's time waiting for the button.
  // Report timings without applying a machine-dependent threshold in CI.
  async function switchTo(button, name) {
    await button.evaluate(el => {
      el.addEventListener("click", () => performance.mark("dialog-click"), { once: true });
    });
    await button.click();
    const heading = dialog.getByRole("heading", { name, level: 3 });
    await heading.waitFor();
    timings.push(await heading.evaluate(() => new Promise(resolve => {
      requestAnimationFrame(() => {
        const mark = performance.getEntriesByName("dialog-click").at(-1);
        resolve(Math.round(performance.now() - mark.startTime));
        performance.clearMarks("dialog-click");
      });
    })));
  }

  await switchTo(open, general);
  for (const name of [/Giao diện|Appearance/, models, general, models]) {
    await switchTo(dialog.getByRole("button", { name, exact: true }), name);
  }
  await dialog.getByRole("button", { name: /Thêm Provider|Add Provider/ }).click();
  const modes = page.getByRole("tablist").filter({ has: page.getByRole("tab") }).last();
  for (const index of [0, 1, 0]) {
    const tab = modes.getByRole("tab").nth(index);
    await tab.click();
    assert.equal(await tab.getAttribute("aria-selected"), "true");
  }
  await page.keyboard.press("Escape");
  await modes.waitFor({ state: "hidden" });
  await dialog.getByRole("heading", { name: models }).waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await switchTo(open, general);
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  console.log("Chat settings open, tab changes and reopen (ms):", timings.join(", "));
}

export async function smokeNotesChat(origin, headers) {
  const browser = await chromium.launch(process.env.CHROMIUM_EXECUTABLE_PATH
    ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH }
    : process.platform === "win32" ? { channel: "msedge" } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const title = "Ghi chú dài";
    const content = "Mở đầu\n\n" + "Đây là một đoạn văn bản có dấu.\n".repeat(3000);
    const response = await fetch(origin + "/api/notes", {
      method: "POST", headers, body: JSON.stringify({ title, content }),
    });
    assert.equal(response.status, 201);
    const { note } = await response.json();
    const notePath = "/api/notes/" + note.id;
    const getNote = async () => (await (await fetch(origin + notePath)).json()).note;
    let reads = 0;
    await page.route("**/api/notes?**", async route => {
      if (++reads === 1) return route.fulfill({ status: 503, json: { error: "offline" } });
      return route.continue();
    });
    await page.goto(origin + "/notes?noteId=" + note.id);
    await page.getByRole("alert").getByRole("button", { name: /Thử lại|Try again/ }).click();
    const input = page.getByPlaceholder(/Tiêu đề ghi chú|Note title/);
    await input.waitFor();
    assert.equal(await input.inputValue(), title);
    const editor = page.locator(".cm-content[contenteditable=true]:visible").first();
    await editor.focus();
    await page.keyboard.press("Control+Home");
    const saved = page.waitForResponse(r => r.url().endsWith(notePath) && r.request().method() === "PATCH");
    await page.keyboard.insertText("Đã sửa 📚 ");
    await page.keyboard.press("Control+s");
    assert.equal((await saved).status(), 200);
    assert.equal((await getNote()).content, "Đã sửa 📚 " + content);
    assert.equal(reads, 2);
    console.log("Long note, failed initial load, retry and manual save passed.");

    const switcher = page.getByPlaceholder(/Tìm ghi chú, tài liệu, canvas|Jump to note, document, canvas/);
    await page.keyboard.press("Control+p");
    await switcher.fill("ghi chu dai");
    await page.getByRole("button", { name: /Ghi chú dài/ }).last().waitFor();
    await switcher.press("Escape");
    await switcher.waitFor({ state: "hidden" });
    await page.keyboard.press("Control+p");
    assert.equal(await switcher.inputValue(), "");
    await switcher.press("Escape");
    await switcher.waitFor({ state: "hidden" });
    assert.equal(await input.inputValue(), title);

    // Return a deterministic rewrite without requiring a provider or sending note data.
    await page.route("**/api/notes/ai", route => route.fulfill({
      json: { action: "rewrite_selection", markdown: "XYZ" },
    }));
    await editor.focus();
    await page.keyboard.press("Control+Home");
    await page.keyboard.type("abc abc");
    for (let i = 0; i < 3; i++) await page.keyboard.press("Shift+ArrowLeft");
    await page.getByRole("button", { name: /Viết lại mượt hơn|Rewrite smoother/ }).click();
    const replaced = page.waitForResponse(r => r.url().endsWith(notePath) &&
      r.request().method() === "PATCH" && r.request().postDataJSON().content.startsWith("abc XYZ"));
    await page.getByRole("button", { name: /Thay thế đoạn chọn|Replace selection/ }).click();
    await page.keyboard.press("Control+s");
    assert.equal((await replaced).status(), 200);
    assert.equal((await getNote()).content, "abc XYZĐã sửa 📚 " + content);
    console.log("AI rewrite preserved the first occurrence and replaced the selected second one.");

    const remove = page.getByRole("button", { name: /^(Xóa|Delete)$/ }).last();
    await input.fill("Sau khi hoàn tác");
    await remove.click();
    await page.getByRole("button", { name: /^(Hoàn tác|Undo)$/ }).click();
    await input.waitFor();
    assert.equal(await input.inputValue(), "Sau khi hoàn tác");
    await page.route("**" + notePath, route => route.request().method() === "DELETE"
      ? route.fulfill({ status: 500, json: { error: "delete failed" } })
      : route.continue());
    await remove.click();
    await page.getByText(/Không thể xác nhận thao tác xóa|Could not confirm deletion/).waitFor();
    assert.equal(await input.inputValue(), "Sau khi hoàn tác");
    assert.equal((await getNote()).title, "Sau khi hoàn tác");
    console.log("Undo and rollback after a rejected deletion passed.");

    for (const path of ["/library", "/flashcards", "/courses", "/settings", "/chat"]) {
      const result = await page.goto(origin + path);
      assert.equal(result.status(), 200, path);
      await page.locator("body").getByRole("button").first().waitFor();
    }
    console.log("Library, flashcards, courses, settings and chat opened.");
    const provider = await fetch(origin + "/api/settings/providers", {
      method: "POST", headers, body: JSON.stringify({
        name: "Offline test", providerType: "openai-compatible", baseUrl: origin + "/test-provider",
        apiKey: "dummy", model: "gpt-4o-mini", isDefaultChat: true,
      }),
    });
    assert.ok(provider.ok);
    const requests = [];
    await page.route("**/api/chat/stream", async route => {
      if (route.request().method() !== "POST") return route.continue();
      requests.push(route.request().postDataJSON());
      await route.fulfill({ status: 503, json: { error: "offline-" + requests.length } });
    });
    await page.goto(origin + "/chat?new=1");
    // Wait for provider loading to switch from the initial composer to the new-chat view.
    await page.locator("header").getByText("gpt-4o-mini", { exact: true }).first().waitFor();
    await smokeChatLayout(page);
    const composer = page.locator("textarea:visible").last();
    const question = "Thử gửi lại khi mất kết nối";
    await composer.fill(question);
    await checkChatDialogs(page);
    assert.equal(await composer.inputValue(), question);
    await composer.press("Enter");
    await page.getByText("offline-1", { exact: true }).first().waitFor();
    assert.equal(await composer.inputValue(), question);
    await page.getByRole("button", { name: /^(Thử lại|Retry)$/ }).last().click();
    await page.getByText("offline-2", { exact: true }).first().waitFor();
    assert.equal(await composer.inputValue(), question);
    assert.equal(requests.length, 2);
    assert.equal(requests[0].sessionId, requests[1].sessionId);
    assert.equal(requests[1].message, question);
    await smokeChatHistory(page, origin, requests[1].sessionId);
    assert.deepEqual(errors, []);
    console.log("Failed chat requests retain the draft and retry in the same session.");
  } finally {
    await browser.close();
  }
}
