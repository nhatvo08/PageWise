import ts from "typescript";
import type { ParsedSourceFile } from "./graph";

export interface DuplicateBlock {
  tokenCount: number;
  lineCount: number;
  occurrences: Array<{
    relPath: string;
    startLine: number;
    endLine: number;
  }>;
}

export interface DuplicationAnalysis {
  scannedFiles: number;
  totalScannedLines: number;
  duplicatedLines: number;
  duplicationPercent: number;
  duplicateClusters: number;
  topDuplicates: DuplicateBlock[];
}

interface TokenInfo {
  sig: string;
  line: number;
}

const WINDOW_TOKENS = 60;
const MIN_DUPLICATE_LINES = 10;

function isExcludedFromDuplication(relPath: string): boolean {
  return (
    relPath.endsWith(".d.ts") ||
    relPath.startsWith("src/lib/i18n/locales/") ||
    relPath.includes("/locales/")
  );
}

/**
 * Tokenize executable body code (skipping leading import/export-from boilerplate
 * and type-only declarations) to detect genuine copy-pasted logic/JSX blocks.
 */
function tokenizeForDuplication(file: ParsedSourceFile): {
  tokens: TokenInfo[];
  nonBlankLines: number;
} {
  const sf = file.sourceFile;
  const skipRanges: Array<[number, number]> = [];
  for (const stmt of sf.statements) {
    if (
      ts.isImportDeclaration(stmt) ||
      ts.isInterfaceDeclaration(stmt) ||
      ts.isTypeAliasDeclaration(stmt) ||
      (ts.isExportDeclaration(stmt) && stmt.moduleSpecifier)
    ) {
      skipRanges.push([stmt.getStart(sf), stmt.getEnd()]);
    }
  }

  let rangeIdx = 0;
  const inSkipRange = (pos: number): boolean => {
    while (rangeIdx < skipRanges.length && pos >= skipRanges[rangeIdx][1]) {
      rangeIdx += 1;
    }
    return rangeIdx < skipRanges.length && pos >= skipRanges[rangeIdx][0];
  };

  const scanner = ts.createScanner(
    ts.ScriptTarget.Latest,
    true,
    file.relPath.endsWith(".tsx")
      ? ts.LanguageVariant.JSX
      : ts.LanguageVariant.Standard,
    file.content
  );

  const tokens: TokenInfo[] = [];
  const lineSet = new Set<number>();

  let kind = scanner.scan();
  while (kind !== ts.SyntaxKind.EndOfFileToken) {
    const pos = scanner.getTokenPos();
    const line = sf.getLineAndCharacterOfPosition(pos).line + 1;
    lineSet.add(line);

    if (!inSkipRange(pos)) {
      let sig: string;
      if (kind === ts.SyntaxKind.StringLiteral || kind === ts.SyntaxKind.NoSubstitutionTemplateLiteral) {
        sig = `S:${scanner.getTokenValue().slice(0, 32)}`;
      } else if (kind === ts.SyntaxKind.NumericLiteral) {
        sig = `N:${scanner.getTokenText()}`;
      } else if (kind === ts.SyntaxKind.Identifier) {
        sig = `I:${scanner.getTokenText()}`;
      } else {
        sig = `K:${kind}`;
      }
      tokens.push({ sig, line });
    }
    kind = scanner.scan();
  }

  return { tokens, nonBlankLines: lineSet.size };
}

function hashWindow(tokens: TokenInfo[], start: number, len: number): string {
  // FNV-1a 64-bit split into two 32-bit hashes for fast, collision-free keys
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < len; i++) {
    const s = tokens[start + i].sig;
    for (let c = 0; c < s.length; c++) {
      const code = s.charCodeAt(c);
      h1 ^= code;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= code + i;
      h2 = Math.imul(h2, 0x01000193);
    }
    h1 ^= 0xff;
    h1 = Math.imul(h1, 0x01000193);
  }
  return `${h1 >>> 0}:${h2 >>> 0}`;
}

export function analyzeCodeDuplication(
  srcFiles: ParsedSourceFile[]
): DuplicationAnalysis {
  const fileTokens: Array<{ relPath: string; tokens: TokenInfo[] }> = [];
  let totalScannedLines = 0;

  for (const file of srcFiles) {
    if (isExcludedFromDuplication(file.relPath)) continue;
    const { tokens, nonBlankLines } = tokenizeForDuplication(file);
    totalScannedLines += nonBlankLines;
    if (tokens.length >= WINDOW_TOKENS) {
      fileTokens.push({ relPath: file.relPath, tokens });
    }
  }

  const hashToHits = new Map<string, Array<{ fileIdx: number; tokenIdx: number }>>();

  for (let fileIdx = 0; fileIdx < fileTokens.length; fileIdx++) {
    const { tokens } = fileTokens[fileIdx];
    const limit = tokens.length - WINDOW_TOKENS;
    for (let i = 0; i <= limit; i += 4) {
      const hash = hashWindow(tokens, i, WINDOW_TOKENS);
      let bucket = hashToHits.get(hash);
      if (!bucket) {
        bucket = [];
        hashToHits.set(hash, bucket);
      }
      if (bucket.length < 16) {
        bucket.push({ fileIdx, tokenIdx: i });
      }
    }
  }

  // Track duplicated line numbers per file and build merged clone blocks
  const dupLinesByFile = new Map<string, Set<number>>();
  const visitedPairSpans = new Set<string>();
  const rawBlocks: DuplicateBlock[] = [];

  for (const hits of hashToHits.values()) {
    if (hits.length < 2) continue;

    // Compare first occurrence against subsequent non-overlapping occurrences
    for (let a = 0; a < hits.length; a++) {
      for (let b = a + 1; b < hits.length; b++) {
        const hA = hits[a];
        const hB = hits[b];
        if (hA.fileIdx === hB.fileIdx && Math.abs(hA.tokenIdx - hB.tokenIdx) < WINDOW_TOKENS) {
          continue;
        }

        const toksA = fileTokens[hA.fileIdx].tokens;
        const toksB = fileTokens[hB.fileIdx].tokens;

        // Verify exact match and expand backward/forward to maximal clone span
        let startA = hA.tokenIdx;
        let startB = hB.tokenIdx;
        let matchOk = true;
        for (let k = 0; k < WINDOW_TOKENS; k++) {
          if (toksA[startA + k].sig !== toksB[startB + k].sig) {
            matchOk = false;
            break;
          }
        }
        if (!matchOk) continue;

        while (
          startA > 0 &&
          startB > 0 &&
          toksA[startA - 1].sig === toksB[startB - 1].sig &&
          !(hA.fileIdx === hB.fileIdx && startA - 1 === startB - 1)
        ) {
          startA -= 1;
          startB -= 1;
        }

        let endA = hA.tokenIdx + WINDOW_TOKENS;
        let endB = hB.tokenIdx + WINDOW_TOKENS;
        while (
          endA < toksA.length &&
          endB < toksB.length &&
          toksA[endA].sig === toksB[endB].sig &&
          !(hA.fileIdx === hB.fileIdx && endA === startB)
        ) {
          endA += 1;
          endB += 1;
        }

        const spanKey = `${hA.fileIdx}:${startA}:${endA}|${hB.fileIdx}:${startB}:${endB}`;
        if (visitedPairSpans.has(spanKey)) continue;
        visitedPairSpans.add(spanKey);

        const lineStartA = toksA[startA].line;
        const lineEndA = toksA[endA - 1].line;
        const lineStartB = toksB[startB].line;
        const lineEndB = toksB[endB - 1].line;
        const spanLinesA = lineEndA - lineStartA + 1;
        const spanLinesB = lineEndB - lineStartB + 1;
        const lineCount = Math.min(spanLinesA, spanLinesB);

        if (lineCount < MIN_DUPLICATE_LINES) continue;

        const relA = fileTokens[hA.fileIdx].relPath;
        const relB = fileTokens[hB.fileIdx].relPath;

        // Record duplicated lines on the secondary copy (standard CPD convention:
        // keep 1 canonical copy, count extra duplicated copies as bloat)
        let setB = dupLinesByFile.get(relB);
        if (!setB) {
          setB = new Set<number>();
          dupLinesByFile.set(relB, setB);
        }
        for (let ln = lineStartB; ln <= lineEndB; ln++) setB.add(ln);

        rawBlocks.push({
          tokenCount: endA - startA,
          lineCount,
          occurrences: [
            { relPath: relA, startLine: lineStartA, endLine: lineEndA },
            { relPath: relB, startLine: lineStartB, endLine: lineEndB },
          ],
        });
      }
    }
  }

  let duplicatedLines = 0;
  for (const s of dupLinesByFile.values()) duplicatedLines += s.size;

  const duplicationPercent =
    totalScannedLines > 0
      ? Number(((duplicatedLines / totalScannedLines) * 100).toFixed(2))
      : 0;

  rawBlocks.sort((a, b) => b.lineCount - a.lineCount || b.tokenCount - a.tokenCount);

  return {
    scannedFiles: fileTokens.length,
    totalScannedLines,
    duplicatedLines,
    duplicationPercent,
    duplicateClusters: rawBlocks.length,
    topDuplicates: rawBlocks.slice(0, 20),
  };
}
