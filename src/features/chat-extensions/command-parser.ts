import type { CustomCommandSpec, InputSchema } from "./schemas";
import { buildInputSchema } from "./engines/schema-builder";
import { render } from "./engines/template";

export function tokens(line: string) {
  const list: string[] = [];
  let word = "", quote = "";
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === "\\" && quote && i + 1 < line.length) {
      const next = line[++i];
      word += next === "n" ? "\n" : next === "t" ? "\t" : next === "r" ? "\r" : next;
    } else if (quote) {
      if (char === quote) quote = "";
      else word += char;
    } else if ((char === '"' || char === "'") && (!word || word.endsWith("="))) quote = char;
    else if (/\s/.test(char)) { if (word) list.push(word); word = ""; }
    else word += char;
  }
  if (quote) throw new Error("Unclosed quote");
  if (word) list.push(word);
  return list;
}

export function convertArgument(text: string, f: InputSchema["properties"][string]) {
  if (f.type === "string") return text;
  if (f.type === "number" || f.type === "integer") return text.trim() ? Number(text) : NaN;
  return JSON.parse(text);
}
export function parseTypedCommand(line: string, commands: CustomCommandSpec[]) {
  const [head] = line.trim().split(/\s+/);
  const command = commands.find(c => "/" + c.slug === head.toLowerCase());
  if (!command) return null;
  const { properties } = command.argsSchema;
  const values: Record<string, unknown> = Object.create(null);
  const rest: string[] = [];
  const parts = tokens(line.trim().slice(head.length));
  for (let i = 0; i < parts.length; i++) {
    const match = /^--([\w-]+)(?:=([\s\S]*))?$/.exec(parts[i]);
    if (!match) { rest.push(parts[i]); continue; }
    const key = match[1];
    if (!Object.hasOwn(properties, key)) throw new Error("Unknown flag --" + key);
    const f = properties[key];
    const value = match[2] ?? (f.type === "boolean" && !/^(true|false)$/.test(parts[i+1]) ? "true" : parts[++i]);
    if (value === undefined) throw new Error("Missing --" + key);
    values[key] = convertArgument(value, f);
  }
  const positional = Object.keys(properties).filter(k => !(k in values) && properties[k].default === undefined);
  positional.forEach((k,i) => {
    if (i < rest.length) {
      const text = i === positional.length - 1 && properties[k].type === "string" ? rest.slice(i).join(" ") : rest[i];
      values[k] = convertArgument(text, properties[k]);
    }
  });
  const args = buildInputSchema(command.argsSchema).parse(values);
  const input = rest.join(" ");
  const message = command.mode === "prompt" ? render(command.promptTemplate, { ...args, args, input: args.input ?? input }) : line;
  return { command, message, args, ...command.runtimeOverrides };
}
