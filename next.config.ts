import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { MAX_REQUEST_BODY_LIMIT } from "./src/lib/security/body-limits";

export default function nextConfig(phase: string): NextConfig {
  const isDev = phase === PHASE_DEVELOPMENT_SERVER;
  const parsedBuildCpus = Number.parseInt(process.env.PAGEWISE_BUILD_CPUS ?? "", 10);
  const buildCpus =
    Number.isInteger(parsedBuildCpus) && parsedBuildCpus >= 1
      ? Math.min(parsedBuildCpus, 8)
      : 4;
  return {
    poweredByHeader: false,
    // Isolate dev artifacts so running `dev` never wipes the production `.next` build
    distDir: isDev ? ".next-dev" : ".next",
    webpack(config, { dev, isServer }) {
      const groups = config.optimization?.splitChunks?.cacheGroups;
      if (!dev && !isServer && groups) {
        // Share small modules that recur across routes. Let Webpack group them by
        // consumer so lazy viewers stay off unrelated pages.
        groups.sharedAppModules = {
          layer: "app-pages-browser",
          type: /^javascript\//,
          test: /[\\/](?:src|node_modules)[\\/]/,
          minChunks: 3,
          minSize: 1500,
          enforce: true,
          priority: 10,
          reuseExistingChunk: true,
        };
      }
      return config;
    },
    outputFileTracingExcludes: {
      "/**": ["./data/**/*", "./data/.secret"],
    },
    serverExternalPackages: [
      // Let Node load ExcelJS so Webpack does not require unzipper's optional S3 client.
      "exceljs",
      "playwright-core",
      "better-sqlite3",
      "sqlite-vec",
      "pdfjs-dist",
      "unpdf",
      "linkedom",
      "sanitize-html",
    ],
    experimental: {
      // Keep public feature imports while loading only the exports each route uses.
      optimizePackageImports: [
        "lucide-react",
        "@/features/settings",
        "@/features/standalone-chat",
        "@/features/chat",
        "@/features/chat-extensions",
        "@/features/notes",
        "@/features/artifacts",
        "@/features/sandbox",
        "@/features/flashcards",
        "@/features/courses",
        "@/features/library",
        "@/features/dashboard",
        "@/features/workspace",
        "@/features/mindmap",
        "@/features/quiz",
        "@/features/coach",
        "@/features/vision",
      ],
      // Keep Next's default build worker when using the client chunk hook.
      webpackBuildWorker: true,
      cpus: buildCpus,
      serverActions: {
        bodySizeLimit: MAX_REQUEST_BODY_LIMIT,
      },
    },
  };
}
