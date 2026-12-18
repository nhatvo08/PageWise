import { defineConfig } from "drizzle-kit";
import path from "node:path";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema/index.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.PAGEWISE_DATA_DIR
      ? path.join(process.env.PAGEWISE_DATA_DIR, "pagewise.db")
      : "./data/pagewise.db",
  },
});
