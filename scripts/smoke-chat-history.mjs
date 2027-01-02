import assert from "node:assert/strict";

// Use a synthetic history so the browser test never needs to run a model.
export async function smokeChatHistory(page, origin, sessionId) {
  const files = [
    ["html", "<p>PageWise</p>"], ["svg", "<svg></svg>"], ["csv", "a,b\n1,2"],
    ["json", "{}"], ["yaml", "x: 1"], ["xml", "<x/>"], ["js", "const n = 1;"],
    ["markdown", "# PageWise"],
  ];
  const messages = Array.from({ length: 36 }, (_, i) => [
    { id: "u" + i, role: "user", content: "Câu hỏi " + (i + 1), citations: [] },
    {
      id: "a" + i, role: "assistant", citations: [],
      content: i < files.length
        ? ["```" + files[i][0] + " artifact", files[i][1], "```"].join("\n")
        : "Một câu trả lời mẫu cho đoạn hội thoại dài. ".repeat(6),
    },
  ]).flat();
  const detail = "**/api/chat/sessions?sessionId=" + sessionId;
  let turns = 9;
  await page.route(detail, async route => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...await response.json(), messages: messages.slice(0, turns * 2) } });
  });
  await page.setViewportSize({ width: 1120, height: 780 });
  await page.goto(origin + "/chat?session=" + sessionId);
  const nav = page.getByRole("navigation", { name: /Đi tới câu hỏi|Jump to prompt/ });
  const ticks = nav.getByRole("button");
  const row = page.locator('[data-chat-prompt="u12"]');
  const strip = nav.locator(":scope > div").first();
  await ticks.nth(8).waitFor();
  const height = await strip.evaluate(el => el.clientHeight);
  assert.equal(height, await strip.evaluate(el => el.scrollHeight));
  turns = 10;
  await page.reload();
  await ticks.nth(9).and(page.locator("[aria-current]")).waitFor();
  assert.equal(await strip.evaluate(el => el.clientHeight), height);
  assert.equal(await strip.evaluate(el => el.scrollHeight), height * 10 / 9);
  await page.waitForFunction(() => document.querySelector('[data-prompt-id="u9"]')?.parentElement.scrollTop > 0);
  const promptTop = () => page.locator('[data-chat-prompt="u9"]').evaluate(el => el.getBoundingClientRect().top);
  const before = await promptTop();
  const collapsedWidth = await strip.evaluate(el => el.clientWidth);
  const tickPosition = () => ticks.last().locator("span").first().boundingBox();
  const collapsedTick = await tickPosition();
  assert.equal(await strip.evaluate(el => getComputedStyle(el).scrollbarWidth), "none");
  await strip.hover();
  await nav.getByText("Câu hỏi 2", { exact: true }).waitFor();
  await nav.getByText("Câu hỏi 10", { exact: true }).waitFor();
  assert.deepEqual(await tickPosition(), collapsedTick);
  const scrollbar = await strip.evaluate(el => {
    if (CSS.supports("selector(::-webkit-scrollbar)")) {
      return { actual: getComputedStyle(el, "::-webkit-scrollbar").width, expected: "7px" };
    }
    return { actual: getComputedStyle(el).scrollbarWidth, expected: "thin" };
  });
  assert.equal(scrollbar.actual, scrollbar.expected);
  await strip.hover({ position: { x: 140, y: height / 2 } });
  assert.ok(await strip.evaluate(el => el.clientWidth) > collapsedWidth);
  assert.equal(await strip.evaluate(el => el.clientHeight), height);
  await page.mouse.wheel(0, -120);
  await page.waitForFunction(() => document.querySelector('[data-prompt-id="u0"]')?.parentElement.scrollTop === 0);
  assert.equal(await promptTop(), before);
  await page.mouse.move(0, 0);
  await nav.getByText("Câu hỏi 1", { exact: true }).waitFor({ state: "hidden" });
  await page.waitForFunction(width => document.querySelector('[data-prompt-id="u0"]')?.parentElement.clientWidth === width, collapsedWidth);
  await strip.hover();
  await nav.getByText("Câu hỏi 1", { exact: true }).click();
  await ticks.first().and(page.locator("[aria-current]")).waitFor();
  assert.equal(await strip.evaluate(el => el.clientWidth), collapsedWidth);
  await page.mouse.move(0, 0);
  turns = 36;
  await page.reload();
  await ticks.last().waitFor();
  assert.equal(await ticks.count(), 36);
  await nav.getByRole("button", { name: /^36 ·/ }).and(page.locator('[aria-current]')).waitFor();
  await ticks.last().press("Home");
  assert.equal(await ticks.first().evaluate(el => el === document.activeElement), true);
  await ticks.first().press("ArrowDown");
  await ticks.nth(1).press("Enter");
  await nav.getByRole("button", { name: /^2 ·/ }).and(page.locator('[aria-current]')).waitFor();
  await ticks.nth(12).hover();
  await nav.getByText("Câu hỏi 13", { exact: true }).waitFor();
  await ticks.nth(12).click();
  assert.ok(await row.evaluate(el => {
    const rect = el.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom < innerHeight;
  }));
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", {
    value: { writeText: async text => { window.copiedPrompt = text; } },
  }));
  await row.getByRole("button", { name: /Sao chép câu hỏi|Copy prompt/ }).click();
  assert.equal(await page.evaluate(() => window.copiedPrompt), "Câu hỏi 13");
  await row.getByRole("button", { name: /Đánh dấu câu hỏi|Bookmark prompt/ }).click();
  await page.reload();
  await row.locator('[aria-pressed="true"]').waitFor();
  await nav.getByRole("button", { name: /^36 ·/ }).and(page.locator('[aria-current]')).waitFor();
  await nav.getByRole("button", { name: /Đã đánh dấu|Bookmarked/ }).click();
  await row.locator('[aria-pressed="true"]').click();
  await row.getByRole("button", { name: /Chỉnh sửa và rẽ nhánh|Edit and branch/ }).click();
  assert.equal(await row.locator("textarea").inputValue(), "Câu hỏi 13");
  await row.getByRole("button", { name: /Hủy|Cancel/ }).click();

  const open = page.getByRole("button", { name: "Artifacts", exact: true });
  if (await open.getAttribute("aria-expanded") === "false") await open.click();
  const bar = page.getByRole("tablist", { name: "Artifact Studio" });
  await bar.waitFor();
  assert.ok(await bar.evaluate(el => el.scrollWidth > el.clientWidth));
  const tabs = bar.getByRole("tab");
  await tabs.first().press("End");
  await tabs.last().and(page.locator('[aria-selected="true"]')).waitFor();
  assert.ok(await bar.evaluate(el => el.scrollLeft > 0));
  await page.unroute(detail);
  console.log("Long chat navigation, bookmarks, prompt editing and overflowing Artifact tabs passed.");
}
