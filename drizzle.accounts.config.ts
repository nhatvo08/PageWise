import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema/accounts.ts",
  out: "./drizzle/accounts",
});
