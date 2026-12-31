import { afterEach, beforeEach, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getSqlite, resetDbForTests } from "@/db";
import { listItems, parseTypedCommand, playbooks, pluginManifestV2, resolveExtensions, saveItem } from "@/features/chat-extensions/server";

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

it.each(["vi", "en"] as const)("installs and invokes all %s playbooks once", locale => {
  const presets = playbooks(locale);
  expect(new Set(presets.map(p => p.id)).size).toBe(8);
  for (const spec of presets) {
    saveItem("plugins", pluginManifestV2.parse(spec), true);
    expect(() => saveItem("plugins", spec, true)).toThrow(/Duplicate/);
  }
  expect(listItems("plugins")).toHaveLength(8);
  const { commands, skills } = resolveExtensions({ surface: "standalone" });
  expect(new Set(commands.map(c => c.slug)).size).toBe(18);
  for (const command of commands) {
    expect(skills.some(s => s.slug === command.skillSlug)).toBe(true);
    expect(parseTypedCommand("/" + command.slug + " Example", commands)?.message).toContain("Example");
  }
});
