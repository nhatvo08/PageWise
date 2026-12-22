// Run against a fresh SQLite directory after npm run build.
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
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
  PAGEWISE_BASIC_AUTH_USER: "", PAGEWISE_BASIC_AUTH_PASS: "",
  PAGEWISE_SECRET: "", PAGEWISE_CLIPPER_TOKEN: "local-smoke",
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
  assert.ok(existsSync(join(dir, "pagewise.db")));
  assert.ok(!existsSync(join(dir, "accounts.db")));
  for (const route of ["/", "/library", "/settings", "/notes", "/chat", "/pdf.worker.min.mjs"]) {
    const res = await fetch(origin + route, { redirect: "manual" });
    assert.equal(res.status, 200, route);
    assert.doesNotMatch(res.headers.get("set-cookie") || "", /pw_session/);
    await res.body?.cancel();
  }
  for (const route of ["/login", "/register", "/api/auth", "/api/auth/account"]) {
    assert.equal((await fetch(origin + route, { redirect: "manual" })).status, 404, route);
  }
  const headers = { origin, "content-type": "application/json" };
  const note = JSON.stringify({ title: "Persistent note", content: "Local SQLite" });
  const denied = await fetch(origin + "/api/notes", {
    method: "POST", headers: { ...headers, origin: "https://example.org" }, body: note,
  });
  assert.equal(denied.status, 403);
  const created = await fetch(origin + "/api/notes", { method: "POST", headers, body: note });
  assert.equal(created.status, 201);
  const { note: saved } = await created.json();
  const notes = await fetch(origin + "/api/notes");
  assert.match(notes.headers.get("cache-control"), /no-store/);
  assert.ok((await notes.json()).notes.some(n => n.id === saved.id));
  const clip = JSON.stringify({ mode: "note", selectedText: "Local clip" });
  for (const token of ["", "local-smoke"]) {
    const result = await fetch(origin + "/api/clipper", {
      method: "POST", headers: { ...headers, "x-pagewise-clipper-token": token }, body: clip,
    });
    assert.equal(result.status, token ? 201 : 401);
  }
  const form = new FormData();
  form.set("file", new File(["# Local reader\n\nPageWise smoke test."], "reader.md"));
  const upload = await fetch(origin + "/api/documents", { method: "POST", headers: { origin }, body: form });
  assert.equal(upload.status, 201);
  const doc = await upload.json();
  const reader = await fetch(origin + "/reader/" + doc.id, { redirect: "manual" });
  assert.equal(reader.status, 200);
  assert.match(await reader.text(), /Local reader/);
  const exported = await fetch(origin + "/api/chat/artifacts/export", {
    method: "POST",
    headers,
    body: JSON.stringify({ format: "xlsx", title: "Smoke", content: "PageWise,42" }),
  });
  assert.equal(exported.status, 200);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await exported.arrayBuffer());
  assert.equal(workbook.worksheets[0].getCell("A1").value, "PageWise");
  console.log("SQLite smoke passed: direct access, local notes, clipper, upload, reader and XLSX export.");
  if (process.argv.includes("--browser")) {
    const { smokeNotesChat } = await import("./smoke-notes-chat.mjs");
    await smokeNotesChat(origin, headers);
  }
} finally {
  if (app.exitCode === null && !app.signalCode) {
    const exit = once(app, "exit");
    app.kill();
    await exit;
  }
  rmSync(dir, { recursive: true, force: true });
}
