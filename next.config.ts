import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingIncludes: {
    "/api/**": ["./drizzle/**/*"],
    "/reader/**": ["./drizzle/**/*"],
    "/notes": ["./drizzle/**/*"],
    "/flashcards": ["./drizzle/**/*"],
    "/settings": ["./drizzle/**/*"],
    "/": ["./drizzle/**/*"],
  },
  serverExternalPackages: [
    "better-sqlite3",
    "pdfjs-dist",
    "unpdf",
    "linkedom",
    "sanitize-html",
  ],
  experimental: {
    serverActions: {
      bodySizeLimit: "100mb",
    },
  },
};

export default nextConfig;
