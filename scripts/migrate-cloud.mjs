import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

import { databaseUrl } from "../src/db/cloud-url.mjs";

const url = new URL(databaseUrl(true));
if (url.searchParams.get("sslmode") !== "verify-full" && !["localhost", "127.0.0.1"].includes(url.hostname)) {
  throw new Error("Expected sslmode=verify-full for the migration connection");
}
const pool = new Pool({ connectionString: url.href, max: 1 });
try {
  const tables = async () => (await pool.query(
    "SELECT count(*) FROM information_schema.tables WHERE table_schema='public' AND table_name IN ('pw_users','pw_sessions','pw_attempts','pw_files','pw_uploads')"
  )).rows[0].count;
  console.log("PageWise tables before migration:", await tables());
  await migrate(drizzle(pool), { migrationsFolder: "drizzle/cloud" });
  if (Number(await tables()) !== 5) throw new Error("Incomplete PageWise schema");
  console.log("PageWise cloud migrations complete");
} finally {
  await pool.end();
}
