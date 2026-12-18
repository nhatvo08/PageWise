import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const src = path.join(
  rootDir,
  "node_modules",
  "pdfjs-dist",
  "build",
  "pdf.worker.min.mjs"
);
const publicDir = path.join(rootDir, "public");
const dest = path.join(publicDir, "pdf.worker.min.mjs");

if (!fs.existsSync(src)) {
  process.exit(0);
}

fs.mkdirSync(publicDir, { recursive: true });
fs.copyFileSync(src, dest);
