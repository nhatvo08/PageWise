import crypto from "crypto";
import fs from "fs";
import path from "path";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;
const MIN_SECRET_LENGTH = 32;

function getDataDir(): string {
  return process.env.PAGEWISE_DATA_DIR || path.join(process.cwd(), "data");
}

let cachedKey: Buffer | null = null;
let cachedKeyFingerprint: string | null = null;

function getEncryptionKey(): Buffer {
  const dataDir = getDataDir();
  const envSecret = process.env.PAGEWISE_SECRET || "";
  if (envSecret && envSecret.trim().length < MIN_SECRET_LENGTH) {
    throw new Error(
      `PAGEWISE_SECRET must be at least ${MIN_SECRET_LENGTH} characters long`
    );
  }
  const fingerprint = `${dataDir}::${envSecret}`;
  if (cachedKey && cachedKeyFingerprint === fingerprint) {
    return cachedKey;
  }

  let secret = envSecret;
  if (!secret) {
    fs.mkdirSync(dataDir, { recursive: true });
    const secretFile = path.join(dataDir, ".secret");
    if (fs.existsSync(secretFile)) {
      secret = fs.readFileSync(secretFile, "utf8").trim();
      if (secret.length < MIN_SECRET_LENGTH) {
        throw new Error(
          "Encryption secret file (.secret) is empty or too short. Restore a valid secret or delete it and re-enter your API keys."
        );
      }
    } else {
      const generated = crypto.randomBytes(32).toString("hex");
      try {
        const fd = fs.openSync(secretFile, "wx", 0o600);
        try {
          fs.writeFileSync(fd, generated, "utf8");
        } finally {
          fs.closeSync(fd);
        }
        secret = generated;
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === "EEXIST") {
          secret = fs.readFileSync(secretFile, "utf8").trim();
          if (secret.length < MIN_SECRET_LENGTH) {
            throw new Error(
              "Encryption secret file (.secret) is empty or too short. Restore a valid secret or delete it and re-enter your API keys."
            );
          }
        } else {
          throw err;
        }
      }
    }
  }

  cachedKey = crypto.createHash("sha256").update(secret).digest();
  cachedKeyFingerprint = fingerprint;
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
  cachedKeyFingerprint = null;
}
