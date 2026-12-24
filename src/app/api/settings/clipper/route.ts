import { withApiHandler } from "@/shared/api/route-handler";
import { clipperUpdate, getClipperSettings, updateClipperSettings } from "@/features/settings/server";

export const GET = withApiHandler(async () => Response.json(getClipperSettings()));

export const POST = withApiHandler(async (req: Request) => {
  const input = clipperUpdate.parse(await req.json());
  return Response.json(updateClipperSettings(input));
});
