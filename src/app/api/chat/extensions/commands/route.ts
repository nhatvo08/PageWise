import { extensionRoutes } from "@/features/chat-extensions/server";

import { withApiHandler } from "@/shared/api/route-handler";

const actions = extensionRoutes("commands");
export const GET = withApiHandler(actions.GET);
export const POST = withApiHandler(actions.POST);
export const PATCH = withApiHandler(actions.PATCH);
export const DELETE = withApiHandler(actions.DELETE);
