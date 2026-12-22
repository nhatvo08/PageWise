export function databaseUrl(migration = false) {
  if (migration && process.env.PAGEWISE_MIGRATION_URL) return process.env.PAGEWISE_MIGRATION_URL;
  return process.env.PAGEWISE_DATABASE_URL || undefined;
}
