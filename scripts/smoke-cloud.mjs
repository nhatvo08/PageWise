import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const port = Number(process.env.PAGEWISE_SMOKE_PORT || 3467);
const origin = "http://127.0.0.1:" + port;
const dir = mkdtempSync(path.join(tmpdir(), "pw-smoke-"));
const db = await PGlite.create();
const server = new PGLiteSocketServer({ db, port: 0, host: "127.0.0.1", maxConnections: 10 });
let app;

function run(args) {
  return spawn(process.execPath, args, { env: process.env, stdio: "inherit" });
}

async function stop() {
  if (app && app.exitCode === null && !app.signalCode) {
    const exit = once(app, "exit");
    app.kill();
    await exit;
  }
}

async function start() {
  const args = process.env.PAGEWISE_SMOKE_STANDALONE
    ? [".next/standalone/server.js"]
    : ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)];
  app = run(args);
  for (let i = 0; i < 60; i++) {
    await sleep(250);
    assert.equal(app.exitCode, null, "Next exited before readiness");
    const health = await fetch(origin + "/api/health").catch(() => null);
    if (health?.ok && (await health.json()).ok) return;
  }
  throw new Error("Readiness probe failed");
}

async function request(url, cookie = "", body, status = 200, method = body ? "POST" : "GET") {
  const form = body instanceof FormData;
  const res = await fetch(origin + url, {
    method, headers: { cookie, origin, ...(!form && { "content-type": "application/json" }) },
    body: form ? body : JSON.stringify(body),
  });
  assert.equal(res.status, status, method + " " + url + " returned " + res.status);
  return res;
}

async function account(email, action = "register") {
  const res = await request("/api/auth", "", { action, email, password: "smoke test passphrase" });
  const cookie = res.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /Secure/i);
  return cookie.split(";")[0];
}

try {
  await server.start();
  Object.assign(process.env, {
    PAGEWISE_DATABASE_URL: "postgresql://postgres@" + server.getServerConn() + "/postgres",
    PAGEWISE_SECRET: randomBytes(32).toString("hex"),
    PAGEWISE_DATA_DIR: dir, PAGEWISE_REGISTRATION: "open",
    HOSTNAME: "127.0.0.1", PORT: String(port), NEXT_TELEMETRY_DISABLED: "1",
  });
  for (let i = 0; i < 2; i++) {
    const [code] = await once(run(["scripts/migrate-cloud.mjs"]), "exit");
    assert.equal(code, 0);
  }
  await start();
  assert.match(await (await request("/")).text(), /name="password"/);
  await request("/api/documents", "", undefined, 401);
  const alice = await account("alice@example.org");
  const bob = await account("bob@example.org");
  await request("/api/notes", alice, { title: "Private notes", content: "Read me" }, 201);
  const form = new FormData();
  const text = "# Private document\n\nA persisted file";
  const upload = crypto.randomUUID();
  function part(offset, value) {
    const body = new FormData();
    body.set("upload", upload);
    body.set("offset", String(offset));
    body.set("part", new Blob([value]));
    return body;
  }
  await request("/api/documents/parts", alice, part(0, text.slice(0, 8)));
  await request("/api/documents/parts", bob, part(8, "bad"), 409);
  await request("/api/documents/parts", alice, part(9, "bad"), 409);
  await request("/api/documents/parts", alice, part(8, text.slice(8)));
  form.set("upload", upload);
  form.set("name", "book.md");
  form.set("size", String(text.length));
  await request("/api/documents", bob, form, 409);
  form.set("name", "not-a-document.invalid");
  await request("/api/documents", alice, form, 400);
  form.set("name", "book.md");
  const { id } = await (await request("/api/documents", alice, form, 201)).json();
  assert.ok(id);
  await request("/api/documents", alice, form, 409);
  const file = "/api/documents/" + id + "/file";
  await request(file, bob, undefined, 404);
  await request(file, "", undefined, 401);
  assert.equal((await (await request("/api/notes", bob)).json()).notes.length, 0);
  assert.doesNotMatch(await (await request("/reader/" + id, bob)).text(), /A persisted file/);
  await stop();
  await start();
  assert.equal(await (await request(file, alice)).text(), text);
  assert.match(await (await request("/reader/" + id, alice)).text(), /A persisted file/);
  await request("/api/auth", alice, undefined, 200, "DELETE");
  await request(file, alice, undefined, 401);
  const fresh = await account("alice@example.org", "login");
  const { notes } = await (await request("/api/notes", fresh)).json();
  assert.equal(notes[0].title, "Private notes");
  await request("/api/documents/" + id, fresh, undefined, 200, "DELETE");
  await request(file, fresh, undefined, 404);
  console.log("Cloud smoke passed: migrations, registration, isolation, restart, login, logout and files");
} finally {
  await stop();
  await server.stop();
  await db.close();
  rmSync(dir, { recursive: true, force: true });
}
