import assert from "node:assert/strict";

// Run on the new-chat view with the offline provider from smoke-notes-chat.
export async function smokeChatLayout(page) {
  const viewport = page.viewportSize();
  const header = page.locator("header").filter({ has: page.locator('[title="Artifacts"]') });
  const settings = page.getByRole("dialog", { name: /Cài đặt Chat AI|AI Chat Settings/ });
  const studio = settings.locator('section[aria-label="Extension Studio"]');
  const verifyMenu = async (menu) => {
    await menu.waitFor();
    const box = await menu.boundingBox();
    const bar = await header.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= page.viewportSize().width);
    assert.ok(box.y >= bar.y + bar.height - 2 && box.y + box.height <= page.viewportSize().height);
    assert.ok(await menu.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });
  };
  try {
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 650 });
      await header.getByText("gpt-4o-mini", { exact: true }).click();
      await verifyMenu(header.locator("div.absolute"));
      const tools = page.locator('button[title*="Web, Code"]').first();
      await tools.click();
      const panel = tools.locator("..").locator("div.absolute");
      await panel.getByText(/Parameters & System Prompt|Tham số & System Prompt/).click();
      await verifyMenu(panel);

      await header.getByRole("button", { name: /Tùy chỉnh Chat AI|AI Chat Preferences/ }).click();
      await settings.getByRole("button", { name: "Extension Studio" }).click();
      await studio.getByRole("button", { name: /Plugin/ }).first().click();
      const upload = studio.getByRole("button", { name: /\.pagewise\.json/ });
      await upload.scrollIntoViewIfNeeded();
      const buttons = await upload.locator("..").getByRole("button").all();
      assert.equal(buttons.length, 3);
      const boxes = await Promise.all(buttons.map(button => button.boundingBox()));
      const bounds = await studio.boundingBox();
      for (const [index, box] of boxes.entries()) {
        assert.ok(box.x >= bounds.x && box.x + box.width <= bounds.x + bounds.width + 1);
        for (const other of boxes.slice(0, index)) {
          assert.ok(box.x >= other.x + other.width || box.y >= other.y + other.height);
        }
      }
      if (width === 320) {
        const [chooser] = await Promise.all([page.waitForEvent("filechooser"), upload.click()]);
        await chooser.setFiles({ name: "invalid.pagewise.json", mimeType: "application/json", buffer: Buffer.from("{}") });
        await studio.getByRole("alert").waitFor();
        assert.equal(await chooser.element().inputValue(), "");
        const plugin = {
          schemaVersion: 2, id: "layout-test", name: "Layout test", version: "1.0.0",
          commands: [{ slug: "example", name: "Example", promptTemplate: "{{input}}" }],
        };
        await chooser.element().setInputFiles({
          name: "layout.pagewise.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(plugin)),
        });
        await studio.locator('input[value="Layout test"]').waitFor();
        assert.equal(await studio.getByRole("alert").count(), 0);
      }
      await page.keyboard.press("Escape");
      await settings.waitFor({ state: "hidden" });
    }
  } finally {
    await page.setViewportSize(viewport);
  }
  console.log("Chat menus and plugin actions fit mobile and desktop layouts.");
}
