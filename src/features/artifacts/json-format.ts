// Work on validated source tokens so big integers, exponent notation, key order
// and repeated keys all survive formatting.
export function formatJsonSource(source: string, compact = false) {
  JSON.parse(source);
  const tokens = source.match(/"(?:[^"\\]|\\.)*"|[{}[\],:]|[^\s{}[\],:"]+/g) ?? [];
  if (compact) return tokens.join("");
  let depth = 0;
  const indent = () => "\n" + "  ".repeat(Math.min(32, depth));
  return tokens.map((token, index) => {
    switch (token) {
      case "[":
      case "{":
        depth++;
        return token + (/^[}\]]$/.test(tokens[index+1]) ? "" : indent());
      case "]":
      case "}":
        depth--;
        return (/^[{[]$/.test(tokens[index-1]) ? "" : indent()) + token;
      case ",": return token + indent();
      case ":": return ": ";
      default: return token;
    }
  }).join("");
}
