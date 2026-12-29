import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resetDbForTests } from "@/db";

export async function isolated<T>(work: (dir: string) => Promise<T>): Promise<T> {
  const prev = process.env.PAGEWISE_DATA_DIR;
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-eval-"));
  process.env.PAGEWISE_DATA_DIR = directory;
  resetDbForTests();
  try {
    return await work(directory);
  } finally {
    resetDbForTests();
    if (prev === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = prev;
    fs.rmSync(directory, { recursive: true, force: true, maxRetries: 3 });
  }
}
