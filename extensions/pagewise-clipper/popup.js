const DEFAULT_SERVER = "http://localhost:3000";

let activeMode = "article";
let activeTabId = null;
let currentPageUrl = "";
let capturedHtml = "";

const serverUrlEl = document.getElementById("serverUrl");
const clipperTokenEl = document.getElementById("clipperToken");
const titleEl = document.getElementById("titleInput");
const folderEl = document.getElementById("folderInput");
const tagsEl = document.getElementById("tagsInput");
const selectionEl = document.getElementById("selectionInput");
const commentEl = document.getElementById("commentInput");
const clipBtn = document.getElementById("clipBtn");
const statusBox = document.getElementById("statusBox");
const modeArticleBtn = document.getElementById("modeArticle");
const modeNoteBtn = document.getElementById("modeNote");
const platformBadgeEl = document.getElementById("platformBadge");
const smartControlsEl = document.getElementById("smartControls");
const pickPostBtn = document.getElementById("pickPostBtn");
const pickedStatusEl = document.getElementById("pickedStatus");
const expandCommentsEl = document.getElementById("expandComments");
const archiveImagesEl = document.getElementById("archiveImages");
const updateIfExistsEl = document.getElementById("updateIfExists");

function setMode(mode) {
  activeMode = mode;
  modeArticleBtn.classList.toggle("active", mode === "article");
  modeNoteBtn.classList.toggle("active", mode === "note");
  smartControlsEl.classList.toggle("hidden", mode !== "article");
  clipBtn.textContent =
    mode === "article" ? "Clip to PageWise" : "Save Selection to Vault Note";
}

modeArticleBtn.addEventListener("click", () => setMode("article"));
modeNoteBtn.addEventListener("click", () => setMode("note"));

function toSafeHttpUrl(raw) {
  if (!raw || typeof raw !== "string") return undefined;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return undefined;
    const href = parsed.toString();
    return href.length <= 2048 ? href : undefined;
  } catch {
    return undefined;
  }
}

function showStatus(ok, message, linkHref, linkLabel) {
  statusBox.className = `status ${ok ? "ok" : "err"}`;
  statusBox.textContent = "";
  statusBox.appendChild(document.createTextNode(message));
  const safeHref = toSafeHttpUrl(linkHref);
  if (safeHref && linkLabel) {
    statusBox.appendChild(document.createTextNode(" "));
    const anchor = document.createElement("a");
    anchor.href = safeHref;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.textContent = linkLabel;
    statusBox.appendChild(anchor);
  }
}

function detectPlatformUi(host) {
  const hint = document.getElementById("sourceHint");
  const setBadge = (label, bg, fg, hintText, defaultTags) => {
    platformBadgeEl.textContent = label;
    platformBadgeEl.style.background = bg;
    platformBadgeEl.style.color = fg;
    platformBadgeEl.classList.remove("hidden");
    if (hintText) {
      hint.textContent = hintText;
      hint.hidden = false;
    }
    if (defaultTags && !tagsEl.value) tagsEl.value = defaultTags;
  };

  if (/(^|\.)(facebook\.com|fb\.com)$/.test(host)) {
    setBadge(
      "Facebook", "#1877f2", "#fff",
      "Facebook detected · Use 'Pick 1 Post' on a Feed/Group, or enable Auto-expand comments & offline image archiving.",
      "facebook, social"
    );
    expandCommentsEl.checked = true;
  } else if (/(^|\.)(x\.com|twitter\.com)$/.test(host)) {
    setBadge("X / Twitter", "#111827", "#fff", "X thread detected · Captures thread posts and attached images offline.", "x, social");
  } else if (/(^|\.)linkedin\.com$/.test(host)) {
    setBadge("LinkedIn", "#0a66c2", "#fff", "LinkedIn detected · Use 'Pick 1 Post' to capture a single feed post.", "linkedin, social");
  } else if (/(^|\.)(voz\.vn|tinhte\.vn|otofun\.net)$/.test(host)) {
    setBadge("Forum", "#0284c7", "#fff", "Vietnamese forum detected · Extracts original post, quotes and replies.", "forum");
  } else if (/(^|\.)reddit\.com$/.test(host)) {
    setBadge("Reddit", "#ff4500", "#fff", "Reddit discussion · Extracts OP and nested comments.", "reddit, forum");
  } else if (/(^|\.)github\.com$/.test(host)) {
    setBadge("GitHub", "#24292f", "#fff", "GitHub page · Extracts issue/PR discussion or README docs.", "github");
  } else if (/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) {
    setBadge("YouTube", "#dc2626", "#fff", "YouTube lecture · Clip with empty selection to import transcript.", "youtube");
  } else if (/(^|\.)arxiv\.org$/.test(host)) {
    setBadge("arXiv", "#991b1b", "#fff", "arXiv paper · Clip abstract or save highlighted selection.", "arxiv, research");
  } else {
    hint.hidden = true;
  }
}

async function ensureCaptureInjected(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["content-capture.js"],
  });
}

async function initPopup() {
  try {
    const stored = await chrome.storage.local.get([
      "pwServerUrl",
      "pwLastFolder",
      "pwClipperToken",
    ]);
    serverUrlEl.value = stored.pwServerUrl || DEFAULT_SERVER;
    if (stored.pwLastFolder) folderEl.value = stored.pwLastFolder;
    if (stored.pwClipperToken) clipperTokenEl.value = stored.pwClipperToken;
  } catch {
    serverUrlEl.value = DEFAULT_SERVER;
  }

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) return;
    activeTabId = tab.id;
    currentPageUrl = tab.url || "";
    titleEl.value = tab.title || "";
    const host = new URL(currentPageUrl).hostname.toLowerCase();
    detectPlatformUi(host);

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => ({
        selection: (window.getSelection()?.toString() || "").trim(),
        hasPicked: Boolean(document.querySelector("[data-pw-picked='1']")),
        html: document.documentElement?.outerHTML?.slice(0, 3_000_000) || "",
      }),
    });

    if (result?.selection) selectionEl.value = result.selection;
    if (result?.html) capturedHtml = result.html;
    if (result?.hasPicked) pickedStatusEl.classList.remove("hidden");
  } catch {
    // Restricted browser pages (chrome://, etc.) cannot be scripted
  }
}

pickPostBtn.addEventListener("click", async () => {
  if (!activeTabId) return;
  try {
    await ensureCaptureInjected(activeTabId);
    await chrome.scripting.executeScript({
      target: { tabId: activeTabId },
      func: () => window.__pwClipper?.startPicker(),
    });
    window.close();
  } catch (err) {
    showStatus(false, `Cannot start picker on this page: ${err instanceof Error ? err.message : String(err)}`);
  }
});

async function saveSettings() {
  const server = new URL((serverUrlEl.value || DEFAULT_SERVER).trim());
  if (
    !["https:", "http:"].includes(server.protocol) ||
    server.username ||
    server.password ||
    server.pathname !== "/" ||
    server.search ||
    server.hash
  ) {
    throw new Error("Enter a server origin only");
  }
  if (!["localhost", "127.0.0.1"].includes(server.hostname) || server.protocol === "https:") {
    const granted = await chrome.permissions.request({
      origins: [server.protocol + "//" + server.hostname + "/*"],
    });
    if (!granted) throw new Error("PageWise server permission required");
  }
  await chrome.storage.local.set({
    pwServerUrl: server.origin,
    pwLastFolder: folderEl.value.trim(),
    pwClipperToken: clipperTokenEl.value.trim(),
  });
  return server.origin;
}

document.getElementById("saveSettings").addEventListener("click", async () => {
  try {
    await saveSettings();
    showStatus(true, "Settings saved");
  } catch (error) {
    showStatus(false, error.message);
  }
});

clipBtn.addEventListener("click", async () => {
  let baseUrl;
  try {
    baseUrl = await saveSettings();
  } catch (error) {
    showStatus(false, error.message);
    return;
  }
  clipBtn.disabled = true;
  statusBox.className = "status hidden";

  try {
    let structured;
    let assets = [];
    let htmlToSend = activeMode === "article" ? capturedHtml : undefined;

    if (activeMode === "article" && activeTabId && toSafeHttpUrl(currentPageUrl)) {
      clipBtn.textContent = expandCommentsEl.checked
        ? "Expanding comments & capturing images…"
        : "Capturing page & images…";
      try {
        await ensureCaptureInjected(activeTabId);
        const [{ result }] = await chrome.scripting.executeScript({
          target: { tabId: activeTabId },
          args: [{
            expandComments: expandCommentsEl.checked,
            archiveImages: archiveImagesEl.checked,
            maxComments: 100,
          }],
          func: (opts) => window.__pwClipper?.capturePage(opts),
        });
        if (result) {
          if (result.structured) structured = result.structured;
          if (Array.isArray(result.assets)) assets = result.assets;
          if (result.html) htmlToSend = result.html;
        }
      } catch {
        // Fall back to initial capturedHtml
      }
    }

    const tags = tagsEl.value
      .split(",")
      .map((t) => t.trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 20);

    const safePageUrl = toSafeHttpUrl(currentPageUrl);
    const payload = {
      mode: activeMode,
      url: safePageUrl,
      title: titleEl.value.trim().slice(0, 300),
      html: activeMode === "article" ? htmlToSend : undefined,
      structured: activeMode === "article" ? structured : undefined,
      assets: activeMode === "article" ? assets : [],
      archiveImages: archiveImagesEl.checked,
      duplicateAction: updateIfExistsEl.checked ? "update" : "create",
      selectedText: selectionEl.value.trim().slice(0, 100_000),
      noteComment: commentEl.value.trim().slice(0, 20_000),
      folder: folderEl.value.trim().slice(0, 120),
      tags,
    };

    const headers = { "Content-Type": "application/json" };
    const token = clipperTokenEl.value.trim();
    if (token) headers["X-PageWise-Clipper-Token"] = token;
    const res = await fetch(`${baseUrl}/api/clipper`, {
      method: "POST",
      redirect: "error",
      headers,
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}`);
    }

    const openPath =
      typeof data.openPath === "string" && data.openPath.startsWith("/")
        ? data.openPath
        : "/";
    const openUrl = `${baseUrl}${openPath}`;
    const label = data.updated ? "Updated in PageWise!" : "Saved to PageWise!";
    showStatus(true, label, openUrl, "Open in PageWise →");
  } catch (err) {
    showStatus(
      false,
      `Clip failed: ${err instanceof Error ? err.message : String(err)}. Make sure PageWise is running at ${baseUrl}.`
    );
  } finally {
    clipBtn.disabled = false;
    setMode(activeMode);
  }
});

void initPopup();
