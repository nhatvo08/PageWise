import { withApiHandler } from "@/shared/api/route-handler";
import { collection, extensionBody, itemPayload, saveItem, savePreferences, studioData } from "@/features/chat-extensions/server";

export const GET = withApiHandler((req: Request) => Response.json(studioData(req)));
export const POST = withApiHandler(async (req: Request) => {
  const { key, spec, enabled } = itemPayload.extend({ key: collection }).parse(await extensionBody(req));
  return Response.json(saveItem(key, spec, enabled));
});
export const PATCH = withApiHandler(async (req: Request) => Response.json(savePreferences(await extensionBody(req))));
