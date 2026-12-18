import os from "node:os";
import path from "node:path";

/**
 * Resolves the writable directory that holds the SQLite database, encryption
 * secret, and uploaded assets.
 *
 * - `PAGEWISE_DATA_DIR` always wins (local, Docker, self-hosted).
 * - On Vercel the project directory is read-only, so fall back to the only
 *   writable location: the instance-local `/tmp` directory (ephemeral).
 * - Everywhere else keep the historical `./data` location.
 */
export function getDataDir(): string {
  const configured = process.env.PAGEWISE_DATA_DIR?.trim();
  if (configured) return configured;
  if (process.env.VERCEL) {
    return path.join(os.tmpdir(), "pagewise");
  }
  return path.join(process.cwd(), "data");
}
