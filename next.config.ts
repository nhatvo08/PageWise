import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { MAX_REQUEST_BODY_LIMIT } from "./src/lib/security/body-limits";

export default function nextConfig(phase: string): NextConfig {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;
  return {
    env: {
      NEXT_PUBLIC_PAGEWISE_CHUNKS: process.env.PAGEWISE_DATABASE_URL ? "1" : "0",
    },
    poweredByHeader: false,
    // Isolate dev artifacts so running `dev` never wipes the production `.next` build
    distDir: isDev ? ".next-dev" : ".next",
    outputFileTracingExcludes: {
      "/**": ["./data/**/*", "./data/.secret"],
    },
    serverExternalPackages: [
      // Let Node load ExcelJS so Webpack does not require unzipper's optional S3 client.
      "exceljs",
      "playwright-core",
      "pg",
      "better-sqlite3",
      "sqlite-vec",
      "pdfjs-dist",
      "unpdf",
      "linkedom",
      "sanitize-html",
    ],
    experimental: {
      cpus: process.env.PAGEWISE_BUILD_CPUS === "1" ? 1 : 4,
      serverActions: {
        bodySizeLimit: MAX_REQUEST_BODY_LIMIT,
      },
    },
  };
}
