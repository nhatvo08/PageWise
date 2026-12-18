import fs from "node:fs";
import path from "node:path";

// Next 15 may miss glob exclusions on Windows. Never package a developer's
// local accounts, SQLite files, uploads or encryption keys with a function.
export function verifyTraces() {
  const roots = [path.resolve("data")];
  if (process.env.PAGEWISE_DATA_DIR) roots.push(path.resolve(process.env.PAGEWISE_DATA_DIR));
  const build = path.resolve(".next");
  const standalone = path.join(build, "standalone");
  const targets = [build, path.join(build, "server")];
  let count = 0;
  for (const folder of targets) {
    for (const rel of fs.readdirSync(folder, { recursive: folder !== build, encoding: "utf8" })) {
      if (!rel.endsWith(".nft.json")) continue;
      const filename = path.join(folder, rel);
      const trace = JSON.parse(fs.readFileSync(filename, "utf8"));
      const files = trace.files.filter(entry => {
        const full = path.resolve(path.dirname(filename), entry);
        return !roots.some(root => full === root || full.startsWith(root + path.sep));
      });
      if (files.length !== trace.files.length) {
        count += trace.files.length - files.length;
        fs.writeFileSync(filename, JSON.stringify({ ...trace, files }));
      }
    }
  }
  if (count) console.log("Removed local data references from Next.js traces");
  if (process.env.PAGEWISE_STANDALONE === "1" && fs.existsSync(path.join(standalone, "data"))) {
    throw new Error("Unsafe standalone build contains a local data directory");
  }
  const route = path.join(build, "server/app/api/documents/route.js.nft.json");
  const files = JSON.parse(fs.readFileSync(route, "utf8")).files.map(f => f.replaceAll("\\", "/"));
  if (!files.some(f => f.endsWith("/drizzle/meta/_journal.json")) ||
      !files.some(f => f.includes("/better-sqlite3/") && f.endsWith(".node"))) {
    throw new Error("Missing SQLite runtime or migration journal in production trace");
  }
}
