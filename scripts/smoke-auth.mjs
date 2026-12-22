// Run after npm run build. Uses a disposable account, server and SQLite data root.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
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
const dir = mkdtempSync(join(tmpdir(), "pw-auth-e2e-"));
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", host, "-p", String(port)], {
  env: {
    ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1",
    PAGEWISE_DATA_DIR: dir, PAGEWISE_DATABASE_URL: "", PAGEWISE_PUBLIC: "1", PAGEWISE_SECRET: randomUUID(), PAGEWISE_APP_URL: "https://study.example.org", PAGEWISE_REQUIRE_VERIFICATION: "0",
    PAGEWISE_REGISTRATION: "invite", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "", PAGEWISE_EMAIL_FROM: "", SMTP_HOST: "", RESEND_API_KEY: "",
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
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const email = "owner@example.org";
  const password = randomUUID();
  const code = execFileSync(process.execPath, ["scripts/bootstrap-admin.mjs", email], {
    encoding: "utf8", env: { ...process.env, PAGEWISE_DATA_DIR: dir, PAGEWISE_DATABASE_URL: "" },
  }).trim().split("\n").at(-1);
  await page.goto("/login");
  await page.locator("input[name=email]").waitFor();
  const checkWidth = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await checkWidth();
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/register");
  await checkWidth();
  await page.locator("input[name=email]").fill(email);
  await page.locator("input[name=password]").fill(password);
  await page.locator("input[name=confirm]").fill(randomUUID());
  await page.locator("input[name=inviteCode]").fill(code);
  await page.locator("form button:not([type=button])").click();
  await page.locator("form").getByRole("alert").waitFor();
  await page.locator("input[name=confirm]").fill(password);
  await Promise.all([page.waitForURL(baseURL + "/"), page.locator("form button:not([type=button])").click()]);
  await page.goto("/settings?tab=admin-users");
  await page.locator("input[name=maxUses]").waitFor();
  await page.locator("input[name=email]").fill("member@example.org");
  await page.locator("form:has(input[name=maxUses]) button[type=submit]").click();
  await page.locator("code").filter({ hasText: "/register?invite=" }).waitFor();
  await checkWidth();
  assert.equal((await page.request.delete("/api/auth", { headers: { Origin: baseURL } })).status(), 200);
  await page.goto("/login");
  await page.locator("input[name=email]").fill(email);
  await page.locator("input[name=password]").fill(password);
  await Promise.all([page.waitForURL(baseURL + "/"), page.locator("form button:not([type=button])").click()]);
  const profile = await page.request.get("/api/auth/account");
  assert.equal((await profile.json()).profile.role, "admin");
  assert.deepEqual(errors, []);
  console.log("Public enrollment, invitation, sign-out and sign-in passed.");
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const exit = new Promise(resolve => server.once("exit", resolve));
    server.kill();
    await exit;
  }
  rmSync(dir, { recursive: true, force: true });
}
