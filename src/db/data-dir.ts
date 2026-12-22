import path from "node:path";

export function getDataDir() {
  return path.resolve(process.env.PAGEWISE_DATA_DIR?.trim() || "data");
}
