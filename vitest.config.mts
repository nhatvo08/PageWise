import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  // Next preserves JSX for its own compiler. Vitest needs executable modules.
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // Reuse compiled dependencies across isolated forks without sharing module state.
    env: {
      NODE_COMPILE_CACHE: process.env.NODE_COMPILE_CACHE ?? path.resolve(import.meta.dirname, "node_modules/.cache/vitest-node"),
    },
    // Each worker loads native SQLite/PDF modules, so cap parallelism to avoid
    // exhausting memory on machines with many CPU cores.
    maxWorkers: process.env.CI ? 2 : 4,
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
});
