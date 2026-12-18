// Only use the managed integration on Vercel. Local DATABASE_URL may belong to another app.
export function databaseUrl(migration = false) {
  if (process.env.PAGEWISE_DATABASE_URL) return process.env.PAGEWISE_DATABASE_URL;
  if (!process.env.VERCEL || !process.env.NEON_PROJECT_ID) return undefined;
  const raw = migration ? process.env.DATABASE_URL_UNPOOLED : process.env.DATABASE_URL;
  if (!raw) return undefined;
  const url = new URL(raw);
  if (!["postgres:", "postgresql:"].includes(url.protocol) || !url.hostname.endsWith(".neon.tech")) {
    throw new Error("Expected a Neon PostgreSQL endpoint");
  }
  url.searchParams.set("sslmode", "verify-full");
  return url.href;
}
