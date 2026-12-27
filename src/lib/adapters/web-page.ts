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

const NOISE_SELECTOR =
  'script, style, noscript, template, nav, [role="navigation"], [role="dialog"], [hidden], ' +
  'iframe, form, button, .cookie-banner, #cookie-banner, .advertisement, .social-share, ' +
  'body > footer, body > aside, body > header:not(:has(h1)), [role="complementary"], ' +
  '.article-footer, .layout__right-sidebar, .breadcrumbs, [aria-label="Breadcrumb"], ' +
  '#nd-toc, .mw-editsection, .mw-jump-link, .navbox, .mw-empty-elt, .noprint';

function extractPageMetadata(
  document: Document,
  structured: { title: string; author: string }
) {
  const meta = (selector: string) =>
    document.querySelector(selector)?.getAttribute("content")?.trim();
  const title =
    meta('meta[property="og:title"]') ||
    meta('meta[name="twitter:title"]') ||
    structured.title ||
    document.querySelector("title")?.textContent?.trim();
  const author =
    meta('meta[name="author"]') ||
    structured.author ||
    document.querySelector('[rel="author"], [itemprop="author"], .byline')?.textContent?.trim();
  return { title, author };
}

function findPrimaryContainer(document: Document): Element | null {
  const main = document.querySelector('main, [role="main"]');
  const articles = document.querySelectorAll("article");
  const wiki = document.querySelector(".mw-body #mw-content-text .mw-parser-output");
  let primary = wiki || main || (articles.length === 1 ? articles[0] : null);
  if (wiki && !wiki.querySelector("h1")) {
    const heading = document.querySelector("#firstHeading");
    if (heading) wiki.prepend(heading.cloneNode(true));
  }
  if (!primary && articles.length > 1) primary = document.body;
  return primary ?? document.querySelector('[itemprop="articleBody"], .entry-content, .post-content');
}

function isEmptyPageContent(visible: string, primary: Element | null): boolean {
  if (!visible || /^(loading|đang tải|please wait)[\s.…!]*$/i.test(visible)) {
    return true;
  }
  return visible === primary?.querySelector("h1")?.textContent?.trim();
}

function resolvePrimaryFallback(
  document: Document,
  primary: Element | null,
  ctx: {
    structured: { body: string };
    embedded: { article: Element } | null;
    noScript: string;
    visible: string;
    empty: boolean;
  }
): Element | null {
  const { structured, embedded, noScript, visible, empty } = ctx;
  const shouldUseStructured =
    structured.body &&
    (empty || (visible.length < 300 && structured.body.length > visible.length * 1.5));

  if (shouldUseStructured) {
    // JSON-LD is plain text. Never treat embedded markup as executable HTML.
    const article = document.createElement("article");
    for (const line of structured.body.split(/\r?\n+/)) {
      const p = document.createElement("p");
      p.textContent = line;
      article.append(p);
    }
    return article;
  }
  if (empty && embedded) {
    document.body?.append(embedded.article);
    return embedded.article;
  }
  if (empty && noScript && !/enable javascript|bật javascript/i.test(noScript)) {
    const article = document.createElement("article");
    article.innerHTML = noScript;
    document.body?.append(article);
    return article;
  }
  return primary;
}

export function prepareWebPage(document: Document, sourceUrl: string) {
  const base = webLink(document.querySelector("base[href]")?.getAttribute("href") || "", sourceUrl) || sourceUrl;
  const structured = structuredArticle(document);
  const embedded = embeddedPost(document);
  const { title, author } = extractPageMetadata(document, structured);
  const password = document.querySelector('input[type="password"]');
  const noScript = document.querySelector("noscript")?.innerHTML || "";

  for (const noise of document.querySelectorAll(NOISE_SELECTOR)) {
    noise.remove();
  }

  let primary = findPrimaryContainer(document);
  const visible = (primary || document.body)?.textContent?.trim() || "";
  const empty = isEmptyPageContent(visible, primary);
  if (password && visible.length < 300 && !primary?.querySelector("p")) {
    throw new WebPageAccessError("Sign-in required");
  }

  primary = resolvePrimaryFallback(document, primary, {
    structured,
    embedded,
    noScript,
    visible,
    empty,
  });
  prepareImages(document, base);

  return {
    primary,
    base,
    author: author || (empty && embedded?.author) || "",
    title: (empty && embedded?.title) || title || (primary || document).querySelector("h1")?.textContent?.trim(),
  };
}
