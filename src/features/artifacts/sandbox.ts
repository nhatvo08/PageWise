import type { ArtifactKind } from "./schemas";

const TRUSTED_CDNS = [
  "https://esm.sh",
  "https://cdn.jsdelivr.net",
  "https://unpkg.com",
  "https://cdnjs.cloudflare.com",
  "https://cdn.tailwindcss.com",
  "https://fonts.googleapis.com",
  "https://fonts.gstatic.com",
].join(" ");

export function buildCspMeta(strictCsp: boolean): string {
  if (strictCsp) {
    return `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;">`;
  }
  return `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' ${TRUSTED_CDNS}; style-src 'unsafe-inline' ${TRUSTED_CDNS}; img-src data: blob: https:; font-src data: ${TRUSTED_CDNS}; connect-src ${TRUSTED_CDNS};">`;
}

export function buildConsoleBridgeScript(artifactId: string): string {
  const safeId = JSON.stringify(artifactId);
  return `<script>(function(){
var send=function(level,msg){try{parent.postMessage({__pwArtifactEvent:true,__pwArtifactError:level==="error",artifactId:${safeId},level:level,message:String(msg||"").slice(0,600),ts:Date.now()},"*");}catch(e){}};
window.addEventListener("error",function(e){send("error",e.message||"Script error");});
window.addEventListener("unhandledrejection",function(e){var r=e.reason;send("error",r&&r.message?r.message:String(r||"Unhandled rejection"));});
["log","warn","error"].forEach(function(lvl){
  var orig=console[lvl];
  console[lvl]=function(){
    var text=Array.prototype.slice.call(arguments).map(function(a){
      if(typeof a==="string")return a;
      try{return JSON.stringify(a);}catch(e){return String(a);}
    }).join(" ");
    send(lvl,text);
    if(orig)orig.apply(console,arguments);
  };
});
})();</script>`;
}

/**
 * Strips ES module imports for React and transforms `export default` into a
 * global `__PW_DEFAULT_EXPORT__` binding so Babel Standalone can execute it
 * smoothly in an isolated iframe without a bundler.
 */
function prepareReactSource(rawCode: string): string {
  let code = rawCode.trim();

  // Remove React default/named imports (we expose React & all hooks globally)
  code = code.replace(
    /^\s*import\s+[\s\S]*?from\s+["']react(?:-dom(?:\/client)?)?["'];?\s*$/gm,
    ""
  );
  // Remove CSS imports (unsupported in standalone iframe)
  code = code.replace(/^\s*import\s+["'][^"']+\.css["'];?\s*$/gm, "");

  // Rewrite `export default function Name(` -> `function Name(` + assign export
  let exportedName: string | null = null;
  code = code.replace(
    /export\s+default\s+function\s+([A-Za-z0-9_$]+)\s*\(/,
    (_m, name: string) => {
      exportedName = name;
      return `function ${name}(`;
    }
  );
  if (!exportedName) {
    code = code.replace(
      /export\s+default\s+class\s+([A-Za-z0-9_$]+)/,
      (_m, name: string) => {
        exportedName = name;
        return `class ${name}`;
      }
    );
  }
  if (!exportedName) {
    if (/export\s+default\s+/.test(code)) {
      code = code.replace(/export\s+default\s+/, "const __PW_DEFAULT_EXPORT__ = ");
      exportedName = "__PW_DEFAULT_EXPORT__";
    }
  }
  // Strip remaining `export ` keywords
  code = code.replace(/^\s*export\s+(?=(?:const|let|var|function|class)\b)/gm, "");

  // Fallback: pick the last PascalCase function/const component if no export default
  if (!exportedName) {
    const matches = [
      ...code.matchAll(/(?:function|const|class)\s+([A-Z][A-Za-z0-9_]*)\b/g),
    ];
    if (matches.length > 0) {
      exportedName = matches[matches.length - 1][1];
    }
  }

  const mountLine = exportedName
    ? `\nwindow.__PW_ROOT_COMPONENT__ = typeof ${exportedName} !== "undefined" ? ${exportedName} : null;`
    : `\nwindow.__PW_ROOT_COMPONENT__ = null;`;

  return `${code}${mountLine}`;
}

export interface BuildSandboxOptions {
  kind: ArtifactKind;
  code: string;
  artifactId: string;
  strictCsp?: boolean;
  isDark?: boolean;
}

export function buildSandboxedArtifactDoc({
  kind,
  code,
  artifactId,
  strictCsp = false,
  isDark = false,
}: BuildSandboxOptions): string {
  const csp = buildCspMeta(strictCsp);
  const bridge = buildConsoleBridgeScript(artifactId);
  const bg = isDark ? "#0f172a" : "#ffffff";
  const fg = isDark ? "#f1f5f9" : "#111827";

  if (kind === "svg") {
    return `<!doctype html><html><head><meta charset="utf-8">${csp}${bridge}<style>body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:${bg};color:${fg};font-family:system-ui,sans-serif;}svg{max-width:100%;height:auto;}</style></head><body>${code}</body></html>`;
  }

  if (kind === "react") {
    if (strictCsp) {
      return `<!doctype html><html><head><meta charset="utf-8">${csp}${bridge}<style>body{margin:0;padding:24px;font-family:system-ui,sans-serif;background:${bg};color:${fg};display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center;}.card{max-width:420px;padding:20px;border:1px solid #cbd5e1;border-radius:12px;}</style></head><body><div class="card"><h3>Strict / Offline Mode</h3><p>React/JSX live preview requires trusted CDN runtime (React + Babel). Toggle off Strict CSP in the toolbar to run this component.</p></div></body></html>`;
    }

    const prepared = prepareReactSource(code).replace(/<\/script>/gi, "<\\/script>");
    return `<!doctype html>
<html class="${isDark ? "dark" : ""}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
${csp}
${bridge}
<script src="https://cdn.tailwindcss.com"></script>
<script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"></script>
<script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>
<script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
<style>
  html,body,#root{margin:0;padding:0;min-height:100vh;}
  body{font-family:system-ui,-apple-system,sans-serif;background:${bg};color:${fg};}
</style>
</head>
<body>
<div id="root"></div>
<script type="text/babel" data-presets="react,typescript">
const {
  useState, useEffect, useMemo, useCallback, useRef, useReducer,
  useContext, createContext, Fragment, memo, forwardRef
} = React;
${prepared}
try {
  const Comp = window.__PW_ROOT_COMPONENT__;
  const rootEl = document.getElementById("root");
  if (Comp && rootEl) {
    ReactDOM.createRoot(rootEl).render(React.createElement(Comp));
  } else if (rootEl && !rootEl.innerHTML.trim()) {
    rootEl.innerHTML = '<div style="padding:20px;color:#64748b;font-size:13px;">No default React component found to render.</div>';
  }
} catch (err) {
  console.error(err && err.message ? err.message : String(err));
}
</script>
</body>
</html>`;
  }

  // Default: HTML
  if (/<html[\s>]/i.test(code)) {
    if (/<head(?:\s[^>]*)?>/i.test(code)) {
      return code.replace(/<head(?:\s[^>]*)?>/i, (m) => `${m}${csp}${bridge}`);
    }
    return code.replace(
      /<html(?:\s[^>]*)?>/i,
      (m) => `${m}<head>${csp}${bridge}</head>`
    );
  }
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${csp}${bridge}<style>body{margin:12px;font-family:system-ui,sans-serif;color:${fg};background:${bg};}</style></head><body>${code}</body></html>`;
}
