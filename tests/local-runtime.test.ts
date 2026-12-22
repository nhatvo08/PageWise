import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { resolveDataDir } from "../scripts/local-runtime.mjs";
import { getDataDir, resetDbForTests } from "@/db";
import { GET as health } from "@/app/api/health/route";
import { GET as notes, POST as createNote } from "@/app/api/notes/route";

let root: string;
let data: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "pagewise-local-"));
  data = path.join(root, "data");
  vi.stubEnv("PAGEWISE_DATA_DIR", data);
  resetDbForTests();
});

afterEach(() => {
  resetDbForTests();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  rmSync(root, { recursive: true, force: true });
});

it("opens a fresh library and persists notes across a SQLite restart without a session", async () => {
  expect(resolveDataDir(root)).toBe(data);
  expect((await health()).status).toBe(200);
  expect(existsSync(path.join(data, "pagewise.db"))).toBe(true);
  expect(existsSync(path.join(data, "accounts.db"))).toBe(false);
  const url = "http://localhost/api/notes";
  const response = await createNote(new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title: "Local", content: "PageWise" }),
  }));
  expect(response.status).toBe(201);
  const { note } = await response.json();
  resetDbForTests();
  const result = await notes(new Request(url));
  expect(result.headers.get("cache-control")).toContain("no-store");
  expect((await result.json()).notes).toContainEqual(expect.objectContaining({ id: note.id }));
});

it("reuses an unambiguous legacy library and respects an explicit directory", () => {
  const old = path.join(data, "workspaces", crypto.randomUUID());
  mkdirSync(old, { recursive: true });
  writeFileSync(path.join(old, "pagewise.db"), "");
  expect(resolveDataDir(root)).toBe(old);
  expect(resolveDataDir(root, "other")).toBe(path.join(root, "other"));
  vi.stubEnv("PAGEWISE_DATA_DIR", old);
  expect(getDataDir()).toBe(old);
  expect(existsSync(path.join(data, "pagewise.db"))).toBe(false);
});

it("keeps the root library separate when multiple locations exist", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  for (let i = 0; i < 2; i++) {
    const old = path.join(data, "workspaces", crypto.randomUUID());
    mkdirSync(old, { recursive: true });
    writeFileSync(path.join(old, "pagewise.db"), "");
    writeFileSync(path.join(data, "pagewise.db"), "");
    expect(resolveDataDir(root)).toBe(data);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining(old));
  }
});
