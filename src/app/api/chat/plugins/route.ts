import { NextResponse } from "next/server";
import { z } from "zod";
import { withApiHandler } from "@/shared/api/route-handler";
import { readRequestBodyWithLimit } from "@/lib/security/request-body";
import {
  chatPluginId, chatPluginManifest, installChatPlugin, listChatPlugins, listPluginCommands,
  MAX_PLUGIN_BYTES, pluginSurface, removeChatPlugin, updateChatPlugin,
} from "@/features/chat/server";

async function readPayload(request: Request) {
  const bytes = await readRequestBodyWithLimit(request, MAX_PLUGIN_BYTES + 1024);
  return JSON.parse(bytes.toString("utf8"));
}

export const GET = withApiHandler((request: Request) => {
  const surface = new URL(request.url).searchParams.get("surface");
  if (surface !== null) {
    return NextResponse.json({ commands: listPluginCommands(pluginSurface.parse(surface)) });
  }
  return NextResponse.json({ plugins: listChatPlugins() });
});

export const POST = withApiHandler(async (request: Request) => {
  installChatPlugin(chatPluginManifest.parse(await readPayload(request)));
  return NextResponse.json({ ok: true }, { status: 201 });
});

const patchSchema = z.union([
  z.strictObject({ id: chatPluginId, enabled: z.boolean() }),
  z.strictObject({ id: chatPluginId, manifest: chatPluginManifest }),
]);

export const PATCH = withApiHandler(async (request: Request) => {
  const patch = patchSchema.parse(await readPayload(request));
  updateChatPlugin(patch.id, patch);
  return NextResponse.json({ ok: true });
});

export const DELETE = withApiHandler((request: Request) => {
  removeChatPlugin(chatPluginId.parse(new URL(request.url).searchParams.get("id")));
  return NextResponse.json({ ok: true });
});
