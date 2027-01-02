// Run against a production build. All chat, file and kernel state is disposable.
import assert from "node:assert/strict";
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
const dir = mkdtempSync(join(tmpdir(), "pw-chat-sandbox-"));
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", host, "-p", String(port)], {
  env: {
    ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1",
    PAGEWISE_DATA_DIR: dir, PAGEWISE_BASIC_AUTH_USER: "", PAGEWISE_BASIC_AUTH_PASS: "",
  },
  stdio: "inherit", windowsHide: true,
});

let browser;
try {
  for (let i = 0; i < 120; i++) {
    assert.equal(server.exitCode, null);
    if (await fetch(baseURL + "/api/health").then(r => r.ok).catch(() => false)) break;
    await sleep(250);
  }
  browser = await chromium.launch({ channel: process.env.PW_BROWSER_CHANNEL || "msedge", headless: true });
  const page = await browser.newPage({ baseURL, viewport: { width: 1366, height: 800 } });
  page.setDefaultTimeout(20_000);
  const errors = [];
  page.on("console", message => {
    if (message.type() === "error") errors.push(message.text().slice(0, 300));
  });
  const traffic = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", req => {
    const path = new URL(req.url()).pathname;
    if (path.startsWith("/api/sandbox/")) traffic.push(path);
  });
  page.on("response", res => {
    const path = new URL(res.url()).pathname;
    if (path.startsWith("/api/") && res.status() >= 400) errors.push(path + " " + res.status());
  });
  await page.goto("/chat?new=1");
  await page.locator('button[aria-label="Sandbox"]').first().click();
  const templates = page.locator('select:has(option[value="blank"])');
  const editor = page.locator(".cm-content:visible").first();
  const button = name => page.getByRole("button", { name }).first();
  const tab = name => page.locator("button[aria-pressed]").filter({ hasText: name }).first();
  const output = async text => {
    try {
      await page.locator("pre:visible").filter({ hasText: text }).first().waitFor();
    } catch (error) {
      console.error(await page.locator("pre:visible").allTextContents(), errors);
      throw error;
    }
  };
  const replaceCode = async text => {
    await editor.click();
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText(text);
  };
  const run = async () => {
    await editor.click();
    await page.keyboard.press("Control+Enter");
  };
  await templates.selectOption("blank");
  await page.getByText("scratch.py", { exact: true }).first().waitFor();
  await editor.waitFor();
  await page.waitForLoadState("networkidle");
  await editor.click();
  await page.keyboard.press("Control+a");
  traffic.length = 0;
  await page.keyboard.type("print(6789", { delay: 65 });
  await sleep(1100);
  const typing = traffic.slice();
  assert.deepEqual(typing.filter(path => path !== "/api/sandbox/lsp"), []);
  console.log("PASS typing without workspace reloads", typing);
  for (const name of [/Kế hoạch|Plan/, /Rewind/, /Sub-agents/, /Trace/, /Artifacts/, /Sandbox/]) {
    await tab(name).click();
    assert.equal(await tab(name).getAttribute("aria-pressed"), "true");
  }
  assert.match(await editor.innerText(), /print\(6789\)/);
  // Hold the response to an actual write while editing the same file.
  const write = "**/api/sandbox/files";
  const saved = Promise.withResolvers();
  const release = Promise.withResolvers();
  await page.route(write, async route => {
    const response = await route.fetch();
    saved.resolve();
    await release.promise;
    await route.fulfill({ response });
  }, { times: 1 });
  await editor.click();
  await page.keyboard.press("Control+s");
  await Promise.race([saved.promise, page.waitForTimeout(5000).then(() => { throw Error("No file write"); })]);
  await replaceCode("print(6789) # newer draft");
  release.resolve();
  await page.waitForLoadState("networkidle");
  assert.match(await editor.innerText(), /newer draft/);
  await page.getByLabel("Unsaved", { exact: true }).first().waitFor();
  console.log("PASS edits during an in-flight save");
  const native = await page.locator('select:has(option[value="local"])').count();
  if (native) {
    await page.locator('select:has(option[value="local"])').selectOption("local");
    await run();
    await output("6789");
    await replaceCode("print('Xin chào', 42)");
    const start = performance.now();
    await run();
    await output("Xin chào 42");
    console.log("PASS warm Python run with save and UI update in", Math.round(performance.now() - start), "ms");
    await page.getByRole("tab", { name: "Notebook" }).click();
    await button(/^Python$/i).click();
    const cells = page.locator("textarea[rows]:visible");
    await cells.nth(-2).fill("import time\ntime.sleep(0.2)\nanswer = 345");
    await cells.last().fill("print(answer + 1)");
    await button(/^Chạy tất cả$|^Run all$/i).click();
    await output("346");
    await page.getByRole("tab", { name: "IDE", exact: true }).click();
    console.log("PASS dependent notebook cells");
  } else console.log("SKIP no local Python");
  await templates.selectOption("js-ts-lab");
  await editor.filter({ hasText: "summarize" }).waitFor();
  await run();
  await output("Saved output/summary.json");
  await button(/^Chạy$|^Run$/).waitFor();
  await replaceCode("await new Promise(resolve => setTimeout(resolve, 5000))");
  await run();
  await button(/^Dừng$|^Stop$/i).click();
  await output("Execution interrupted.");
  await templates.selectOption("sql-analytics");
  await editor.filter({ hasText: "total_revenue" }).waitFor();
  await run();
  await page.getByRole("cell", { name: "354000", exact: true }).waitFor();
  console.log("PASS JS/TS file output, interrupt and SQL aggregation");
  for (const width of [1024, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await tab(/Sandbox/).click();
    const box = await button(/^Chạy$|^Run$/).boundingBox();
    assert.ok(box && box.x >= 0 && box.x + box.width <= width, "Run must fit the pane at " + width);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  }
  // Verify the production bundle itself without making a request to a CDN.
  await page.route("https://**/*", route => route.fulfill({ status: 200, body: "", contentType: "text/javascript",
    headers: { "access-control-allow-origin": "*" } }));
  await templates.selectOption("react-web-app");
  await page.waitForFunction(() => {
    const doc = document.querySelector('iframe[title="Sandbox Preview: App.tsx"]')?.srcdoc ?? "";
    return doc.includes(".card-glow") && doc.includes("function CounterCard(") &&
      doc.indexOf("function CounterCard(") < doc.indexOf("function App(");
  });
  console.log("PASS React component and stylesheet included before entry point");
  assert.deepEqual(errors, []);
  console.log("PASS six tabs, retained draft and narrow layouts");
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const stopped = new Promise(resolve => server.once("exit", resolve));
    server.kill();
    await stopped;
  }
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}
