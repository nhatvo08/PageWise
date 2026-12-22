// Run against a fresh SQLite directory after npm run build.
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { once } from "node:events";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const host = "127.0.0.1";
const socket = createServer().listen(0, host);
await once(socket, "listening");
const { port } = socket.address();
await new Promise(resolve => socket.close(resolve));
const origin = "http://" + host + ":" + port;
const dir = mkdtempSync(join(tmpdir(), "pagewise-smoke-"));
const env = {
  ...process.env, PAGEWISE_DATA_DIR: dir,
  PAGEWISE_REQUIRE_VERIFICATION: "0",
  PAGEWISE_PUBLIC: "1", PAGEWISE_REGISTRATION: "invite",
  PAGEWISE_DATABASE_URL: "", PAGEWISE_SECRET: randomUUID(),
  PAGEWISE_APP_URL: "https://study.example.org",
};
const app = spawn(process.execPath, [
  "node_modules/next/dist/bin/next", "start", "-H", host, "-p", String(port),
], { env, stdio: "inherit", windowsHide: true });
try {
  for (let attempt = 0; attempt < 60; attempt++) {
    assert.equal(app.exitCode, null);
    if (await fetch(origin + "/api/health").then(r => r.ok).catch(() => false)) break;
    await sleep(500);
  }
  assert.equal((await fetch(origin + "/api/health")).status, 200);
  assert.equal((await fetch(origin + "/api/notes")).status, 401);
  const email = "owner@example.org";
  const password = randomUUID();
  const register = inviteCode => fetch(origin + "/api/auth", {
    method: "POST", headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ action: "register", email, password, inviteCode }),
  });
  assert.equal((await register()).status, 403);
  const code = execFileSync(process.execPath, ["scripts/bootstrap-admin.mjs", email], { env, encoding: "utf8" })
    .trim().split("\n").at(-1);
  const registered = await register(code);
  assert.equal(registered.status, 200);
  const session = registered.headers.get("set-cookie");
  assert.match(session, /Secure/i);
  const headers = { cookie: session.split(";")[0] };
  const admin = await fetch(origin + "/api/auth/admin/users?page=0", { headers });
  assert.equal(admin.status, 200);
  assert.equal((await admin.json()).users[0].role, "admin");
  assert.equal((await fetch(origin + "/api/notes", { headers })).status, 200);
  const exported = await fetch(origin + "/api/chat/artifacts/export", {
    method: "POST",
    headers: { ...headers, origin, "content-type": "application/json" },
    body: JSON.stringify({ format: "xlsx", title: "Smoke", content: "PageWise,42" }),
  });
  assert.equal(exported.status, 200);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await exported.arrayBuffer());
  assert.equal(workbook.worksheets[0].getCell("A1").value, "PageWise");
  console.log("SQLite smoke passed: health, registration, access and XLSX export.");
} finally {
  if (app.exitCode === null && !app.signalCode) {
    const exit = once(app, "exit");
    app.kill();
    await exit;
  }
  rmSync(dir, { recursive: true, force: true });
}
