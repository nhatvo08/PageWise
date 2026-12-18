import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Each worker loads native SQLite/PDF modules, so cap parallelism to avoid
    // exhausting memory on machines with many CPU cores.
    maxWorkers: process.env.CI ? 2 : 4,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
