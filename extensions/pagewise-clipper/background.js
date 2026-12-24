const menuId = "save-pagewise-selection";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: menuId, title: chrome.i18n.getUILanguage().startsWith("vi")
      ? "Lưu đoạn bôi đen vào PageWise" : "Save selection to PageWise",
    contexts: ["selection"], documentUrlPatterns: ["https://*/*", "http://*/*"],
  });
});

async function saveSelection(info, tab) {
  if (info.menuItemId !== menuId || !info.selectionText?.trim()) return;
  const tabId = tab?.id;
  async function badge(text, title, color) {
    await chrome.action.setBadgeBackgroundColor({ tabId, color });
    await chrome.action.setBadgeText({ tabId, text });
    await chrome.action.setTitle({ tabId, title });
  }
  try {
    const { pwServerUrl, pwClipperToken } = await chrome.storage.local.get(["pwServerUrl", "pwClipperToken"]);
    const url = new URL(pwServerUrl || "http://localhost:3000");
    if (!["http:", "https:"].includes(url.protocol)) throw new Error("Invalid PageWise URL");
    const headers = { "Content-Type": "application/json" };
    if (pwClipperToken) headers["X-PageWise-Clipper-Token"] = pwClipperToken;
    const response = await fetch(url.origin + "/api/clipper", {
      method: "POST", headers, redirect: "error",
      body: JSON.stringify({
        mode: "note", selectedText: info.selectionText.trim().slice(0, 100000),
        title: (tab?.title || "Web Clip").slice(0, 300), url: info.pageUrl,
      }),
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    await badge("✓", "Saved to PageWise", "#15803d");
  } catch (error) {
    await badge("!", "Check PageWise URL and token · " + error.message, "#b91c1c");
  }
}

chrome.contextMenus.onClicked.addListener(saveSelection);
