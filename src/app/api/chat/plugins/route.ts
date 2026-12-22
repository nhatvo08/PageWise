import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveExtensions } from "@/features/chat-extensions/server";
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
    const query = new URL(request.url).searchParams;
    const validated = pluginSurface.parse(surface);
    const catalog = resolveExtensions({ surface: validated, projectId: query.get("projectId"), assistantId: query.get("assistantId") });
    return NextResponse.json({ commands: [
      ...listPluginCommands(validated),
      ...catalog.commands.map(({ slug, name, description, argsSchema }) => ({ slug, name, description, argsSchema })),
      ...catalog.skills.filter(s => s.scope === "assistant" || s.uid.includes(":"))
        .map(({ slug, name, description }) => ({ slug, name, description, skill: slug })),
    ] });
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
