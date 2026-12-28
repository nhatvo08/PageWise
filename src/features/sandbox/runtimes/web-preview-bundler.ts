const TRUSTED_CDNS = [
  "https://esm.sh",
  "https://cdn.jsdelivr.net",
  "https://unpkg.com",
  "https://cdnjs.cloudflare.com",
  "https://cdn.tailwindcss.com",
  "https://fonts.googleapis.com",
  "https://fonts.gstatic.com",
].join(" ");

export function buildPreviewCspMeta(strictOffline: boolean): string {
  if (strictOffline) {
    return `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:;">`;
  }
  return `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' ${TRUSTED_CDNS}; style-src 'unsafe-inline' ${TRUSTED_CDNS}; img-src data: blob: https:; font-src data: ${TRUSTED_CDNS}; connect-src ${TRUSTED_CDNS};">`;
}

export function buildPreviewBridgeScript(sessionId: string): string {
  const safeId = JSON.stringify(sessionId);
  return `<script>(function(){
var send=function(level,msg){try{parent.postMessage({__pwSandboxPreviewEvent:true,sessionId:${safeId},level:level,message:String(msg||"").slice(0,800),ts:Date.now()},"*");}catch(e){}};
window.addEventListener("error",function(e){send("error",e.message||"Runtime script error");});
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

function resolveRelativePath(fromFile: string, spec: string): string {
  const baseDir = fromFile.includes("/") ? fromFile.slice(0, fromFile.lastIndexOf("/")) : "";
  const combined = `${baseDir ? `${baseDir}/` : ""}${spec}`.replace(/\\/g, "/");
  const out: string[] = [];
  for (const seg of combined.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") out.pop();
    else out.push(seg);
  }
  return out.join("/");
}

function findWorkspaceFile(
  files: Record<string, string>,
  fromFile: string,
  spec: string
): string | null {
  const target = resolveRelativePath(fromFile, spec);
  const candidates = [
    target,
    `${target}.tsx`,
    `${target}.jsx`,
    `${target}.ts`,
    `${target}.js`,
    `${target}.css`,
    `${target}/index.tsx`,
    `${target}/index.jsx`,
    `${target}/index.js`,
  ];
  for (const c of candidates) {
    if (Object.prototype.hasOwnProperty.call(files, c)) return c;
  }
  return null;
}

function bundleReactWorkspace(
  entryFile: string,
  files: Record<string, string>
): { code: string; cssChunks: string[] } {
  const visited = new Set<string>();
  const orderedModules: string[] = [];
  const cssChunks: string[] = [];

  const processFile = (filePath: string, isEntry: boolean): string => {
    const raw = files[filePath] ?? "";
    let code = raw.trim();

    // Remove React imports (hooks & React are injected globally)
    code = code.replace(
      /^\s*import\s+[\s\S]*?from\s+["']react(?:-dom(?:\/client)?)?["'];?\s*$/gm,
      ""
    );

    // Collect relative CSS imports
    code = code.replace(
      /^\s*import\s+["'](\.[^"']+\.css)["'];?\s*$/gm,
      (_m, spec: string) => {
        const cssPath = findWorkspaceFile(files, filePath, spec);
        if (cssPath && !visited.has(cssPath)) {
          visited.add(cssPath);
          cssChunks.push(`/* ${cssPath} */\n${files[cssPath] ?? ""}`);
        }
        return "";
      }
    );

    // Inline relative JS/TS/JSX/TSX imports in topological order
    code = code.replace(
      /^\s*import\s+([^;\n]+?)\s+from\s+["'](\.[^"']+)["'];?\s*$/gm,
      (_m, _clause: string, spec: string) => {
        const dep = findWorkspaceFile(files, filePath, spec);
        if (dep && !visited.has(dep)) {
          visited.add(dep);
          const depCode = processFile(dep, false);
          orderedModules.push(`// --- ${dep} ---\n${depCode}`);
        }
        return "";
      }
    );

    let exportedName: string | null = null;
    if (isEntry) {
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
      if (!exportedName && /export\s+default\s+/.test(code)) {
        code = code.replace(/export\s+default\s+/, "const __PW_DEFAULT_EXPORT__ = ");
        exportedName = "__PW_DEFAULT_EXPORT__";
      }
    } else {
      code = code.replace(/export\s+default\s+/g, "");
    }

    code = code.replace(/^\s*export\s+(?=(?:const|let|var|function|class|interface|type)\b)/gm, "");

    if (isEntry) {
      if (!exportedName) {
        const matches = [...code.matchAll(/(?:function|const|class)\s+([A-Z][A-Za-z0-9_]*)\b/g)];
        if (matches.length > 0) exportedName = matches[matches.length - 1][1];
      }
      const mount = exportedName
        ? `\nwindow.__PW_ROOT_COMPONENT__ = typeof ${exportedName} !== "undefined" ? ${exportedName} : null;`
        : `\nwindow.__PW_ROOT_COMPONENT__ = null;`;
      return `${code}${mount}`;
    }
    return code;
  };

  visited.add(entryFile);
  const entryCompiled = processFile(entryFile, true);
  return {
    code: [...orderedModules, `// --- ${entryFile} ---\n${entryCompiled}`].join("\n\n"),
    cssChunks,
  };
}

export interface BuildMultiFilePreviewOptions {
  sessionId: string;
  entryFile: string;
  files: Record<string, string>;
  strictOffline?: boolean;
  isDark?: boolean;
}

export function buildMultiFilePreviewDoc({
  sessionId,
  entryFile,
  files,
  strictOffline = false,
  isDark = false,
}: BuildMultiFilePreviewOptions): string {
  const csp = buildPreviewCspMeta(strictOffline);
  const bridge = buildPreviewBridgeScript(sessionId);
  const bg = isDark ? "#0f172a" : "#ffffff";
  const fg = isDark ? "#f1f5f9" : "#111827";
  const ext = entryFile.split(".").pop()?.toLowerCase() ?? "html";
  const entryContent = files[entryFile] ?? "";

  if (ext === "svg") {
    return `<!doctype html><html><head><meta charset="utf-8">${csp}${bridge}<style>body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:${bg};color:${fg};}svg{max-width:100%;height:auto;}</style></head><body>${entryContent}</body></html>`;
  }

  if (ext === "tsx" || ext === "jsx") {
    if (strictOffline) {
      return `<!doctype html><html><head><meta charset="utf-8">${csp}${bridge}<style>body{margin:0;padding:24px;font-family:system-ui,sans-serif;background:${bg};color:${fg};display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center;}.card{max-width:420px;padding:20px;border:1px solid #cbd5e1;border-radius:12px;}</style></head><body><div class="card"><h3>Strict Offline Mode</h3><p>React/TSX preview requires trusted CDN runtime (React + Babel). Disable Strict Offline in the Sandbox toolbar to run React apps, or preview a pure HTML/CSS/JS entry file.</p></div></body></html>`;
    }

    const { code, cssChunks } = bundleReactWorkspace(entryFile, files);
    const safeCode = code.replace(/<\/script>/gi, "<\\/script>");
    const extraCss = cssChunks.join("\n").replace(/<\/style>/gi, "<\\/style>");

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
${extraCss}
</style>
</head>
<body>
<div id="root"></div>
<script type="text/babel" data-presets="react,typescript">
const {
  useState, useEffect, useMemo, useCallback, useRef, useReducer,
  useContext, createContext, Fragment, memo, forwardRef
} = React;
${safeCode}
try {
  const Comp = window.__PW_ROOT_COMPONENT__;
  const rootEl = document.getElementById("root");
  if (Comp && rootEl) {
    ReactDOM.createRoot(rootEl).render(React.createElement(Comp));
  } else if (rootEl && !rootEl.innerHTML.trim()) {
    rootEl.innerHTML = '<div style="padding:20px;color:#64748b;font-size:13px;">Export a default React component in ${entryFile} to render.</div>';
  }
} catch (err) {
  console.error(err && err.message ? err.message : String(err));
}
</script>
</body>
</html>`;
  }

  // HTML entry: inline relative <link rel="stylesheet" href="..."> and <script src="...">
  let html = entryContent;
  html = html.replace(
    /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'](\.?\/?[^"']+\.css)["'][^>]*\/?>/gi,
    (match, href: string) => {
      if (/^https?:\/\//i.test(href)) return match;
      const cssPath = findWorkspaceFile(files, entryFile, href);
      if (!cssPath) return match;
      return `<style>/* ${cssPath} */\n${(files[cssPath] ?? "").replace(/<\/style>/gi, "<\\/style>")}</style>`;
    }
  );
  html = html.replace(
    /<script\b([^>]*)src=["'](\.?\/?[^"']+\.(?:js|mjs))["']([^>]*)><\/script>/gi,
    (match, _pre: string, src: string) => {
      if (/^https?:\/\//i.test(src)) return match;
      const jsPath = findWorkspaceFile(files, entryFile, src);
      if (!jsPath) return match;
      return `<script>/* ${jsPath} */\n${(files[jsPath] ?? "").replace(/<\/script>/gi, "<\\/script>")}</script>`;
    }
  );

  if (/<html[\s>]/i.test(html)) {
    if (/<head(?:\s[^>]*)?>/i.test(html)) {
      return html.replace(/<head(?:\s[^>]*)?>/i, (m) => `${m}${csp}${bridge}`);
    }
    return html.replace(/<html(?:\s[^>]*)?>/i, (m) => `${m}<head>${csp}${bridge}</head>`);
  }
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${csp}${bridge}<style>body{margin:12px;font-family:system-ui,sans-serif;background:${bg};color:${fg};}</style></head><body>${html}</body></html>`;
}
