import { expect, it, vi } from "vitest";
import fs from "node:fs";
import vm from "node:vm";

it("saves selected webpage text as a note with the configured token", async () => {
  const listener = vi.fn();
  const fetch = vi.fn().mockResolvedValue({ ok: true });
  const chrome = {
    contextMenus: { onClicked: { addListener: listener } },
    storage: { local: { get: async () => ({ pwServerUrl: "http://localhost:3210", pwClipperToken: "test" }) } },
    action: { setBadgeBackgroundColor: vi.fn(), setBadgeText: vi.fn(), setTitle: vi.fn() },
    runtime: { onInstalled: { addListener: vi.fn() } },
  };
  vm.runInNewContext(fs.readFileSync("extensions/pagewise-clipper/background.js", "utf8"), { chrome, fetch, URL });
  await listener.mock.calls[0][0]({
    menuItemId: "save-pagewise-selection", selectionText: "Selected", pageUrl: "https://example.org",
  }, { id: 1, title: "Sample" });
  const [url, request] = fetch.mock.calls[0];
  expect(url).toBe("http://localhost:3210/api/clipper");
  expect(request.headers["X-PageWise-Clipper-Token"]).toBe("test");
  expect(JSON.parse(request.body)).toMatchObject({ mode: "note", selectedText: "Selected" });
});
