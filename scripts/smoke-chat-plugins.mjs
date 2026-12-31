// Run after npm run build. All requests target a disposable local workspace.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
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
const dir = mkdtempSync(join(tmpdir(), "pw-plugins-e2e-"));
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", host, "-p", String(port)], {
  env: {
    ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1",
    PAGEWISE_DATA_DIR: dir, PAGEWISE_BASIC_AUTH_USER: "", PAGEWISE_BASIC_AUTH_PASS: "",
  },
  stdio: "inherit", windowsHide: true,
});
let browser;
try {
  for (let i = 0; i < 100; i++) {
    assert.equal(server.exitCode, null);
    if (await fetch(baseURL + "/api/health").then(r => r.ok).catch(() => false)) break;
    await sleep(200);
  }
  browser = await chromium.launch({ channel: process.env.PW_BROWSER_CHANNEL || "msedge", headless: true });
  const page = await browser.newPage({ baseURL, viewport: { width: 1366, height: 900 } });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const api = "/api/chat/plugins";
  await page.goto("/chat");
  const click = name => page.getByRole("button", { name }).first().click();
  const openPluginManager = async () => {
    await click(/Plugin & thư viện|Plugins & gallery/);
    await page.locator("summary").filter({ hasText: /Quản lý plugin v1|Manage v1 plugins/ }).click();
    await page.getByRole("region", { name: /Plugin AI|AI plugins/ }).waitFor();
  };
  const open = async () => {
    await click(/Tùy chỉnh Chat AI|AI Chat Preferences/);
    await click(/Extension Studio/);
    await openPluginManager();
  };
  await open();
  await click(/Tạo từ mẫu|Start from example/);
  const json = page.getByLabel(/Sửa JSON|Edit JSON/);
  const sample = JSON.parse(await json.inputValue());
  assert.equal(sample.id, "study");
  await click(/Cài plugin|Install plugin/);
  const toggle = page.getByRole("switch", { name: sample.name });
  await toggle.waitFor();
  assert.equal(await toggle.getAttribute("aria-checked"), "false");
  const commands = async () => (await (await page.request.get(api + "?surface=reader")).json()).commands;
  assert.deepEqual(await commands(), []);
  await toggle.click();
  await page.locator('[role="switch"][aria-checked="true"]').waitFor();
  assert.equal((await commands()).length, 2);
  await page.keyboard.press("Escape");
  const input = page.locator("textarea:visible").first();
  await input.fill("/study-q");
  await page.getByRole("option", { name: /\/study-quiz/ }).first().click();
  await page.getByText("/study-quiz", { exact: true }).first().waitFor();
  assert.equal(await input.inputValue(), "");
  await open();
  await click(/Sửa JSON|Edit JSON/);
  await json.fill(JSON.stringify({ ...sample, version: "1.1.0" }));
  await click(/Lưu thay đổi|Save changes/);
  await page.locator('[role="switch"][aria-checked="false"]').waitFor();
  assert.deepEqual(await commands(), []);
  page.once("dialog", dialog => dialog.accept());
  await click(/^Gỡ$|^Uninstall$/);
  await toggle.waitFor({ state: "detached" });
  assert.deepEqual((await (await page.request.get(api)).json()).plugins, []);
  const example = "docs/examples/study.pagewise.json";
  const upload = page.waitForEvent("filechooser");
  await click(/Nhập JSON|Import JSON/);
  await (await upload).setFiles(example);
  await click(/Cài plugin|Install plugin/);
  const exported = page.waitForEvent("download");
  await click(/Xuất JSON|Export JSON/);
  const file = await exported;
  assert.equal(file.suggestedFilename(), "study.pagewise.json");
  assert.deepEqual(JSON.parse(readFileSync(await file.path(), "utf8")), JSON.parse(readFileSync(example, "utf8")));
  assert.deepEqual(errors, []);
  const target = "/settings?tab=chat-tools";
  for (const theme of ["light", "dark"]) {
    await page.evaluate(value => localStorage.setItem("pw_theme", value), theme);
    await page.goto(target);
    await openPluginManager();
    await page.getByText("plugin_study_glossary", { exact: true }).waitFor();
    assert.deepEqual(errors, [], "Settings hydration with " + theme + " theme");
  }
  console.log("PASS installation, activation, slash menu, edit, removal, JSON round trip and Settings Hub");
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const stopped = new Promise(resolve => server.once("exit", resolve));
    server.kill();
    await stopped;
  }
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}
