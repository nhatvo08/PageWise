import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    ignores: [
      "node_modules/**",
      ".next/**",
      ".next-dev/**",
      "data/**",
      "out/**",
      "build/**",
      "next-env.d.ts",
      "public/pdf.worker.min.mjs",
      "public/**/*.min.mjs",
      "extensions/**",
    ],
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@/features/*/components/*",
                "@/features/*/hooks/*",
                "@/features/*/service",
                "@/features/*/prompts",
                "@/features/*/schemas",
                "@/features/*/api",
                "@/features/*/types",
              ],
              message:
                "Import from the feature's public barrel (@/features/<name> for client/shared or @/features/<name>/server for server-only) instead of deep internal paths.",
            },
          ],
        },
      ],
    },
  },
];

export default eslintConfig;
