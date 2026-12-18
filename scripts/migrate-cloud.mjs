import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

const url = new URL(process.env.PAGEWISE_DATABASE_URL);
if (url.searchParams.get("sslmode") !== "verify-full" && !["localhost", "127.0.0.1"].includes(url.hostname)) {
  throw new Error("Expected sslmode=verify-full for the migration connection");
}
const pool = new Pool({ connectionString: url.href, max: 1 });
try {
  await migrate(drizzle(pool), { migrationsFolder: "drizzle/cloud" });
  console.log("PageWise cloud migrations complete");
} finally {
  await pool.end();
}
