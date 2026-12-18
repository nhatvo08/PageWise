import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

export default function nextConfig(phase: string): NextConfig {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;
  // Enable `standalone` output in Docker/CI (Linux) or when explicitly requested.
  // Local runs use standard `next start` directly, avoiding Windows pnpm symlink EPERM errors
  // and skipping expensive standalone trace copying on every rebuild.
  const useStandalone = process.env.PAGEWISE_STANDALONE === "1";

  return {
    // Isolate dev artifacts so running `dev` never wipes the production `.next` build
    distDir: isDev ? ".next-dev" : ".next",
    ...(useStandalone ? { output: "standalone" as const } : {}),
    outputFileTracingExcludes: {
      "*": [
        "**/data/pagewise.db*",
        "**/data/uploads/**/*",
        "**/data/note-assets/**/*",
        "**/data/course-audio/**/*",
        "**/data/.secret",
      ],
    },
    outputFileTracingIncludes: {
      "/api/**": ["./drizzle/**/*", "./node_modules/sqlite-vec-*/**/*"],
      "/reader/**": ["./drizzle/**/*", "./node_modules/sqlite-vec-*/**/*"],
      "/courses": ["./drizzle/**/*", "./node_modules/sqlite-vec-*/**/*"],
      "/courses/**": ["./drizzle/**/*", "./node_modules/sqlite-vec-*/**/*"],
      "/notes": ["./drizzle/**/*", "./node_modules/sqlite-vec-*/**/*"],
      "/flashcards": ["./drizzle/**/*", "./node_modules/sqlite-vec-*/**/*"],
      "/flashcards/**": ["./drizzle/**/*", "./node_modules/sqlite-vec-*/**/*"],
      "/settings": ["./drizzle/**/*", "./node_modules/sqlite-vec-*/**/*"],
      "/": ["./drizzle/**/*", "./node_modules/sqlite-vec-*/**/*"],
    },
    serverExternalPackages: [
      "better-sqlite3",
      "sqlite-vec",
      "pdfjs-dist",
      "unpdf",
      "linkedom",
      "sanitize-html",
    ],
    experimental: {
      cpus: 4,
      serverActions: {
        bodySizeLimit: "100mb",
      },
    },
  };
}
