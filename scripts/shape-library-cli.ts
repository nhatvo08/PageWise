import path from "node:path";
import {
  compileAllLibsToDir,
  compileSvgDirectoryToPack,
  exportCompiledPackToMxLibraryFile,
  validateCompiledDir,
} from "../src/lib/shape-library/node-compiler";
import fs from "node:fs";

function printHelp() {
  console.log(`PageWise Shape Library CLI

Usage:
  npx tsx scripts/shape-library-cli.ts compile [libsDir=libs] [outDir=assets/shape-packs]
  npx tsx scripts/shape-library-cli.ts validate [outDir=assets/shape-packs]
  npx tsx scripts/shape-library-cli.ts export-mxlibrary <packIdOrJsonPath> <out.xml> [compiledDir=assets/shape-packs]
  npx tsx scripts/shape-library-cli.ts pack-svg-dir <svgDir> <packId> <packName> <out.shape-pack.json>
`);
}

const [, , cmd, ...args] = process.argv;

if (!cmd || cmd === "--help" || cmd === "-h") {
  printHelp();
  process.exit(0);
}

if (cmd === "compile") {
  const libsDir = args[0] || "libs";
  const outDir = args[1] || "assets/shape-packs";
  const start = Date.now();
  const res = compileAllLibsToDir(libsDir, outDir);
  const elapsed = ((Date.now() - start) / 1000).toFixed(2);
  console.log(
    `Compiled ${res.compiledCount} packs (${res.catalog.totalShapes} shapes) into ${path.resolve(outDir)} in ${elapsed}s`
  );
  console.log(`Total gzipped size: ${(res.totalGzipBytes / (1024 * 1024)).toFixed(2)} MB`);
  if (res.failedFiles.length > 0) {
    console.warn(`Skipped/Failed (${res.failedFiles.length}):`);
    for (const f of res.failedFiles) {
      console.warn(`  - ${f.file}: ${f.reason}`);
    }
  }
  process.exit(0);
}

if (cmd === "validate") {
  const outDir = args[0] || "assets/shape-packs";
  const res = validateCompiledDir(outDir);
  if (!res.ok) {
    console.error(`Validation failed (${res.errors.length} errors):`);
    for (const e of res.errors) console.error(`  - ${e}`);
    process.exit(1);
  }
  console.log(`Validated ${res.checked} compiled shape packs in ${path.resolve(outDir)} — OK`);
  process.exit(0);
}

if (cmd === "export-mxlibrary") {
  const [packSource, outXml, compiledDir] = args;
  if (!packSource || !outXml) {
    printHelp();
    process.exit(1);
  }
  const res = exportCompiledPackToMxLibraryFile(packSource, outXml, compiledDir || "assets/shape-packs");
  console.log(`Exported ${res.shapes} shapes to draw.io <mxlibrary>: ${res.outPath}`);
  process.exit(0);
}

if (cmd === "pack-svg-dir") {
  const [svgDir, packId, packName, outJson] = args;
  if (!svgDir || !packId || !packName || !outJson) {
    printHelp();
    process.exit(1);
  }
  const pack = compileSvgDirectoryToPack({
    dirPath: svgDir,
    packId,
    name: packName,
    labelVi: packName,
    labelEn: packName,
    group: "custom",
  });
  if (!pack) {
    console.error("No valid SVG files found in directory.");
    process.exit(1);
  }
  fs.mkdirSync(path.dirname(path.resolve(outJson)), { recursive: true });
  fs.writeFileSync(outJson, JSON.stringify(pack, null, 2), "utf8");
  console.log(`Packed ${pack.shapes.length} SVGs into ${path.resolve(outJson)}`);
  process.exit(0);
}

console.error(`Unknown command: ${cmd}`);
printHelp();
process.exit(1);
