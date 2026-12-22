import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { resetDbForTests, getSqlite } from "@/db";
import { accountQuery } from "@/db/accounts";
import { databaseUrl } from "@/db/cloud-url.mjs";
import { configuredAppOrigin, currentAccount, resolveAccount } from "@/features/auth/server";
import { POST, DELETE } from "@/app/api/auth/route";
import { GET, POST as createNote } from "@/app/api/notes/route";
import { GET as file } from "@/app/api/documents/[id]/file/route";
import { POST as sync } from "@/app/api/notes/vault/sync/route";
import { POST as clip } from "@/app/api/clipper/route";

let dir: string;
let token: string;
const base = "http://localhost:3000/api/";
const password = "long test password";

vi.mock("next/headers", () => ({
  cookies: async () => {
    const value = token;
    return { get: () => ({ value }) };
  },
}));

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-auth-"));
  vi.stubEnv("PAGEWISE_DATA_DIR", dir);
  vi.stubEnv("PAGEWISE_DATABASE_URL", "");
  vi.stubEnv("PAGEWISE_REGISTRATION", "open");
  vi.stubEnv("PAGEWISE_PUBLIC", "");
  token = "";
  resetDbForTests();
});

it("only opens explicitly configured PageWise storage", () => {
  vi.stubEnv("DATABASE_URL", "postgres://unrelated/db");
  vi.stubEnv("PAGEWISE_MIGRATION_URL", "postgres://direct/db?sslmode=verify-full");
  expect(databaseUrl()).toBeUndefined();
  vi.stubEnv("PAGEWISE_DATABASE_URL", "postgres://custom/db?sslmode=verify-full");
  expect(databaseUrl()).toBe(process.env.PAGEWISE_DATABASE_URL);
  expect(databaseUrl(true)).toBe(process.env.PAGEWISE_MIGRATION_URL);
});

it("uses explicit PageWise origins and falls back to the configured database for migrations", () => {
  vi.stubEnv("PAGEWISE_MIGRATION_URL", "");
  vi.stubEnv("PAGEWISE_APP_URL", "");
  expect(configuredAppOrigin()).toBe("");
  expect(databaseUrl(true)).toBeUndefined();
  vi.stubEnv("PAGEWISE_APP_URL", "https://study.example.org/");
  vi.stubEnv("PAGEWISE_DATABASE_URL", "postgres://localhost/pagewise");
  expect(configuredAppOrigin()).toBe("https://study.example.org");
  expect(databaseUrl(true)).toBe(process.env.PAGEWISE_DATABASE_URL);
});

afterEach(() => {
  resetDbForTests();
  fs.rmSync(dir, { recursive: true, force: true });
  vi.unstubAllEnvs();
});

async function auth(email: string, action = "register", pass = password) {
  return POST(new NextRequest(base + "auth", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, email, password: pass }),
  }));
}

it("rejects guests, forged cookies and tokenless clipper requests", async () => {
  expect((await GET(new Request(base + "notes"))).status).toBe(401);
  token = "a".repeat(64);
  expect((await file(new Request(base), { params: Promise.resolve({ id: "test" }) })).status).toBe(401);
  expect((await clip(new Request(base + "clipper"))).status).toBe(401);
  expect((await auth("invalid", "register", "short")).status).toBe(400);
  vi.stubEnv("PAGEWISE_REGISTRATION", "closed");
  expect((await auth("reader@example.org")).status).toBe(403);
  vi.stubEnv("PAGEWISE_DATABASE_URL", "postgres://configured/db");
  expect(() => getSqlite()).toThrow();
});

it("normalizes email, stores no plaintext credentials, revokes sessions and rejects expiry", async () => {
  const registered = await auth(" Reader@example.ORG ");
  expect(registered.status).toBe(200);
  expect(registered.headers.get("set-cookie")).toMatch(/HttpOnly.*SameSite=lax/i);
  token = registered.cookies.get("pw_session")!.value;
  expect((await currentAccount())?.email).toBe("reader@example.org");
  expect((await accountQuery<{ password: string }>("SELECT password FROM pw_users"))?.password).not.toContain(password);
  expect((await accountQuery<{ digest: string }>("SELECT digest FROM pw_sessions"))?.digest).not.toEqual(token);
  expect((await auth("reader@example.org")).status).toBe(409);
  expect((await auth("reader@example.org", "login", password + "wrong")).status).toBe(401);
  const out = await DELETE(new NextRequest(base + "auth", { headers: { cookie: "pw_session=" + token } }));
  expect(out.cookies.get("pw_session")?.maxAge).toBe(0);
  expect(await resolveAccount(token)).toBeUndefined();
  const login = await auth("reader@example.org", "login");
  token = login.cookies.get("pw_session")!.value;
  expect(await currentAccount()).toBeDefined();
  await accountQuery("UPDATE pw_sessions SET expires = 0");
  expect(await currentAccount()).toBeUndefined();
}, 20000);

it("isolates overlapping requests, refuses server folder sync and leaves legacy data private", async () => {
  const a = (await auth("alice@example.org")).cookies.get("pw_session")!.value;
  const b = (await auth("bob@example.org")).cookies.get("pw_session")!.value;
  const post = (value: string, title: string) => {
    token = value;
    return createNote(new Request(base + "notes", { method: "POST", body: JSON.stringify({ title }) }));
  };
  const results = await Promise.all([post(a, "only Alice"), post(b, "only Bob")]);
  expect(results.map(r => r.status)).toEqual([201, 201]);
  resetDbForTests();
  for (const [value, title] of [[a, "only Alice"], [b, "only Bob"]]) {
    token = value;
    const response = await GET(new Request(base + "notes"));
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect((await response.json()).notes).toMatchObject([{ title }]);
  }
  expect((await sync(new Request(base + "notes/vault/sync"))).status).toBe(403);
  expect(fs.existsSync(path.join(dir, "pagewise.db"))).toBe(false);
}, 15000);

it("limits repeated credential attempts even when registration is closed", async () => {
  vi.stubEnv("PAGEWISE_REGISTRATION", "closed");
  for (let n = 0; n < 10; n++) expect((await auth("reader@example.org")).status).toBe(403);
  expect((await auth("reader@example.org")).status).toBe(429);
});
