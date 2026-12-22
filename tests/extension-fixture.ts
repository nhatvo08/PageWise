import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beforeEach, afterEach, vi } from "vitest";
import { resetDbForTests } from "@/db";

export function isolatedExtensions() {
  let dir: string;
  beforeEach(() => {
    resetDbForTests();
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-ext-"));
    vi.stubEnv("PAGEWISE_DATA_DIR", dir);
  });
  afterEach(() => {
    resetDbForTests();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    fs.rmSync(dir, { recursive: true, force: true });
  });
}
export const js = { slug: "square", name: "Square", kind: "js_sandbox",
  inputSchema: { properties: { n: { type: "number" } }, required: ["n"] }, config: { code: "return args.n ** 2" } };
