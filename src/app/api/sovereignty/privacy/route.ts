import { withApiHandler } from "@/shared/api/route-handler";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import {
  privacyPatchSchema,
  updateEntityPrivacyOrProvenance,
} from "@/features/sovereignty/server";

const MAX_SOVEREIGNTY_JSON_BYTES = 64 * 1024;

export const PATCH = withApiHandler(async (req: Request) => {
  const buf = await readRequestBodyWithLimit(req, MAX_SOVEREIGNTY_JSON_BYTES);
  const body = JSON.parse(buf.toString("utf8")) as unknown;
  const input = privacyPatchSchema.parse(body);
  return Response.json(updateEntityPrivacyOrProvenance(input));
});
