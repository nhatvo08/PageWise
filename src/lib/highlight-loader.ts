import type { HLJSApi } from "highlight.js";

let cachedHljs: HLJSApi | null = null;
let loadingPromise: Promise<HLJSApi> | null = null;

export function getCachedHighlightJs(): HLJSApi | null {
  return cachedHljs;
}

export async function loadHighlightJs(): Promise<HLJSApi> {
  if (cachedHljs) return cachedHljs;
  if (!loadingPromise) {
    loadingPromise = Promise.all([
      import("highlight.js/lib/common"),
      import("highlight.js/lib/languages/dockerfile"),
    ]).then(([commonMod, dockerMod]) => {
      const hljs = commonMod.default;
      const dockerfile = dockerMod.default;
      if (!hljs.getLanguage("dockerfile")) {
        hljs.registerLanguage("dockerfile", dockerfile);
      }
      if (!hljs.getLanguage("docker")) {
        hljs.registerLanguage("docker", dockerfile);
      }
      cachedHljs = hljs;
      return hljs;
    });
  }
  return loadingPromise;
}

function runHighlight(hljs: HLJSApi, code: string, language?: string): string {
  if (!code) return "";
  try {
    if (language && hljs.getLanguage(language)) {
      return hljs.highlight(code, { language, ignoreIllegals: true }).value;
    }
    if (!language || language === "text" || language === "plaintext") {
      return "";
    }
    return hljs.highlightAuto(code).value;
  } catch {
    return "";
  }
}

export function highlightCodeSync(code: string, language?: string): string | null {
  if (!cachedHljs) return null;
  return runHighlight(cachedHljs, code, language);
}

export async function highlightCodeAsync(
  code: string,
  language?: string
): Promise<string> {
  if (!code) return "";
  if (!language || language === "text" || language === "plaintext") {
    return "";
  }
  const hljs = await loadHighlightJs();
  return runHighlight(hljs, code, language);
}
