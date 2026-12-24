import { afterEach, beforeEach, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getSqlite, resetDbForTests } from "@/db";
import Database from "better-sqlite3";
import JSZip from "jszip";
import { createDataBackupZip, inspectBackupZip, restoreDataBackupZip } from "@/features/settings/server";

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

it("previews without changes, swaps DB and assets, and keeps the previous version", async () => {
  const file = path.join(root, "uploads", "example.md");
  fs.writeFileSync(file, "original");
  const secret = path.join(root, ".secret");
  fs.writeFileSync(secret, "x".repeat(64));
  getSqlite().exec("CREATE TABLE sample(id INTEGER); INSERT INTO sample VALUES(1)");
  const zip = await createDataBackupZip();
  expect((await JSZip.loadAsync(zip)).file(".secret")).toBeNull();
  const withKey = await createDataBackupZip({ includeSecret: true });
  expect((await inspectBackupZip(withKey)).manifest.hasSecret).toBe(true);
  getSqlite().exec("DELETE FROM sample");
  fs.writeFileSync(file, "changed");
  fs.writeFileSync(secret, "y".repeat(64));
  expect((await inspectBackupZip(zip)).files).toContain("uploads/example.md");
  const rows = () => getSqlite().prepare("SELECT id FROM sample").all();
  expect(rows()).toEqual([]);
  await restoreDataBackupZip(zip);
  expect(rows()).toEqual([{ id: 1 }]);
  expect(fs.readFileSync(file, "utf8")).toBe("original");
  expect(fs.readFileSync(secret, "utf8")).toBe("y".repeat(64));
  const safety = fs.readdirSync(root).find(f => f.startsWith(".restore-safety-"))!;
  expect(fs.readFileSync(path.join(root, safety, "uploads/example.md"), "utf8")).toBe("changed");
  await restoreDataBackupZip(withKey);
  expect(fs.readFileSync(secret, "utf8")).toBe("x".repeat(64));
});

it("refuses to export an unusable key while still allowing backups without it", async () => {
  fs.writeFileSync(path.join(root, ".secret"), "broken");
  await expect(createDataBackupZip({ includeSecret: true })).rejects.toThrow("Invalid PageWise backup");
  const backup = await inspectBackupZip(await createDataBackupZip());
  expect(backup.manifest.hasSecret).toBe(false);
});

it.each(["uploads/../pagewise.db", "/uploads/file", "C:/file", "uploads/CON", "pagewise.db"])(
  "rejects unsafe or invalid %s before swapping", async name => {
    const db = getSqlite();
    const zip = await JSZip.loadAsync(await createDataBackupZip());
    zip.file(name, "invalid");
    await expect(restoreDataBackupZip(await zip.generateAsync({ type: "nodebuffer" }))).rejects.toThrow();
    expect(getSqlite()).toBe(db);
  }
);

it("rolls back both DB and files when the imported schema cannot serve the workspace", async () => {
  const file = path.join(root, "uploads", "live.md");
  fs.writeFileSync(file, "before");
  const zip = await JSZip.loadAsync(await createDataBackupZip());
  const copy = path.join(root, "broken.db");
  fs.writeFileSync(copy, await zip.file("pagewise.db")!.async("nodebuffer"));
  const db = new Database(copy);
  db.exec("DROP TABLE app_settings");
  db.close();
  zip.file("pagewise.db", fs.readFileSync(copy));
  fs.writeFileSync(file, "after");
  await expect(restoreDataBackupZip(await zip.generateAsync({ type: "nodebuffer" }))).rejects.toThrow();
  expect(fs.readFileSync(file, "utf8")).toBe("after");
  expect(getSqlite().prepare("SELECT key FROM app_settings").all()).toBeDefined();
});
