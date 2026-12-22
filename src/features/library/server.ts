import { z } from "zod";
import { pool, cloudEnabled } from "@/db/accounts";
import { workspaceScope } from "@/db/data-dir";
import { ApiError } from "@/shared/api/route-handler";

export { importLibraryUrl } from "./import-url";
export { speechRequestSchema } from "./speech-schemas";
export { importMedia, runSpeechStep } from "./import-video";
export { importMediaSchema, importUrlSchema } from "./schemas";

const maxFile = 50 * 1024 ** 2;
const maxPart = 3 * 1024 ** 2;
const idSchema = z.string().uuid();

export async function appendPart(owner: string, form: FormData) {
  const upload = idSchema.parse(form.get("upload"));
  const offset = z.coerce.number().int().min(0).max(maxFile).parse(form.get("offset"));
  const part = form.get("part");
  if (!(part instanceof File) || !part.size || part.size > maxPart || offset + part.size > maxFile) {
    throw new ApiError(413, "Invalid file part or file exceeds 50 MB");
  }
  const db = pool();
  const now = Date.now();
  await db.query("DELETE FROM pw_uploads WHERE expires < $1", [now]);
  const args = [owner, upload, Buffer.from(await part.arrayBuffer()), now + 900000];
  // A new upload replaces this account's single incomplete transfer.
  if (!offset) {
    await db.query(
      `INSERT INTO pw_uploads (owner, upload, content, expires) VALUES ($1,$2,$3,$4)
       ON CONFLICT (owner) DO UPDATE SET upload=$2, content=$3, expires=$4`, args);
  } else {
    const result = await db.query(
      `UPDATE pw_uploads SET content=content || $3::bytea, expires=$4
       WHERE owner=$1 AND upload=$2 AND octet_length(content)=$5 AND expires >= $6`,
      [...args, offset, now]);
    if (!result.rowCount) throw new ApiError(409, "Upload expired or out of sequence");
  }
}

export async function uploadedDocument(form: FormData) {
  if (!form.has("upload") || !cloudEnabled()) return form.get("file");
  const scope = workspaceScope.getStore();
  if (!scope?.transaction) throw new ApiError(401, "Authentication required");
  const upload = idSchema.parse(form.get("upload"));
  const size = z.coerce.number().int().positive().max(maxFile).parse(form.get("size"));
  const name = z.string().min(1).max(255).parse(form.get("name"));
  const result = await scope.transaction.query(
    `DELETE FROM pw_uploads WHERE owner=$1 AND upload=$2 AND octet_length(content)=$3
     AND expires >= $4 RETURNING content`, [scope.owner, upload, size, Date.now()]);
  if (!result.rowCount) throw new ApiError(409, "Upload expired or incomplete");
  return new File([result.rows[0].content], name);
}
