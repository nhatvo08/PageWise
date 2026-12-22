export class WebPageAccessError extends Error {}

function asText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function structuredArticle(document: Document) {
  let body = "", title = "", author = "";
  for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(script.textContent || "");
      const entries = Array.isArray(data) ? data : [data];
      for (const entry of entries) {
        const graph = entry?.["@graph"];
        for (const item of [entry, entry?.mainEntity, ...(Array.isArray(graph) ? graph : [])]) {
          const text = asText(item?.articleBody);
          if (text.length <= body.length || String(item?.isAccessibleForFree) === "false") continue;
          body = text;
          title = asText(item.headline) || asText(item.name);
          const authors = Array.isArray(item.author) ? item.author : [item.author];
          author = authors.map((a: unknown) => asText(a) ||
            asText((a as { name?: unknown } | null)?.name)).filter(Boolean).join(", ");
        }
      }
    } catch {
      // One malformed provider must not hide the visible page or other articles.
    }
  }
  return { body, title, author };
}

function webLink(raw: string, base: string) {
  try {
    const url = new URL(raw, base);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch {
    return "";
  }
}

// Some sites send the public post as hydration data and render an empty shell.
// Read only known article fields. Never execute JavaScript or dump application state.
function embeddedPost(document: Document) {
  const data = document.getElementById("__NEXT_DATA__")?.textContent;
  if (!data) return null;
  try {
    const props = JSON.parse(data)?.props?.pageProps;
    const post = props?.article || props?.post;
    if (!post || String(post.isAccessibleForFree) === "false" || post.isPremium) return null;
    const html = asText(post.bodyHtml) || asText(post.contentHtml) || asText(post.content?.rendered);
    const text = asText(post.articleBody) || asText(post.body) || asText(post.content);
    if (!html && !text) return null;
    const article = document.createElement("article");
    if (html) article.innerHTML = html;
    else article.textContent = text;
    return { article, title: asText(post.title), author: asText(post.author?.name) };
  } catch {
    return null;
  }
}

function prepareImages(document: Document, base: string) {
  for (const img of document.querySelectorAll("img")) {
    const lazy = ["data-src", "data-original", "data-lazy-src", "data-original-src"]
      .map((key) => img.getAttribute(key)?.trim()).find(Boolean);
    const sources = img.getAttribute("data-srcset") || img.getAttribute("srcset")
      || img.closest("picture")?.querySelector("source[srcset]")?.getAttribute("srcset");
    const candidates = sources?.split(",").map((part) => {
      const [url, size] = part.trim().split(/\s+/);
      return { url, weight: parseFloat(size) || 1 };
    }).sort((a, b) => b.weight - a.weight);
    const src = lazy || candidates?.[0]?.url || img.getAttribute("src") || "";
    if (!src) continue;
    const resolved = webLink(src, base);
    if (resolved) img.setAttribute("src", resolved);
    img.removeAttribute("srcset");
  }
}

export function prepareWebPage(document: Document, sourceUrl: string) {
  const base = webLink(document.querySelector("base[href]")?.getAttribute("href") || "", sourceUrl) || sourceUrl;
  const structured = structuredArticle(document);
  const embedded = embeddedPost(document);
  const meta = (selector: string) => document.querySelector(selector)?.getAttribute("content")?.trim();
  const title = meta('meta[property="og:title"]') || meta('meta[name="twitter:title"]')
    || structured.title || document.querySelector("title")?.textContent?.trim();
  const author = meta('meta[name="author"]') || structured.author ||
    document.querySelector('[rel="author"], [itemprop="author"], .byline')?.textContent?.trim();
  const password = document.querySelector('input[type="password"]');
  const noScript = document.querySelector("noscript")?.innerHTML || "";
  for (const noise of document.querySelectorAll(
    'script, style, noscript, template, nav, [role="navigation"], [role="dialog"], [hidden], ' +
    'iframe, form, button, .cookie-banner, #cookie-banner, .advertisement, .social-share, ' +
    'body > footer, body > aside, body > header:not(:has(h1)), [role="complementary"], ' +
    '.article-footer, .layout__right-sidebar, .breadcrumbs, [aria-label="Breadcrumb"], ' +
    '#nd-toc, .mw-editsection, .mw-jump-link, .navbox, .mw-empty-elt, .noprint'
  )) noise.remove();

  const main = document.querySelector('main, [role="main"]');
  const articles = document.querySelectorAll("article");
  const wiki = document.querySelector(".mw-body #mw-content-text .mw-parser-output");
  let primary = wiki || main || (articles.length === 1 ? articles[0] : null);
  if (wiki && !wiki.querySelector("h1")) {
    const heading = document.querySelector("#firstHeading");
    if (heading) wiki.prepend(heading.cloneNode(true));
  }
  if (!primary && articles.length > 1) primary = document.body;
  primary ??= document.querySelector('[itemprop="articleBody"], .entry-content, .post-content');
  const visible = (primary || document.body)?.textContent?.trim() || "";
  const empty = !visible || /^(loading|đang tải|please wait)[\s.…!]*$/i.test(visible)
    || visible === primary?.querySelector("h1")?.textContent?.trim();
  if (password && visible.length < 300 && !primary?.querySelector("p")) {
    throw new WebPageAccessError("Sign-in required");
  }
  if (structured.body && (empty || (visible.length < 300 && structured.body.length > visible.length * 1.5))) {
    // JSON-LD is plain text. Never treat embedded markup as executable HTML.
    primary = document.createElement("article");
    for (const line of structured.body.split(/\r?\n+/)) {
      const p = document.createElement("p");
      p.textContent = line;
      primary.append(p);
    }
  } else if (empty && embedded) {
    primary = embedded.article;
    document.body?.append(primary);
  } else if (empty && noScript && !/enable javascript|bật javascript/i.test(noScript)) {
    primary = document.createElement("article");
    primary.innerHTML = noScript;
    document.body?.append(primary);
  }
  prepareImages(document, base);
  return {
    primary, base,
    author: author || (empty && embedded?.author) || "",
    title: (empty && embedded?.title) || title || (primary || document).querySelector("h1")?.textContent?.trim(),
  };
}
