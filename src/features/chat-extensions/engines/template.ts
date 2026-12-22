export function select(data: unknown, path: string): unknown {
  const keys = path.replace(/^\$\.?/, "").replace(/\[(\d+|\*)\]/g, ".$1").split(".").filter(Boolean);
  if (keys.length > 64) throw new Error("Path too deep");
  function walk(value: unknown, index: number): unknown {
    if (index === keys.length) return value;
    const key = keys[index];
    if (key === "*" && Array.isArray(value)) return value.map(v => walk(v, index + 1));
    if (!value || typeof value !== "object" || !Object.hasOwn(value, key)) throw new Error("Unknown path: " + path);
    return walk((value as Record<string,unknown>)[key], index + 1);
  }
  return walk(data,0);
}
export function render(template: string, data: unknown, secret?: (key: string) => string) {
  return template.replace(/\{\{\s*([\w.[\]-]+)\s*\}\}/g, (_, path: string) => {
    if (path.startsWith("secret.")) {
      if (!secret) throw new Error("Secrets require an HTTP request");
      return secret(path.slice(7));
    }
    const value = select(data, path);
    return typeof value === "string" ? value : JSON.stringify(value);
  });
}
export function substitute(value: unknown, data: unknown): unknown {
  if (typeof value === "string") {
    const token = value.match(/^\{\{\s*([\w.[\]-]+)\s*\}\}$/);
    return token ? select(data, token[1]) : render(value, data);
  }
  if (Array.isArray(value)) return value.map(v => substitute(v, data));
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([k,v]) => [k, substitute(v, data)]));
  return value;
}
