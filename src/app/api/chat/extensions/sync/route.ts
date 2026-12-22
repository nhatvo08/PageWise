import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import { extensionBody, exportPlugins, importPlugins } from "@/features/chat-extensions/server";

export const POST = withApiHandler(async (req: Request) => {
  const { direction } = z.strictObject({ direction: z.enum(["import","export"]) }).parse(await extensionBody(req));
  return Response.json(direction === "import" ? importPlugins() : exportPlugins());
});
