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

export function buildFrameBridge(kind: "artifact" | "sandbox", id: string): string {
  const safeId = JSON.stringify(id).replace(/</g, "\\u003c");
  const artifact = kind === "artifact";
  const fields = artifact
    ? `__pwArtifactEvent:true,__pwArtifactError:level==="error",artifactId:${safeId}`
    : `__pwSandboxPreviewEvent:true,sessionId:${safeId}`;
  return `<script>(function(){
var send=function(level,msg){try{parent.postMessage({${fields},level:level,message:String(msg||"").slice(0,${artifact ? 600 : 800}),ts:Date.now()},"*");}catch(e){}};
window.addEventListener("error",function(e){send("error",e.message||"${artifact ? "Script error" : "Runtime script error"}");});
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
