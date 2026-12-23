import { createServer } from "node:http";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Exercise the production SDK, route handlers and UI without an external API key.
export async function smokeAiTasks(page, checkWidth, waitSave) {
  const calls = [];
  const mock = createServer(async (req, res) => {
    let data = "";
    for await (const chunk of req) data += chunk;
    calls.push(JSON.parse(data));
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        choices: [{ index: 0, message: { role: "assistant", content: "Studio probe OK" }, finish_reason: "stop" }],
        usage: { prompt_tokens: 16, completion_tokens: 3, total_tokens: 19 },
      }),
    );
  });
  await new Promise((resolve) => mock.listen(0, "127.0.0.1", resolve));
  try {
    const snapshot = async (name) => {
      if (process.env.PW_SETTINGS_SCREENSHOTS) {
        await page.screenshot({ path: join(tmpdir(), "pw-tasks-" + name + ".png"), animations: "disabled" });
      }
    };
    await page.setViewportSize({ width: 1440, height: 940 });
    await page.goto("/settings?tab=ai-routing");
    const studio = page.locator("[data-ai-studio]");
    await studio.waitFor();
    const rail = page.locator('aside[aria-label="Primary"]');
    const settings = rail.getByRole("link", { name: "Settings", exact: true });
    const jump = rail.getByRole("button", { name: /Quick jump/ });
    for (const toggle of ["Collapse sidebar", "Expand sidebar"]) {
      assert.equal(await settings.getAttribute("aria-current"), "page");
      const box = await settings.boundingBox();
      const next = await jump.boundingBox();
      assert.ok(box.y > 470 && box.y + box.height <= next.y && next.y - box.y < 70);
      await rail.getByRole("button", { name: toggle }).click();
    }
    await studio.getByText(/Add a provider to choose/).waitFor();
    await snapshot("empty");
    const baseUrl = "http://127.0.0.1:" + mock.address().port + "/v1";
    const created = await page.request.post("/api/settings/providers", {
      data: {
        name: "Studio probe",
        model: "gpt-4o-mini",
        providerType: "openai-compatible",
        baseUrl,
        isDefaultChat: true,
      },
    });
    assert.ok(created.ok(), await created.text());
    const course = await page.request.post("/api/courses", { data: { title: "Studio course" } });
    assert.ok(course.ok());
    await page.reload();
    await studio.waitFor();
    const article = studio.locator("article");
    const click = (name) => article.getByRole("button", { name }).click();
    const search = studio.getByRole("searchbox");
    assert.ok((await studio.locator("aside section button").count()) >= 29);
    await article.getByText("gpt-4o-mini", { exact: true }).waitFor();
    await snapshot("desktop");
    await page.setViewportSize({ width: 1060, height: 768 });
    assert.equal(await checkWidth("ai-routing-tablet"), 0);
    assert.ok(await studio.getByLabel("Choose a task").isVisible());
    await page.setViewportSize({ width: 1440, height: 940 });
    await search.fill("zzz-no-such-task");
    await studio.getByText("No tasks match").waitFor();
    assert.equal(await article.count(), 0);
    await studio.getByRole("button", { name: "Clear filters" }).click();
    await studio.getByLabel("Task group").selectOption("media");
    assert.equal(await article.getByRole("button", { name: "Creative" }).count(), 0);
    await studio.getByLabel("Task group").selectOption("");
    await search.fill("de thi thu");
    await studio.locator("aside section button").first().click();
    await article.getByRole("heading", { name: "Quizzes and exams" }).waitFor();
    await Promise.all([waitSave(), click("Academic")]);
    await article.getByText("Customized", { exact: true }).waitFor();
    await search.fill("");
    await studio.getByRole("button", { name: /^Customized ·/ }).click();
    assert.equal(await studio.locator("aside section button").count(), 1);
    await studio.getByRole("button", { name: /^Customized ·/ }).click();
    await article.getByRole("heading", { name: "Quizzes and exams" }).waitFor();
    const selectedRow = studio.locator("aside section button[aria-pressed=true]");
    assert.ok(await selectedRow.evaluate((el) => {
      const row = el.getBoundingClientRect();
      const list = el.closest("section").parentElement.getBoundingClientRect();
      return row.top >= list.top && row.bottom <= list.bottom;
    }));
    await snapshot("selected");
    await Promise.all([waitSave(), rail.getByRole("button", { name: /Switch to Vietnamese/ }).click()]);
    await article.getByRole("heading", { name: "Tạo Quiz & Đề thi thử" }).waitFor();
    assert.equal(await checkWidth("ai-routing-vi"), 0);
    await snapshot("vi");
    await rail.getByRole("button", { name: /Giao diện:/ }).click();
    await Promise.all([waitSave(), rail.getByRole("menuitemradio", { name: "Tối" }).click()]);
    await page.waitForSelector('html[data-theme="dark"]');
    await snapshot("vi-dark");
    await Promise.all([waitSave(), rail.getByRole("button", { name: /Chuyển sang Tiếng Anh/ }).click()]);
    await rail.getByRole("button", { name: /Appearance:/ }).click();
    await Promise.all([waitSave(), rail.getByRole("menuitemradio", { name: "Light" }).click()]);
    const model = article.getByLabel("Model", { exact: true });
    await Promise.all([waitSave(), model.fill("custom-test-model")]);
    await article.getByText("custom-test-model", { exact: true }).waitFor();
    await Promise.all([waitSave(), model.fill("")]);
    await model.press("Escape");
    await article.getByRole("button", { name: "gpt-4o-mini", exact: true }).waitFor({ state: "hidden" });
    await article.getByRole("paragraph").filter({ hasText: /^gpt-4o-mini$/ }).waitFor();
    await click(/Advanced/);
    const prompt = article.getByLabel("Prompt template", { exact: true });
    await Promise.all([waitSave(), prompt.fill("Study {{level}}")]);
    await click("Preview");
    await article.getByText("Study intermediate", { exact: true }).waitFor();
    await click("Test task");
    await article.getByText("Studio probe OK").waitFor();
    assert.equal(calls[0].temperature, 0.15);
    assert.equal(calls[0].messages[0].content, "Study intermediate");
    await click(/Expert/);
    await article.getByText("Effective configuration").waitFor();
    const body = article.locator("textarea").last();
    await body.fill("{");
    await article.getByRole("alert").waitFor();
    await body.fill("{}");
    await studio.getByLabel(/Editing scope/).selectOption("course");
    await click(/Advanced/);
    const saving = page.waitForResponse(
      (r) => r.url().endsWith("/api/settings/overrides") && r.request().method() === "PUT" && r.ok(),
    );
    await article.locator('input[type="number"]').first().fill("0.35");
    await saving;
    await click(/Expert/);
    await article.getByRole("row").filter({ hasText: "temperature" }).getByText("Course").waitFor();
    await studio.getByLabel(/Editing scope/).selectOption("global");
    await studio.getByRole("button", { name: "Bulk actions" }).click();
    await Promise.all([waitSave(), studio.getByRole("button", { name: "Apply", exact: true }).click()]);
    await click("Copy from");
    await studio.locator("dialog select").selectOption("flashcards");
    await Promise.all([waitSave(), studio.getByRole("button", { name: "Apply", exact: true }).click()]);
    await page.goto("/settings?tab=prompt-templates");
    await prompt.waitFor();
    await page.setViewportSize({ width: 375, height: 812 });
    assert.equal(await checkWidth("prompt-templates"), 0);
    await studio.getByLabel("Choose a task").selectOption("embedding");
    await studio.evaluate((el) => el.scrollIntoView({ block: "start" }));
    await snapshot("mobile");
    await click(/Advanced/);
    assert.equal(await article.locator('input[type="range"]').count(), 0);
    await click(/Expert/);
    assert.equal(await checkWidth("embedding"), 0);
    await page.goto("/settings?tab=diagnostics");
    await page
      .locator("main span")
      .filter({ hasText: /^quiz$/ })
      .first()
      .waitFor();
    console.log("PASS AI Task Studio, scoped edits, prompts, test call, diagnostics and mobile layout");
  } finally {
    mock.close();
    mock.closeAllConnections();
  }
}
