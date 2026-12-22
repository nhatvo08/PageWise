// Run after npm run build. Uses a disposable account, server and SQLite data root.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { chromium } from "playwright-core";

const host = "127.0.0.1";
const socket = createServer();
await new Promise(resolve => socket.listen(0, host, resolve));
const { port } = socket.address();
await new Promise(resolve => socket.close(resolve));
const baseURL = "http://" + host + ":" + port;
const dir = mkdtempSync(join(tmpdir(), "pw-settings-e2e-"));
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", host, "-p", String(port)], {
  env: {
    ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1",
    PAGEWISE_DATA_DIR: dir, PAGEWISE_DATABASE_URL: "", PAGEWISE_PUBLIC: "",
    PAGEWISE_REGISTRATION: "open", PAGEWISE_EMAIL_FROM: "", SMTP_HOST: "", RESEND_API_KEY: "",
  },
  stdio: "inherit", windowsHide: true,
});
let browser, page;
try {
  for (let i = 0; i < 100; i++) {
    assert.equal(server.exitCode, null);
    if (await fetch(baseURL + "/login").then(r => r.ok).catch(() => false)) break;
    await sleep(200);
  }
  browser = await chromium.launch({ channel: process.env.PW_BROWSER_CHANNEL || "msedge", headless: true });
  page = await browser.newPage({ baseURL, viewport: { width: 1440, height: 940 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const post = async (url, data) => {
    const result = await page.request.post(url, { data, headers: { Origin: baseURL } });
    assert.ok(result.ok(), url + " HTTP " + result.status() + " " + (await result.text()).slice(0,180));
    return result.json();
  };
  await post("/api/auth", { action:"register", email:"e2e@example.test", password:randomUUID() });
  const main = page.locator("main").last();
  const waitSave = () => page.waitForResponse(r => r.url().endsWith("/api/settings/app") &&
    r.request().method() === "PUT" && r.ok());
  const snapshot = async name => {
    if (process.env.PW_SETTINGS_SCREENSHOTS) await page.screenshot({ path: join(tmpdir(), name + ".png") });
  };
  const checkWidth = async tab => {
    const width = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (width > 1) console.warn("Overflow", tab, width, await main.evaluate(el => Array.from(el.querySelectorAll("*"))
      .filter(c => c.getBoundingClientRect().right > innerWidth + 1).slice(0, 4).map(c => c.className)));
    return width;
  };
  await page.goto("/settings");
  await main.getByText("Truy cập nhanh").waitFor();
  await sleep(400);
  await snapshot("pw-settings-desktop");
  const search = main.getByRole("textbox", { name: /Tìm cài đặt/ });
  await page.keyboard.press("/");
  assert.ok(await search.evaluate(input => document.activeElement === input));
  await search.fill("loi thoai");
  await main.getByRole("switch", { name: "Cuộn theo lời thoại" }).waitFor();
  await Promise.all([waitSave(), main.getByRole("switch", { name: "Cuộn theo lời thoại" }).click()]);
  await search.fill("");
  await main.getByRole("button", { name: /Đã sửa/ }).click();
  await main.getByText("Cuộn theo lời thoại").first().waitFor();
  await page.goto("/settings?tab=video");
  await main.getByLabel("Khi hết một đoạn", {exact:true}).waitFor();
  assert.equal(await main.getByRole("switch").getAttribute("aria-checked"), "false");
  await Promise.all([waitSave(), main.getByLabel("Khi hết một đoạn", {exact:true}).selectOption("repeat")]);
  await page.reload();
  assert.equal(await main.getByLabel("Khi hết một đoạn", {exact:true}).inputValue(), "repeat");
  console.log("PASS bilingual search, changed settings and persisted video defaults");
  await page.setViewportSize({width: 375, height: 812});
  const nav = main.locator("nav select");
  await nav.selectOption("overview");
  await main.getByText("Truy cập nhanh").waitFor();
  await snapshot("pw-settings-mobile");
  await main.getByLabel("Ngôn ngữ", {exact:true}).selectOption("en");
  await main.getByText("Quick access").waitFor();
  const tabs = await nav.locator("option").evaluateAll(list => list.map(o => o.value));
  const overflow = [];
  for (const tab of tabs) {
    await nav.selectOption(tab);
    await page.waitForFunction(value => document.querySelector("main nav select")?.value === value, tab);
    await sleep(110);
    if (await checkWidth(tab) > 1) overflow.push(tab);
    assert.ok((await main.innerText()).length > 50, tab);
  }
  await nav.selectOption("library");
  const folder = main.getByLabel("Default import folder", {exact:true});
  await folder.fill("Physics");
  await Promise.all([waitSave(), nav.selectOption("workspace")]);
  await page.goto("/settings?tab=library");
  assert.equal(await folder.inputValue(), "Physics");
  console.log("PASS mobile sections", tabs.length, "and saves across navigation");
  await page.route("**/api/settings/app", async route => {
    if (route.request().method() === "PUT") await route.fulfill({ status:503, json:{error:"offline"} });
    else await route.continue();
  });
  await folder.fill("Math");
  await main.getByText("offline").first().waitFor();
  await page.unroute("**/api/settings/app");
  await Promise.all([waitSave(), main.getByRole("button", {name:"Retry"}).click()]);
  const raw = (await (await page.request.get("/api/settings/app")).json()).settings;
  assert.equal(raw.libraryFolder, "Math");
  await nav.selectOption("appearance");
  await Promise.all([waitSave(), main.getByRole("button", { name:"Compact", exact:true }).click()]);
  await page.waitForSelector('html[data-ui-density="compact"]');
  await nav.selectOption("json-editor");
  await main.getByPlaceholder("e.g. Exam Crunch").fill("Lab profile");
  await main.getByRole("button", { name:"Save current" }).click();
  await main.getByText("Lab profile", { exact:true }).waitFor();
  await nav.selectOption("library");
  await Promise.all([waitSave(), folder.fill("Biology")]);
  await nav.selectOption("json-editor");
  const applied = page.waitForResponse(r => r.request().method() === "POST" && r.url().includes("/api/settings/profiles/"));
  await main.getByRole("button", { name:"Apply", exact:true }).click();
  const response = await applied;
  assert.ok(response.ok(), "Apply profile HTTP " + response.status() + " " + (await response.text()).slice(0, 120));
  await main.getByText(/Applied profile "Lab profile"/).waitFor();
  await nav.selectOption("library");
  await page.waitForFunction(() => document.querySelector('[aria-label="Default import folder"]')?.value === "Math");
  await page.goto("/library?upload=1");
  await page.waitForSelector('html[data-ui-density="compact"]');
  await page.waitForFunction(() => document.querySelector('input[aria-label="Folder"]')?.value === "Math");
  console.log("PASS profile restore, appearance and library defaults in the real import panel");
  await page.goto("/settings?tab=workspace");
  const toggle = main.getByRole("switch", {name:"Floating chat button"});
  await Promise.all([waitSave(), toggle.click()]);
  await page.getByRole("button", {name:/Quick AI Chat/}).waitFor({state:"hidden"});
  await main.getByRole("button", {name:"Restore defaults · Floating chat button"}).click();
  await page.getByRole("button", {name:/Quick AI Chat/}).waitFor();
  await nav.selectOption("practice");
  await main.getByLabel("Flashcards per batch", {exact:true}).waitFor();
  await page.goBack();
  await toggle.waitFor();
  assert.deepEqual(errors, []);
  assert.deepEqual(overflow, []);
  console.log("PASS manual retry, no browser errors or mobile overflow");
} catch (error) {
  if (page) console.error(page.url(), (await page.locator("body").innerText()).slice(0,2000));
  throw error;
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const exit = new Promise(resolve => server.once("exit", resolve));
    server.kill();
    await exit;
  }
  rmSync(dir, { recursive:true, force:true, maxRetries:3 });
}
