(() => {
  if (window.__pwClipper) return;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const FB_NOISE_RE =
    /^(?:thích|phản hồi|chia sẻ|bình luận|xem thêm|ẩn|tất cả cảm xúc|viết bình luận|gửi|theo dõi|like|reply|share|comment|see more|view more|hide|all reactions|write a comment|follow|most relevant|newest|all comments|phù hợp nhất|mới nhất|tất cả bình luận|đã chỉnh sửa|edited)$/i;
  const SEE_MORE_RE = /^(?:see more|xem thêm|read more|đọc thêm|show more|hiển thị thêm)$/i;
  const EXPAND_COMMENTS_RE =
    /(?:view more comments?|view \d+ more|more replies|xem thêm bình luận|xem thêm \d+|xem phản hồi|xem tất cả \d+ phản hồi|load more comments?)/i;

  function findPostCandidate(el) {
    if (!el || el === document.body || el === document.documentElement) return null;
    return (
      el.closest('[role="article"], article, .message--post, .feed-shared-update-v2, [data-testid="tweet"]') ||
      el.closest("section, main, div")
    );
  }

  function clearPicked() {
    for (const prev of document.querySelectorAll("[data-pw-picked]")) {
      prev.removeAttribute("data-pw-picked");
      prev.style.outline = "";
    }
  }

  function showToast(msg) {
    let toast = document.getElementById("__pw_clipper_toast__");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "__pw_clipper_toast__";
      Object.assign(toast.style, {
        position: "fixed",
        bottom: "20px",
        right: "20px",
        zIndex: "2147483647",
        background: "#1e293b",
        color: "#ffffff",
        padding: "10px 14px",
        borderRadius: "10px",
        fontSize: "13px",
        fontFamily: "system-ui, sans-serif",
        boxShadow: "0 10px 30px rgba(0,0,0,0.3)",
      });
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    setTimeout(() => toast?.remove(), 3500);
  }

  function startPicker() {
    clearPicked();
    const overlay = document.createElement("div");
    Object.assign(overlay.style, {
      position: "fixed",
      pointerEvents: "none",
      zIndex: "2147483646",
      border: "2px solid #2563eb",
      background: "rgba(37, 99, 235, 0.12)",
      borderRadius: "8px",
      transition: "all 60ms ease-out",
    });
    document.body.appendChild(overlay);
    let current = null;

    const cleanup = () => {
      overlay.remove();
      document.removeEventListener("mousemove", onMove, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey, true);
    };

    const onMove = (e) => {
      const target = findPostCandidate(e.target);
      if (!target) return;
      current = target;
      const rect = target.getBoundingClientRect();
      overlay.style.top = rect.top + "px";
      overlay.style.left = rect.left + "px";
      overlay.style.width = rect.width + "px";
      overlay.style.height = rect.height + "px";
    };

    const onClick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (current) {
        current.setAttribute("data-pw-picked", "1");
        current.style.outline = "2px dashed #2563eb";
        showToast("PageWise: Post selected! Click the PageWise Clipper icon to save.");
      }
      cleanup();
    };

    const onKey = (e) => {
      if (e.key === "Escape") {
        cleanup();
        showToast("PageWise: Picker cancelled.");
      }
    };

    document.addEventListener("mousemove", onMove, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey, true);
    showToast("PageWise: Hover and click a post to select it (Esc to cancel).");
    return { started: true };
  }

  function clickButtonsMatching(root, regex, maxClicks) {
    let clicked = 0;
    const candidates = root.querySelectorAll('button, [role="button"], a');
    for (const el of candidates) {
      if (clicked >= maxClicks) break;
      const text = (el.textContent || "").trim();
      if (!text || text.length > 60) continue;
      if (regex.test(text)) {
        try {
          el.click();
          clicked++;
        } catch {
          // ignore
        }
      }
    }
    return clicked;
  }

  async function expandContent(root, expandComments, maxComments) {
    clickButtonsMatching(root, SEE_MORE_RE, 12);
    await sleep(180);
    if (!expandComments) return;

    for (let round = 0; round < 8; round++) {
      const count = root.querySelectorAll('[role="article"], article').length;
      if (count >= maxComments + 1) break;
      const clicked = clickButtonsMatching(root, EXPAND_COMMENTS_RE, 4);
      clickButtonsMatching(root, SEE_MORE_RE, 8);
      if (clicked === 0) break;
      await sleep(420);
    }
    clickButtonsMatching(root, SEE_MORE_RE, 15);
    await sleep(150);
  }

  function collectContentImages(root, scopeArticle) {
    const urls = [];
    for (const img of root.querySelectorAll("img")) {
      if (scopeArticle) {
        const owner = img.closest('[role="article"], article');
        if (owner && owner !== scopeArticle) continue;
      }
      const src =
        img.getAttribute("data-ploi") ||
        img.currentSrc ||
        img.getAttribute("src") ||
        "";
      if (!src || src.startsWith("data:image/svg")) continue;
      if (/emoji\.php|static\.xx\.fbcdn\.net\/images\/emoji|rsrc\.php\/.*emoji/i.test(src)) continue;
      if (/\/(?:p|s)(?:24|32|36|40|48|50|60|64|72)x(?:24|32|36|40|48|50|60|64|72)\//i.test(src)) continue;
      const rect = img.getBoundingClientRect();
      const w = img.naturalWidth || rect.width || Number(img.getAttribute("width") || 0);
      const h = img.naturalHeight || rect.height || Number(img.getAttribute("height") || 0);
      if ((w > 0 && w < 72) || (h > 0 && h < 72)) continue;
      if (!urls.includes(src)) urls.push(src);
    }
    return urls.slice(0, 48);
  }

  function collectFacebookVideos(node, pageUrl) {
    const videos = [];
    const seen = new Set();
    const isReel = /\/(?:reel|reels|share\/r)\b/i.test(pageUrl);
    const embedUrl = `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(pageUrl)}&show_text=false&t=0`;
    for (const vid of node.querySelectorAll("video")) {
      const owner = vid.closest('[role="article"], article');
      if (owner && owner !== node) continue;
      const src = vid.currentSrc || vid.getAttribute("src") || vid.querySelector("source[src]")?.getAttribute("src") || "";
      const poster = vid.getAttribute("poster") || undefined;
      const rect = vid.getBoundingClientRect();
      const ratio =
        rect.width > 0 && rect.height > 0 && rect.width / rect.height < 0.78
          ? "9:16"
          : isReel
            ? "9:16"
            : "16:9";
      if (src && /^https?:\/\//i.test(src) && !seen.has(src)) {
        seen.add(src);
        videos.push({
          kind: "native",
          src,
          embedUrl,
          provider: "facebook",
          poster,
          aspectRatio: ratio,
          originalUrl: pageUrl,
        });
      } else if (!seen.has(embedUrl)) {
        seen.add(embedUrl);
        videos.push({
          kind: "embed",
          embedUrl,
          provider: "facebook",
          poster,
          aspectRatio: ratio,
          originalUrl: pageUrl,
        });
      }
    }
    if (
      videos.length === 0 &&
      /\/(?:watch|reel|reels|videos|share\/[vr])\b|fb\.watch/i.test(pageUrl)
    ) {
      videos.push({
        kind: "embed",
        embedUrl,
        provider: "facebook",
        aspectRatio: isReel ? "9:16" : "16:9",
        originalUrl: pageUrl,
      });
    }
    return videos;
  }

  function extractFacebookStructured(root) {
    const isPickedArticle = root.matches?.('[role="article"], article');
    const nestedArticles = Array.from(root.querySelectorAll('[role="article"], article'));
    const articles = isPickedArticle ? [root, ...nestedArticles] : nestedArticles;
    if (articles.length === 0) return null;

    const readAuthor = (node) => {
      for (const sel of [
        'h2 a', 'h3 a', 'h4 a', 'a[role="link"] strong span', 'strong a', 'span[dir="auto"] > strong',
      ]) {
        const t = node.querySelector(sel)?.textContent?.trim() || "";
        if (t && t.length >= 2 && t.length <= 80 && !FB_NOISE_RE.test(t)) return t;
      }
      return "";
    };

    const readBody = (node) => {
      const blocks = Array.from(
        node.querySelectorAll('[data-ad-preview="message"], [data-ad-comet-preview="message"], div[dir="auto"]')
      );
      const lines = [];
      const seen = new Set();
      for (const b of blocks) {
        const ownerArticle = b.closest('[role="article"], article');
        if (ownerArticle && ownerArticle !== node) continue;
        const txt = (b.innerText || b.textContent || "")
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter((s) => s && !FB_NOISE_RE.test(s))
          .join("\n")
          .trim();
        if (!txt || txt.length < 2 || seen.has(txt)) continue;
        seen.add(txt);
        lines.push(txt);
      }
      return lines.join("\n\n");
    };

    const opNode = articles[0];
    const opAuthor = readAuthor(opNode);
    const opText = readBody(opNode);
    const opMedia = collectContentImages(opNode, opNode);
    const opVideos = collectFacebookVideos(opNode, location.href);
    const items = [];
    if (opText || opMedia.length > 0 || opVideos.length > 0) {
      items.push({
        id: "fb-op",
        role: "op",
        depth: 0,
        author: opAuthor || undefined,
        isOp: true,
        text: opText,
        mediaUrls: opMedia.length > 0 ? opMedia : undefined,
        videos: opVideos.length > 0 ? opVideos : undefined,
      });
    }

    for (let i = 1; i < articles.length && items.length < 150; i++) {
      const node = articles[i];
      const author = readAuthor(node);
      const text = readBody(node);
      const media = collectContentImages(node, node);
      if (!text && media.length === 0) continue;
      if (text && text === opText) continue;
      const aria = (node.getAttribute("aria-label") || "").toLowerCase();
      const isReply = /reply|phản hồi|trả lời/.test(aria);
      const isOp = Boolean(opAuthor && author && author.toLowerCase() === opAuthor.toLowerCase());
      items.push({
        id: `fb-c-${i}`,
        role: isReply ? "reply" : "comment",
        depth: isReply ? 1 : 0,
        author: author || undefined,
        authorBadge: isOp ? "OP" : undefined,
        isOp,
        text,
        mediaUrls: media.length > 0 ? media : undefined,
      });
    }

    if (items.length === 0) return null;
    const groupHeading = document.querySelector("h1")?.textContent?.trim() || "";
    const groupName =
      groupHeading && groupHeading.length <= 120 && !/^facebook$/i.test(groupHeading)
        ? groupHeading
        : undefined;
    const firstSnippet = (opText || "").replace(/\s+/g, " ").slice(0, 85);
    return {
      kind: opVideos.length > 0 && !opText && items.length === 1 ? "media" : "social",
      platform: "facebook",
      title: opAuthor ? `${opAuthor}: ${firstSnippet || "Facebook Post"}` : firstSnippet || document.title,
      author: opAuthor || undefined,
      siteName: groupName ? `Facebook · ${groupName}` : "Facebook",
      groupName,
      coverImage: opVideos[0]?.poster || opMedia[0],
      stats: { comments: Math.max(0, items.length - 1) },
      items,
    };
  }

  function extractXStructured(root) {
    const tweets = Array.from(root.querySelectorAll('article[data-testid="tweet"]'));
    if (tweets.length === 0) return null;
    let opAuthor = "";
    const items = [];
    for (let i = 0; i < tweets.length && items.length < 120; i++) {
      const tw = tweets[i];
      const text = tw.querySelector('[data-testid="tweetText"]')?.innerText?.trim() || "";
      const media = Array.from(tw.querySelectorAll('img[src*="pbs.twimg.com/media"]'))
        .map((img) => img.currentSrc || img.src)
        .filter(Boolean);
      if (!text && media.length === 0) continue;
      const author = tw.querySelector('[data-testid="User-Name"] span')?.textContent?.trim() || "";
      if (i === 0 && author) opAuthor = author;
      const isOp = i === 0 || (Boolean(opAuthor) && author === opAuthor);
      items.push({
        id: `x-${i + 1}`,
        role: i === 0 ? "op" : isOp ? "comment" : "reply",
        depth: i === 0 || isOp ? 0 : 1,
        author: author || undefined,
        authorBadge: isOp && i > 0 ? "OP" : undefined,
        isOp,
        timestamp: tw.querySelector("time")?.getAttribute("datetime") || undefined,
        text,
        mediaUrls: media.length > 0 ? media : undefined,
      });
    }
    if (items.length === 0) return null;
    return {
      kind: "social",
      platform: "x",
      title: opAuthor ? `${opAuthor}: ${(items[0].text || "").slice(0, 80)}` : document.title,
      author: opAuthor || undefined,
      siteName: "X (Twitter)",
      coverImage: items[0].mediaUrls?.[0],
      stats: { comments: Math.max(0, items.length - 1) },
      items,
    };
  }

  async function fetchImageAsDataUrl(url) {
    if (url.startsWith("data:image/")) return url;
    try {
      const res = await fetch(url, { credentials: "include" });
      if (!res.ok) return null;
      const blob = await res.blob();
      if (!blob.type.startsWith("image/") || blob.type.includes("svg") || blob.size > 2.8 * 1024 * 1024) {
        return null;
      }
      return await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }

  async function capturePage(opts = {}) {
    const expandComments = Boolean(opts.expandComments);
    const archiveImages = opts.archiveImages !== false;
    const maxComments = Math.max(10, Math.min(200, Number(opts.maxComments) || 100));

    const picked = document.querySelector("[data-pw-picked='1']");
    const root = picked || document.body;
    await expandContent(root, expandComments, maxComments);

    const host = location.hostname.toLowerCase();
    let structured = null;
    if (/(^|\.)(facebook\.com|fb\.com)$/.test(host)) {
      structured = extractFacebookStructured(root);
    } else if (/(^|\.)(x\.com|twitter\.com)$/.test(host)) {
      structured = extractXStructured(root);
    }

    const imageUrls = structured
      ? Array.from(new Set(structured.items.flatMap((i) => i.mediaUrls || []))).slice(0, 40)
      : collectContentImages(root).slice(0, 24);

    const assets = [];
    let totalChars = 0;
    if (archiveImages && imageUrls.length > 0) {
      for (const u of imageUrls) {
        if (totalChars > 14_000_000) break;
        const dataUrl = await fetchImageAsDataUrl(u);
        if (dataUrl && dataUrl.length < 3_500_000) {
          assets.push({ originalUrl: u, dataUrl });
          totalChars += dataUrl.length;
        }
      }
    }

    const html = picked
      ? `<!doctype html><html><head><title>${document.title}</title></head><body>${picked.outerHTML.slice(0, 3_000_000)}</body></html>`
      : document.documentElement?.outerHTML?.slice(0, 3_500_000) || "";

    return {
      selection: (window.getSelection()?.toString() || "").trim(),
      hasPicked: Boolean(picked),
      structured,
      html,
      assets,
    };
  }

  window.__pwClipper = {
    startPicker,
    clearPicked,
    hasPicked: () => Boolean(document.querySelector("[data-pw-picked='1']")),
    capturePage,
  };
})();
