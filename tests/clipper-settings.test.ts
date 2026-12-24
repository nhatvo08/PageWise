import { afterEach, beforeEach, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getSqlite, resetDbForTests } from "@/db";
import { vi } from "vitest";
import { POST, OPTIONS } from "@/app/api/clipper/route";
import { getClipperSettings, getRawGlobalSettingsMap, updateClipperSettings } from "@/features/settings/server";

let root: string;
const previous = process.env.PAGEWISE_DATA_DIR;
beforeEach(() => {
  resetDbForTests();
  root = fs.mkdtempSync(path.join(os.tmpdir(), "pw-test-"));
  process.env.PAGEWISE_DATA_DIR = root;
  getSqlite();
});
afterEach(() => {
  resetDbForTests();
  if (previous === undefined) delete process.env.PAGEWISE_DATA_DIR;
  else process.env.PAGEWISE_DATA_DIR = previous;
  fs.rmSync(root, { recursive: true, force: true });
});

afterEach(() => vi.unstubAllEnvs());

function clip(token: string, origin = "chrome-extension://abc") {
  return new Request("http://localhost/api/clipper", { method: "POST",
    headers: { origin, "x-pagewise-clipper-token": token, "content-type": "application/json" },
    body: JSON.stringify({ mode: "note", selectedText: "Study" }) });
}

it("uses encrypted settings before env defaults, including CORS and rotation", async () => {
  vi.stubEnv("PAGEWISE_CLIPPER_TOKEN", "legacy");
  vi.stubEnv("PAGEWISE_CLIPPER_ORIGINS", "chrome-extension://abc");
  expect((await POST(clip("legacy"))).status).toBe(201);
  const next = updateClipperSettings({ action: "generate", origins: ["chrome-extension://abc"] });
  expect(getClipperSettings().token).toEqual(next.token);
  expect(getRawGlobalSettingsMap()).not.toHaveProperty("clipper.secret");
  const raw = getSqlite().prepare("SELECT value FROM app_settings WHERE key='clipper.secret'").pluck().get();
  expect(raw).not.toContain(next.token);
  expect(raw).not.toContain("chrome-extension");
  expect((await POST(clip("legacy"))).status).toBe(401);
  expect((await POST(clip(next.token))).status).toBe(201);
  expect((await POST(clip(next.token, "https://unlisted.example"))).status).toBe(403);
  expect((await OPTIONS(clip(""))).headers.get("access-control-allow-origin")).toBe("chrome-extension://abc");
  expect(updateClipperSettings({ action: "reset", origins: [] }).token).toBe("legacy");
});

it("never accepts a random token instead of basic auth", async () => {
  vi.stubEnv("PAGEWISE_CLIPPER_TOKEN", "");
  vi.stubEnv("PAGEWISE_BASIC_AUTH_USER", "reader");
  vi.stubEnv("PAGEWISE_BASIC_AUTH_PASS", "pass");
  expect((await POST(clip("wrong"))).status).toBe(401);
});
