import { describe, expect, it } from "vitest";
import { buildWorkspaceAgentTools } from "@/features/standalone-chat/server";

describe("standalone chat workspace write tools", () => {
  it("emits __pwActionCard so the stream runner renders an approval card", async () => {
    const tools = buildWorkspaceAgentTools({ locale: "en" });
    const exec = tools.propose_create_note?.execute as (
      args: { title: string; contentMarkdown: string },
      opts: never
    ) => Promise<Record<string, unknown>>;
    const out = await exec({ title: "T", contentMarkdown: "body" }, {} as never);
    expect(out.__pwActionCard).toMatchObject({
      kind: "create_note",
      title: "T",
      contentMarkdown: "body",
    });
  });
});
