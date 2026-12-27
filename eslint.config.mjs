import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const DEEP_IMPORT_PATTERNS = [
  "@/features/*/components/*",
  "@/features/*/hooks/*",
  "@/features/*/service",
  "@/features/*/prompts",
  "@/features/*/schemas",
  "@/features/*/api",
  "@/features/*/types",
];

const SERVER_ONLY_IMPORTS = [
  "@/db",
  "@/db/*",
  "fs",
  "node:fs",
  "path",
  "node:path",
  "better-sqlite3",
  "@/features/*/server",
];

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      ".next-dev/**",
      ".pagewise/**",
      "data/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      "public/pdf.worker.min.mjs",
      "public/**/*.min.mjs",
      "extensions/**",
      ".eval-results/**",
    ],
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "@next/next/no-img-element": "off",
      "max-lines": [
        "warn",
        {
          max: 450,
          skipBlankLines: true,
          skipComments: true,
        },
      ],
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: DEEP_IMPORT_PATTERNS,
              message:
                "Import from the feature's public barrel (@/features/<name> for client/shared or @/features/<name>/server for server-only) instead of deep internal paths.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/core/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [...SERVER_ONLY_IMPORTS, "@/features/*", "@/lib/*"],
              message:
                "src/core/ must stay pure and client-safe (no DB, fs, feature, or lib imports). Register implementations from src/lib/ or src/features/*/server.ts.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/features/*/index.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: SERVER_ONLY_IMPORTS,
              message:
                "Feature client barrels (index.ts) must NOT import server-only modules (@/db, fs, better-sqlite3, or */server). Export them from server.ts instead.",
            },
          ],
        },
      ],
    },
  },
];

export default eslintConfig;
