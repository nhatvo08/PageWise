import { describe, it, expect, beforeEach, afterEach } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import {
  encryptSecret,
  decryptSecret,
  maskApiKey,
  resetCryptoCacheForTests,
} from "@/lib/crypto";

describe("crypto utilities", () => {
  let tmpDir: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pagewise-crypto-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    delete process.env.PAGEWISE_SECRET;
    resetCryptoCacheForTests();
  });

  afterEach(() => {
    resetCryptoCacheForTests();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("encrypts and decrypts API keys round-trip with auto-generated secret", () => {
    const key = "sk-test-secret-api-key-9876543210";
    const encrypted = encryptSecret(key);
    expect(encrypted).not.toContain(key);
    expect(encrypted.split(":")).toHaveLength(3);
    expect(decryptSecret(encrypted)).toBe(key);
  });

  it("masks API keys safely", () => {
    expect(maskApiKey("sk-1234567890abcdef")).toBe("sk-1••••cdef");
    expect(maskApiKey("short")).toBe("••••••••");
    expect(maskApiKey("")).toBe("");
  });
});
