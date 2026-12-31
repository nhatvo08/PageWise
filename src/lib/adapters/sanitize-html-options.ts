import type sanitizeHtml from "sanitize-html";

export function createDocumentSanitizeOptions(opts?: {
  allowSection?: boolean;
  extraTags?: string[];
  extraAttributes?: Record<string, string[]>;
}): sanitizeHtml.IOptions {
  return {
    allowedTags: [
      "h1", "h2", "h3", "h4", "h5", "h6",
      "p", "br", "hr", "blockquote", "pre", "code",
      "ul", "ol", "li", "strong", "b", "em", "i", "u", "s", "sub", "sup",
      "table", "thead", "tbody", "tr", "th", "td",
      "a", "img", "figure", "figcaption", "span", "div",
      ...(opts?.allowSection === false ? [] : ["section"]),
      ...(opts?.extraTags ?? []),
    ],
    allowedAttributes: {
      a: ["href", "title"],
      img: ["src", "alt", "title"],
      th: ["colspan", "rowspan"],
      td: ["colspan", "rowspan"],
      ...(opts?.extraAttributes ?? {}),
    },
    allowedClasses: {
      code: ["mermaid", /^language-[a-z0-9_+-]+$/i],
      pre: ["mermaid", /^language-[a-z0-9_+-]+$/i],
      div: ["mermaid"],
      mark: ["pw-hashtag"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: {
      img: ["http", "https", "data"],
    },
    transformTags: {
      img: (tagName, attribs) => {
        if (attribs.src && /^data:image\/svg\+xml/i.test(attribs.src.trim())) {
          const rest = { ...attribs };
          delete rest.src;
          return { tagName, attribs: rest };
        }
        return { tagName, attribs };
      },
    },
  };
}
