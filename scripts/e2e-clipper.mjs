// Run after npm run build with a browser supporting unpacked MV3 extensions.
import assert from "node:assert/strict";
import path from "node:path";
import { chromium } from "playwright-core";
import { withSmokeServer } from "./smoke-server.mjs";

const extension = path.resolve("extensions/pagewise-clipper");
const context = await chromium.launchPersistentContext("", {
  ...(process.env.CHROMIUM_EXECUTABLE_PATH
    ? { executablePath: process.env.CHROMIUM_EXECUTABLE_PATH }
    : { channel: process.platform === "win32" ? "msedge" : "chromium" }),
  headless: true,
  args: ["--disable-extensions-except=" + extension, "--load-extension=" + extension],
});
try {
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker", { timeout: 15000 });
  assert.match(worker.url(), /^chrome-extension:/);
  console.log("Loaded unpacked Clipper MV3");
  await withSmokeServer(async origin => {
    const popup = await context.newPage();
    await popup.goto(new URL("popup.html", worker.url()).href);
    await popup.waitForFunction(() => document.querySelector("#serverUrl").value);
    await popup.locator("summary").click();
    await popup.fill("#serverUrl", origin);
    await popup.fill("#clipperToken", "local-smoke");
    await popup.click("#saveSettings");
    await popup.getByText("Settings saved").waitFor({ timeout: 5000 });
    await popup.close();
    const page = await context.newPage();
    await page.goto(origin + "/library");
    const selectionText = await page.evaluate(() => {
      const p = document.createElement("p");
      p.textContent = "PageWise browser selection";
      document.body.appendChild(p);
      const range = document.createRange();
      range.selectNodeContents(p);
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
      return window.getSelection().toString();
    });
    // Chromium does not expose the native menu to Playwright. Invoke its registered handler.
    await worker.evaluate(async ({ selectionText, origin }) => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      await globalThis.saveSelection({ menuItemId: "save-pagewise-selection", selectionText,
        pageUrl: origin + "/library" }, tab);
    }, { selectionText, origin });
    const { notes } = await (await fetch(origin + "/api/notes")).json();
    assert.ok(notes.some(n => n.content.includes(selectionText)));
    console.log("Clipper popup and menu handler saved the selected passage");
  });
} finally {
  await context.close();
}
