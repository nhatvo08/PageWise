/**
 * Single source of truth for maximum HTTP request body size across Next.js
 * Server Actions (`next.config.ts`) and API middleware (`src/middleware.ts`).
 *
 * 64 MB accommodates large PDF/EPUB/PPTX document uploads and Vault ZIP imports
 * while protecting the Node.js process from unbounded request payloads.
 */
export const MAX_REQUEST_BODY_MB = 64;
export const MAX_REQUEST_BODY_BYTES = MAX_REQUEST_BODY_MB * 1024 * 1024;
export const MAX_REQUEST_BODY_LIMIT = `${MAX_REQUEST_BODY_MB}mb` as const;
