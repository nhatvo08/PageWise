import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { accountQuery } from "@/db/accounts";
import type { Account, Credentials } from "./schemas";

export const cookieName = "pw_session";
export const lifetime = 7 * 86400;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

function derive(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}

async function allowAttempt(key: string, maximum: number, now: number) {
  const row = await accountQuery<{ hits: number }>(
    `INSERT INTO pw_attempts (bucket, hits, expires) VALUES ($1, 1, $2)
     ON CONFLICT (bucket) DO UPDATE SET
       hits = CASE WHEN pw_attempts.expires <= $3 THEN 1 ELSE pw_attempts.hits + 1 END,
       expires = CASE WHEN pw_attempts.expires <= $3 THEN $2 ELSE pw_attempts.expires END
     RETURNING hits`, [digest(key), now + 900_000, now]);
  return row && row.hits <= maximum;
}

export async function authenticate(input: Credentials, source: string) {
  const { action, email, password } = input;
  const now = Date.now();
  if (!(await allowAttempt("source:" + source, 60, now)) ||
      !(await allowAttempt(action + ":" + email, 10, now))) {
    return { error: "limited", status: 429 } as const;
  }
  await accountQuery("DELETE FROM pw_attempts WHERE expires <= $1", [now]);
  await accountQuery("DELETE FROM pw_sessions WHERE expires <= $1", [now]);
  let user: Account | undefined;
  if (action === "register") {
    if (process.env.PAGEWISE_REGISTRATION === "closed") {
      return { error: "closed", status: 403 } as const;
    }
    const salt = randomBytes(16).toString("hex");
    const key = await derive(password, salt);
    user = await accountQuery<Account>(
      `INSERT INTO pw_users (id, email, password) VALUES ($1,$2,$3)
       ON CONFLICT (email) DO NOTHING RETURNING id, email`,
      [randomUUID(), email, "scrypt-v1:" + salt + ":" + key.toString("hex")]);
    if (!user) return { error: "unavailable", status: 409 } as const;
  } else {
    const row = await accountQuery<Account & { password: string }>(
      "SELECT id, email, password FROM pw_users WHERE email = $1", [email]);
    const [, salt, hash] = row?.password.split(":") ?? [];
    const key = await derive(password, salt || randomBytes(16).toString("hex"));
    if (!row || !hash || !timingSafeEqual(key, Buffer.from(hash, "hex"))) {
      return { error: "invalid", status: 401 } as const;
    }
    user = { id: row.id, email: row.email };
  }

  const token = randomBytes(32).toString("hex");
  await accountQuery("INSERT INTO pw_sessions (digest, owner, expires) VALUES ($1,$2,$3)",
    [digest(token), user.id, Date.now() + lifetime * 1000]);
  return { user, token } as const;
}

export async function resolveAccount(token?: string) {
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return undefined;
  return accountQuery<Account>(
    `SELECT u.id, u.email FROM pw_users u JOIN pw_sessions s ON u.id = s.owner
     WHERE s.digest = $1 AND s.expires > $2`, [digest(token), Date.now()]);
}

export async function currentAccount() {
  return resolveAccount((await cookies()).get(cookieName)?.value);
}

export async function revoke(token?: string) {
  if (token) await accountQuery("DELETE FROM pw_sessions WHERE digest = $1", [digest(token)]);
}
