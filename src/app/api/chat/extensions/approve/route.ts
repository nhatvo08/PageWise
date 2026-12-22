import { findActionApprovalByKind } from "@/core";
import { ensureChatPluginsRegistered } from "@/features/chat/server";
import { approvalInput, extensionBody } from "@/features/chat-extensions/server";
import { withApiHandler } from "@/shared/api/route-handler";

export const POST = withApiHandler(async (req: Request) => {
  ensureChatPluginsRegistered();
  const input = approvalInput.parse(await extensionBody(req));
  return Response.json(await findActionApprovalByKind("extension_action")!.execute(input, {}));
});
