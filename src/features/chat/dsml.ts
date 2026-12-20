const DSML_START = "<｜DSML｜";

export interface RecoveredToolCall {
  id: string;
  name: string;
  args: Record<string, unknown>;
}

export interface ExtractedToolCalls {
  calls: RecoveredToolCall[];
  cleanedText: string;
  hadMarkup: boolean;
}

function decodeXmlEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec: string) =>
      String.fromCodePoint(parseInt(dec, 10))
    )
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function parseDsmlValue(raw: string, isString: boolean): unknown {
  const decoded = decodeXmlEntities(raw);
  if (isString) return decoded;
  const trimmed = decoded.trim();
  if (!trimmed) return "";
  try {
    return JSON.parse(trimmed);
  } catch {
    return decoded;
  }
}

/**
 * DeepSeek V4 emits a DSML tool-call envelope natively. Some OpenAI-compatible
 * gateways occasionally pass that envelope through as assistant text instead of
 * parsing it into tool calls. Recover those calls so PageWise can still render
 * approval cards instead of showing raw `<｜DSML｜ …>` markup to the user.
 */
export function extractDsmlToolCalls(text: string): ExtractedToolCalls {
  const hadMarkup = text.includes(DSML_START);
  const calls: RecoveredToolCall[] = [];
  if (hadMarkup) {
    const invokeRe =
      /<｜DSML｜\s*invoke\b([^>]*)>([\s\S]*?)<\/｜DSML｜\s*invoke\s*>/g;
    let invoke: RegExpExecArray | null;
    while ((invoke = invokeRe.exec(text)) !== null) {
      const nameMatch =
        /\bname\s*=\s*(?:"([^"]+)"|'([^']+)')/.exec(invoke[1]) ?? null;
      const name = nameMatch?.[1] ?? nameMatch?.[2] ?? "";
      if (!name) continue;
      const args: Record<string, unknown> = {};
      const parameterRe =
        /<｜DSML｜\s*parameter\b([^>]*)>([\s\S]*?)<\/｜DSML｜\s*parameter\s*>/g;
      let parameter: RegExpExecArray | null;
      while ((parameter = parameterRe.exec(invoke[2])) !== null) {
        const attrs = parameter[1];
        const paramNameMatch =
          /\bname\s*=\s*(?:"([^"]+)"|'([^']+)')/.exec(attrs) ?? null;
        const paramName = paramNameMatch?.[1] ?? paramNameMatch?.[2] ?? "";
        if (!paramName) continue;
        const stringMatch =
          /\bstring\s*=\s*(?:"(true|false)"|'(true|false)')/.exec(attrs) ??
          null;
        const isString =
          (stringMatch?.[1] ?? stringMatch?.[2] ?? "false") === "true";
        args[paramName] = parseDsmlValue(parameter[2], isString);
      }
      calls.push({
        id: `dsml_${calls.length}_${name}`,
        name,
        args,
      });
    }
  }

  let cleanedText = text;
  if (hadMarkup) {
    cleanedText = cleanedText
      .replace(
        /<｜DSML｜\s*(?:tool_)?calls\s*>[\s\S]*?<\/｜DSML｜\s*(?:tool_)?calls\s*>/g,
        ""
      )
      .replace(
        /<｜DSML｜\s*invoke\b[\s\S]*?<\/｜DSML｜\s*invoke\s*>/g,
        ""
      )
      .replace(
        /<｜DSML｜\s*parameter\b[\s\S]*?<\/｜DSML｜\s*parameter\s*>/g,
        ""
      )
      .replace(/<\/?｜DSML｜[^>]*>/g, "")
      .replace(/<｜DSML｜/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  return { calls, cleanedText, hadMarkup };
}

function findPartialStartSuffix(text: string): number {
  const max = Math.min(DSML_START.length - 1, text.length);
  for (let length = max; length > 0; length--) {
    if (DSML_START.startsWith(text.slice(-length))) return length;
  }
  return 0;
}

/**
 * Removes DSML tool-call envelopes from the live text stream while preserving
 * ordinary Markdown/code containing `<`. The raw text is still parsed once at
 * the end so recovered tool calls can become action cards.
 */
export class DsmlTextStreamFilter {
  private pending = "";
  private closePattern: RegExp | null = null;

  push(delta: string, emit: (text: string) => void): void {
    if (!delta) return;
    this.pending += delta;
    this.drain(emit, false);
  }

  flush(emit: (text: string) => void): void {
    this.drain(emit, true);
    this.pending = "";
    this.closePattern = null;
  }

  private drain(emit: (text: string) => void, flushing: boolean): void {
    while (this.pending.length > 0) {
      if (this.closePattern) {
        const match = this.closePattern.exec(this.pending);
        if (!match) {
          if (flushing) this.pending = "";
          return;
        }
        this.pending = this.pending.slice(match.index + match[0].length);
        this.closePattern = null;
        continue;
      }

      const startIndex = this.pending.indexOf(DSML_START);
      if (startIndex === -1) {
        if (flushing) {
          emit(this.pending);
          this.pending = "";
          return;
        }
        const suffix = findPartialStartSuffix(this.pending);
        const safeLength = this.pending.length - suffix;
        if (safeLength > 0) emit(this.pending.slice(0, safeLength));
        this.pending = suffix > 0 ? this.pending.slice(safeLength) : "";
        return;
      }

      if (startIndex > 0) {
        emit(this.pending.slice(0, startIndex));
        this.pending = this.pending.slice(startIndex);
      }

      const openEnd = this.pending.indexOf(">");
      if (openEnd === -1) {
        if (flushing) this.pending = "";
        return;
      }
      const opening = this.pending.slice(0, openEnd + 1);
      const tagMatch =
        /^<｜DSML｜\s*([A-Za-z_][A-Za-z0-9_]*)/.exec(opening);
      this.pending = this.pending.slice(openEnd + 1);
      if (!tagMatch || /\/>\s*$/.test(opening)) {
        // Malformed marker or self-closing DSML tag: drop only this tag.
        continue;
      }
      this.closePattern = new RegExp(
        `</｜DSML｜\\s*${tagMatch[1]}\\s*>`
      );
    }
  }
}
