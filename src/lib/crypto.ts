import crypto from "crypto";
import fs from "fs";
import path from "path";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

function getDataDir(): string {
  return process.env.PAGEWISE_DATA_DIR || path.join(process.cwd(), "data");
}

let cachedKey: Buffer | null = null;
let cachedKeyDir: string | null = null;

function getEncryptionKey(): Buffer {
  const dataDir = getDataDir();
  if (cachedKey && cachedKeyDir === dataDir) {
    return cachedKey;
  }

  let secret = process.env.PAGEWISE_SECRET;
  if (!secret) {
    fs.mkdirSync(dataDir, { recursive: true });
    const secretFile = path.join(dataDir, ".secret");
    if (fs.existsSync(secretFile)) {
      secret = fs.readFileSync(secretFile, "utf8").trim();
    } else {
      secret = crypto.randomBytes(32).toString("hex");
      fs.writeFileSync(secretFile, secret, { mode: 0o600 });
    }
  }

  cachedKey = crypto.createHash("sha256").update(secret).digest();
  cachedKeyDir = dataDir;
  return cachedKey;
}

export function encryptSecret(plaintext: string): string {
  if (!plaintext) return "";
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSecret(ciphertext: string): string {
  if (!ciphertext) return "";
  const parts = ciphertext.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted payload format");
  }
  const [ivB64, tagB64, dataB64] = parts;
  const key = getEncryptionKey();
  const iv = Buffer.from(ivB64, "base64");
  const tag = Buffer.from(tagB64, "base64");
  const data = Buffer.from(dataB64, "base64");
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString("utf8");
}

export function maskApiKey(key: string): string {
  if (!key) return "";
  if (key.length <= 8) return "••••••••";
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

export function resetCryptoCacheForTests(): void {
  cachedKey = null;
  cachedKeyDir = null;
}
