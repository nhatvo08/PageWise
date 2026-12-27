import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import type { ParsedSourceFile } from "./graph";

export interface FunctionFinding {
  relPath: string;
  name: string;
  line: number;
  lines: number;
  cyclomatic: number;
  maxNesting: number;
}

export interface FileSizeEntry {
  relPath: string;
  loc: number;
}

export interface TypeEscapeFinding {
  relPath: string;
  anyCount: number;
  tsSuppressions: number;
  eslintDisables: number;
}

export interface ComplexityAndHygieneAnalysis {
  totalSrcFiles: number;
  totalSrcLoc: number;
  avgFileLoc: number;
  p95FileLoc: number;
  maxFileLoc: number;
  oversizedFiles: FileSizeEntry[];
  nearLimitFiles: FileSizeEntry[];
  bloatedFunctions: FunctionFinding[];
  highComplexityFunctions: FunctionFinding[];
  bloatedApiRoutes: FileSizeEntry[];
  explicitAnyCount: number;
  tsSuppressionCount: number;
  eslintDisableCount: number;
  topEscapeHatchFiles: TypeEscapeFinding[];
  rawReactMarkdownFiles: string[];
  featuresMissingBarrel: string[];
}

export interface ComplexityThresholds {
  maxFileLoc: number;
  nearLimitFileLoc: number;
  maxFunctionLoc: number;
  maxComponentLoc: number;
  maxCyclomatic: number;
  maxApiRouteLoc: number;
}

const ALLOWED_REACT_MARKDOWN_FILES = new Set([
  "src/components/shared/RichMarkdown.tsx",
  "src/components/viewer/MarkdownSectionCard.tsx",
  "src/components/viewer/markdown-components.tsx",
]);

function hasRuntimeReactMarkdownImport(sf: ts.SourceFile): boolean {
  for (const stmt of sf.statements) {
    if (!ts.isImportDeclaration(stmt) || !ts.isStringLiteral(stmt.moduleSpecifier)) {
      continue;
    }
    if (stmt.moduleSpecifier.text !== "react-markdown") continue;
    const clause = stmt.importClause;
    if (!clause || clause.isTypeOnly) continue;
    if (clause.name) return true;
    if (clause.namedBindings && ts.isNamespaceImport(clause.namedBindings)) {
      return true;
    }
    if (
      clause.namedBindings &&
      ts.isNamedImports(clause.namedBindings) &&
      clause.namedBindings.elements.some((el) => !el.isTypeOnly)
    ) {
      return true;
    }
  }
  return false;
}

export function countNonBlankNonCommentLines(source: string): number {
  let count = 0;
  let inBlock = false;
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (inBlock) {
      if (line.includes("*/")) inBlock = false;
      continue;
    }
    if (line.startsWith("//")) continue;
    if (line.startsWith("/*")) {
      if (!line.includes("*/")) inBlock = true;
      continue;
    }
    count += 1;
  }
  return count;
}

function getFunctionName(node: ts.FunctionLikeDeclaration): string {
  if (node.name && ts.isIdentifier(node.name)) return node.name.text;
  if (node.name && ts.isStringLiteral(node.name)) return node.name.text;
  const parent = node.parent;
  if (ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) {
    return parent.name.text;
  }
  if (ts.isPropertyAssignment(parent) && ts.isIdentifier(parent.name)) {
    return parent.name.text;
  }
  if (ts.isBinaryExpression(parent) && ts.isPropertyAccessExpression(parent.left)) {
    return parent.left.name.text;
  }
  return "<anonymous>";
}

function isFunctionLike(node: ts.Node): node is ts.FunctionLikeDeclaration {
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isArrowFunction(node) ||
    ts.isMethodDeclaration(node)
  );
}

function measureFunctionMetrics(
  fn: ts.FunctionLikeDeclaration,
  sf: ts.SourceFile,
  sourceText: string
): { lines: number; cyclomatic: number; maxNesting: number } {
  const start = fn.getStart(sf);
  const end = fn.getEnd();
  const lines = countNonBlankNonCommentLines(sourceText.slice(start, end));

  let cyclomatic = 1;
  let maxNesting = 0;

  const walkBody = (node: ts.Node, depth: number) => {
    if (node !== fn && isFunctionLike(node)) {
      // Do not charge nested functions to the outer function's complexity
      return;
    }

    let nextDepth = depth;
    if (
      ts.isIfStatement(node) ||
      ts.isForStatement(node) ||
      ts.isForInStatement(node) ||
      ts.isForOfStatement(node) ||
      ts.isWhileStatement(node) ||
      ts.isDoStatement(node) ||
      ts.isSwitchStatement(node) ||
      ts.isCatchClause(node)
    ) {
      nextDepth = depth + 1;
      if (nextDepth > maxNesting) maxNesting = nextDepth;
    }

    if (
      ts.isIfStatement(node) ||
      ts.isForStatement(node) ||
      ts.isForInStatement(node) ||
      ts.isForOfStatement(node) ||
      ts.isWhileStatement(node) ||
      ts.isDoStatement(node) ||
      ts.isCatchClause(node) ||
      ts.isConditionalExpression(node)
    ) {
      cyclomatic += 1;
    } else if (ts.isCaseClause(node) && node.statements.length > 0) {
      cyclomatic += 1;
    } else if (
      ts.isBinaryExpression(node) &&
      (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
        node.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
        node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)
    ) {
      cyclomatic += 1;
    }

    ts.forEachChild(node, (child) => walkBody(child, nextDepth));
  };

  if (fn.body) walkBody(fn.body, 0);
  return { lines, cyclomatic, maxNesting };
}

function countCommentSuppressions(source: string): {
  tsSuppressions: number;
  eslintDisables: number;
} {
  const tsMatches = source.match(/@ts-(ignore|nocheck|expect-error)\b/g);
  const eslintMatches = source.match(/eslint-disable(?:-next-line|-line)?\b/g);
  return {
    tsSuppressions: tsMatches ? tsMatches.length : 0,
    eslintDisables: eslintMatches ? eslintMatches.length : 0,
  };
}

export function analyzeComplexityAndHygiene(
  rootDir: string,
  srcFiles: ParsedSourceFile[],
  thresholds: ComplexityThresholds
): ComplexityAndHygieneAnalysis {
  const fileSizes: FileSizeEntry[] = [];
  const oversizedFiles: FileSizeEntry[] = [];
  const nearLimitFiles: FileSizeEntry[] = [];
  const bloatedFunctions: FunctionFinding[] = [];
  const highComplexityFunctions: FunctionFinding[] = [];
  const bloatedApiRoutes: FileSizeEntry[] = [];
  const escapeFiles: TypeEscapeFinding[] = [];
  const rawReactMarkdownFiles: string[] = [];

  let totalSrcLoc = 0;
  let explicitAnyCount = 0;
  let tsSuppressionCount = 0;
  let eslintDisableCount = 0;

  for (const file of srcFiles) {
    const loc = countNonBlankNonCommentLines(file.content);
    totalSrcLoc += loc;
    fileSizes.push({ relPath: file.relPath, loc });

    if (loc > thresholds.maxFileLoc) {
      oversizedFiles.push({ relPath: file.relPath, loc });
    } else if (loc > thresholds.nearLimitFileLoc) {
      nearLimitFiles.push({ relPath: file.relPath, loc });
    }

    if (
      /^src\/app\/api\/.*\/route\.ts$/.test(file.relPath) &&
      loc > thresholds.maxApiRouteLoc
    ) {
      bloatedApiRoutes.push({ relPath: file.relPath, loc });
    }

    // Check raw runtime ReactMarkdown usage outside approved markdown renderers
    if (
      !ALLOWED_REACT_MARKDOWN_FILES.has(file.relPath) &&
      hasRuntimeReactMarkdownImport(file.sourceFile)
    ) {
      rawReactMarkdownFiles.push(file.relPath);
    }

    const { tsSuppressions, eslintDisables } = countCommentSuppressions(file.content);
    tsSuppressionCount += tsSuppressions;
    eslintDisableCount += eslintDisables;

    const sf = file.sourceFile;
    let fileAnyCount = 0;
    const isLocaleFile = file.relPath.startsWith("src/lib/i18n/locales/");

    const walk = (node: ts.Node) => {
      if (node.kind === ts.SyntaxKind.AnyKeyword) {
        fileAnyCount += 1;
      }

      if (!isLocaleFile && isFunctionLike(node) && node.body) {
        const metrics = measureFunctionMetrics(node, sf, file.content);
        const line = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
        const finding: FunctionFinding = {
          relPath: file.relPath,
          name: getFunctionName(node),
          line,
          ...metrics,
        };
        const locLimit = file.relPath.endsWith(".tsx")
          ? thresholds.maxComponentLoc
          : thresholds.maxFunctionLoc;
        if (metrics.lines > locLimit) {
          bloatedFunctions.push(finding);
        }
        if (metrics.cyclomatic > thresholds.maxCyclomatic) {
          highComplexityFunctions.push(finding);
        }
      }

      ts.forEachChild(node, walk);
    };
    walk(sf);

    explicitAnyCount += fileAnyCount;
    if (fileAnyCount + tsSuppressions + eslintDisables > 0) {
      escapeFiles.push({
        relPath: file.relPath,
        anyCount: fileAnyCount,
        tsSuppressions,
        eslintDisables,
      });
    }
  }

  // Check feature dual-barrel hygiene
  const featuresDir = path.join(rootDir, "src", "features");
  const featuresMissingBarrel: string[] = [];
  if (fs.existsSync(featuresDir)) {
    for (const entry of fs.readdirSync(featuresDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const idxPath = path.join(featuresDir, entry.name, "index.ts");
      if (!fs.existsSync(idxPath)) {
        featuresMissingBarrel.push(`src/features/${entry.name}`);
      }
    }
  }

  const sortedLocs = fileSizes.map((f) => f.loc).sort((a, b) => a - b);
  const avgFileLoc =
    sortedLocs.length > 0
      ? Number((totalSrcLoc / sortedLocs.length).toFixed(1))
      : 0;
  const p95Idx =
    sortedLocs.length > 0
      ? Math.min(sortedLocs.length - 1, Math.floor(sortedLocs.length * 0.95))
      : 0;
  const p95FileLoc = sortedLocs[p95Idx] ?? 0;
  const maxFileLoc = sortedLocs[sortedLocs.length - 1] ?? 0;

  oversizedFiles.sort((a, b) => b.loc - a.loc);
  nearLimitFiles.sort((a, b) => b.loc - a.loc);
  bloatedApiRoutes.sort((a, b) => b.loc - a.loc);
  bloatedFunctions.sort((a, b) => b.lines - a.lines);
  highComplexityFunctions.sort((a, b) => b.cyclomatic - a.cyclomatic);
  escapeFiles.sort(
    (a, b) =>
      b.anyCount + b.tsSuppressions + b.eslintDisables -
      (a.anyCount + a.tsSuppressions + a.eslintDisables)
  );

  return {
    totalSrcFiles: srcFiles.length,
    totalSrcLoc,
    avgFileLoc,
    p95FileLoc,
    maxFileLoc,
    oversizedFiles,
    nearLimitFiles,
    bloatedFunctions,
    highComplexityFunctions,
    bloatedApiRoutes,
    explicitAnyCount,
    tsSuppressionCount,
    eslintDisableCount,
    topEscapeHatchFiles: escapeFiles.slice(0, 15),
    rawReactMarkdownFiles,
    featuresMissingBarrel,
  };
}
