const DEFAULT_SERVER = "http://localhost:3000";

let activeMode = "article";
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

function setMode(mode) {
  activeMode = mode;
  modeArticleBtn.classList.toggle("active", mode === "article");
  modeNoteBtn.classList.toggle("active", mode === "note");
  clipBtn.textContent =
    mode === "article" ? "Clip Article to PageWise" : "Save Selection to Vault Note";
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
    currentPageUrl = tab.url || "";
    titleEl.value = tab.title || "";
    const host = new URL(currentPageUrl).hostname;
    const hint = document.getElementById("sourceHint");
    if (/(^|\.)(youtube\.com|youtu\.be)$/.test(host)) {
      hint.textContent = "YouTube lecture · Clip Article with an empty selection to import the transcript.";
      tagsEl.value = "youtube";
    } else if (/(^|\.)arxiv\.org$/.test(host)) {
      hint.textContent = "arXiv paper · Clip Article from the abstract page or save a selection to your notes.";
      tagsEl.value = "arxiv, research";
    }
    hint.hidden = !hint.textContent;

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => ({
        selection: (window.getSelection()?.toString() || "").trim(),
        html: document.documentElement?.outerHTML?.slice(0, 3_000_000) || "",
      }),
    });

    if (result?.selection) {
      selectionEl.value = result.selection;
    }
    if (result?.html) {
      capturedHtml = result.html;
    }
  } catch {
    // Restricted browser pages (chrome://, etc.) cannot be scripted
  }
}

async function saveSettings() {
  const server = new URL((serverUrlEl.value || DEFAULT_SERVER).trim());
  if (!["https:", "http:"].includes(server.protocol) || server.username || server.password ||
      server.pathname !== "/" || server.search || server.hash) throw new Error("Enter a server origin only");
  if (!["localhost", "127.0.0.1"].includes(server.hostname) || server.protocol === "https:") {
    const granted = await chrome.permissions.request({ origins: [server.protocol + "//" + server.hostname + "/*"] });
    if (!granted) throw new Error("PageWise server permission required");
  }
  await chrome.storage.local.set({
    pwServerUrl: server.origin, pwLastFolder: folderEl.value.trim(), pwClipperToken: clipperTokenEl.value.trim(),
  });
  return server.origin;
}

document.getElementById("saveSettings").addEventListener("click", async () => {
  try { await saveSettings(); showStatus(true, "Settings saved"); }
  catch (error) { showStatus(false, error.message); }
});

clipBtn.addEventListener("click", async () => {
  let baseUrl;
  try { baseUrl = await saveSettings(); }
  catch (error) { showStatus(false, error.message); return; }
  clipBtn.disabled = true;
  statusBox.className = "status hidden";

  try {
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
      html: activeMode === "article" ? capturedHtml : undefined,
      selectedText: selectionEl.value.trim().slice(0, 100_000),
      noteComment: commentEl.value.trim().slice(0, 20_000),
      folder: folderEl.value.trim().slice(0, 120),
      tags,
    };

    const headers = { "Content-Type": "application/json" };
    const token = clipperTokenEl.value.trim();
    if (token) headers["X-PageWise-Clipper-Token"] = token;
    const res = await fetch(`${baseUrl}/api/clipper`, {
      method: "POST", redirect: "error",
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
    showStatus(true, "Saved to PageWise!", openUrl, "Open in PageWise →");
  } catch (err) {
    showStatus(
      false,
      `Clip failed: ${err instanceof Error ? err.message : String(err)}. Make sure PageWise is running at ${baseUrl}.`
    );
  } finally {
    clipBtn.disabled = false;
  }
});

void initPopup();
