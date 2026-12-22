import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import Database from "better-sqlite3";

const email = process.argv[2]?.trim().toLowerCase();
if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) {
  throw new Error("Usage: node scripts/bootstrap-admin.mjs owner@example.org");
}
const file = join(process.env.PAGEWISE_DATA_DIR || "data", "accounts.db");
if (process.env.PAGEWISE_DATABASE_URL || !existsSync(file)) {
  throw new Error("Start the SQLite installation and wait for /api/health first.");
}
const db = new Database(file, { fileMustExist: true });
const now = Date.now();
const code = randomBytes(24).toString("hex");
try {
  db.transaction(() => {
    if (db.prepare("SELECT 1 FROM pw_users WHERE role = 'admin' AND status = 'active'").get()) {
      throw new Error("An admin already exists. Use the account management panel.");
    }
    if (db.prepare("SELECT 1 FROM pw_users WHERE email = ?").get(email)) {
      throw new Error("Email already registered. Choose a new admin address.");
    }
    db.prepare("UPDATE pw_invites SET revoked_at = ? WHERE role = 'admin' AND revoked_at IS NULL").run(now);
    db.prepare(`INSERT INTO pw_invites
      (id, code_digest, email, role, max_uses, uses, expires, created_at)
      VALUES (?, ?, ?, 'admin', 1, 0, ?, ?)`)
      .run(randomUUID(), createHash("sha256").update(code).digest("hex"), email, now + 1800000, now);
  }).immediate();
  console.log("One-time admin code (30 min). Enter manually at /register.\n" + code);
} finally {
  db.close();
}
