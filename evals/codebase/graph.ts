import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import {
  NEXT_RESERVED_EXPORTS,
  collectFilesRecursive,
  extractImportsAndExports,
  isNextEntrypoint,
  toPosixRel,
  type ExportedSymbol,
  type ImportEdge,
  type ParsedSourceFile,
} from "./ast-extract";

export { collectFilesRecursive, toPosixRel };
export type { ExportedSymbol, ImportEdge, ParsedSourceFile };

export interface ModuleGraphAnalysis {
  srcFiles: ParsedSourceFile[];
  allFilesCount: number;
  deadFiles: string[];
  testOnlySrcFiles: string[];
  unusedExports: ExportedSymbol[];
  unusedValueExports: ExportedSymbol[];
  unusedTypeExports: ExportedSymbol[];
  runtimeCycles: string[][];
  runtimeImports: Map<string, Set<string>>;
  barePackageSpecifiers: Set<string>;
}

function findRuntimeCycles(
  nodes: string[],
  adj: Map<string, Set<string>>
): string[][] {
  let index = 0;
  const indices = new Map<string, number>();
  const lowlink = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const cycles: string[][] = [];

  const strongConnect = (v: string) => {
    indices.set(v, index);
    lowlink.set(v, index);
    index += 1;
    stack.push(v);
    onStack.add(v);

    for (const w of adj.get(v) ?? []) {
      if (!indices.has(w)) {
        strongConnect(w);
        lowlink.set(v, Math.min(lowlink.get(v)!, lowlink.get(w)!));
      } else if (onStack.has(w)) {
        lowlink.set(v, Math.min(lowlink.get(v)!, indices.get(w)!));
      }
    }

    if (lowlink.get(v) === indices.get(v)) {
      const scc: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        scc.push(w);
      } while (w !== v);

      if (scc.length > 1) {
        cycles.push(scc.sort());
      } else if (scc.length === 1 && adj.get(v)?.has(v)) {
        cycles.push([v]);
      }
    }
  };

  for (const node of nodes) {
    if (!indices.has(node)) strongConnect(node);
  }

  return cycles.sort((a, b) => b.length - a.length || a[0].localeCompare(b[0]));
}

export function analyzeModuleGraph(rootDir: string): ModuleGraphAnalysis {
  const codeExt = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
  const srcAbs = collectFilesRecursive(path.join(rootDir, "src"), /\.(ts|tsx)$/);
  const otherAbs = [
    ...collectFilesRecursive(path.join(rootDir, "tests"), codeExt),
    ...collectFilesRecursive(path.join(rootDir, "evals"), codeExt),
    ...collectFilesRecursive(path.join(rootDir, "scripts"), codeExt),
  ];

  for (const rootEntry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    if (rootEntry.isFile() && codeExt.test(rootEntry.name)) {
      otherAbs.push(path.join(rootDir, rootEntry.name));
    }
  }

  const allAbs = [...srcAbs, ...otherAbs];
  const knownFiles = new Set(allAbs.map((f) => toPosixRel(rootDir, f)));
  const srcRelSet = new Set(srcAbs.map((f) => toPosixRel(rootDir, f)));

  const srcFiles: ParsedSourceFile[] = [];
  const edgesByFile = new Map<string, ImportEdge[]>();
  const exportsByFile = new Map<string, ExportedSymbol[]>();
  const barePackageSpecifiers = new Set<string>();

  for (const absPath of allAbs) {
    const relPath = toPosixRel(rootDir, absPath);
    const content = fs.readFileSync(absPath, "utf8");
    const scriptKind =
      absPath.endsWith(".tsx") || absPath.endsWith(".jsx")
        ? ts.ScriptKind.TSX
        : ts.ScriptKind.TS;
    const sourceFile = ts.createSourceFile(
      absPath,
      content,
      ts.ScriptTarget.Latest,
      true,
      scriptKind
    );
    const parsed: ParsedSourceFile = { absPath, relPath, content, sourceFile };
    const isSrc = srcRelSet.has(relPath);
    if (isSrc) srcFiles.push(parsed);

    const { edges, exports, barePackages } = extractImportsAndExports(
      rootDir,
      parsed,
      knownFiles,
      isSrc && !relPath.endsWith(".d.ts")
    );
    edgesByFile.set(relPath, edges);
    if (exports.length > 0) exportsByFile.set(relPath, exports);
    for (const pkg of barePackages) barePackageSpecifiers.add(pkg);
  }

  // Reachability from production entrypoints and from all entrypoints
  const allAdj = new Map<string, Set<string>>();
  const runtimeSrcAdj = new Map<string, Set<string>>();
  for (const [from, edges] of edgesByFile.entries()) {
    const targets = new Set<string>();
    const runtimeTargets = new Set<string>();
    for (const e of edges) {
      if (!e.resolvedRelPath) continue;
      targets.add(e.resolvedRelPath);
      if (!e.isTypeOnly && srcRelSet.has(from) && srcRelSet.has(e.resolvedRelPath)) {
        runtimeTargets.add(e.resolvedRelPath);
      }
    }
    allAdj.set(from, targets);
    if (srcRelSet.has(from)) runtimeSrcAdj.set(from, runtimeTargets);
  }

  const walkReachable = (roots: string[]): Set<string> => {
    const visited = new Set<string>();
    const queue = [...roots];
    while (queue.length > 0) {
      const cur = queue.pop()!;
      if (visited.has(cur)) continue;
      visited.add(cur);
      for (const next of allAdj.get(cur) ?? []) {
        if (!visited.has(next)) queue.push(next);
      }
    }
    return visited;
  };

  const prodRoots: string[] = [];
  const nonProdRoots: string[] = [];
  for (const rel of knownFiles) {
    if (isNextEntrypoint(rel) || rel.endsWith(".d.ts")) {
      prodRoots.push(rel);
    } else if (
      !rel.startsWith("src/") &&
      !rel.startsWith("tests/") &&
      !rel.startsWith("evals/")
    ) {
      prodRoots.push(rel);
    } else if (rel.startsWith("tests/") || rel.startsWith("evals/")) {
      nonProdRoots.push(rel);
    }
  }

  const prodReachable = walkReachable(prodRoots);
  const allReachable = walkReachable([...prodRoots, ...nonProdRoots]);

  const deadFiles: string[] = [];
  const testOnlySrcFiles: string[] = [];
  for (const rel of srcRelSet) {
    if (rel.endsWith(".d.ts")) continue;
    if (!allReachable.has(rel)) {
      deadFiles.push(rel);
    } else if (!prodReachable.has(rel)) {
      testOnlySrcFiles.push(rel);
    }
  }
  deadFiles.sort();
  testOnlySrcFiles.sort();

  // Unused export detection with wildcard and `export * from` propagation
  const referencedSymbols = new Map<string, Set<string>>();
  const wildcardReferencedFiles = new Set<string>();

  for (const [from, edges] of edgesByFile.entries()) {
    for (const e of edges) {
      if (!e.resolvedRelPath || e.resolvedRelPath === from) continue;
      if (e.isNamespaceImport || e.isExportStar || e.isSideEffectOnly) {
        wildcardReferencedFiles.add(e.resolvedRelPath);
      }
      if (e.importedNames.length > 0) {
        let set = referencedSymbols.get(e.resolvedRelPath);
        if (!set) {
          set = new Set<string>();
          referencedSymbols.set(e.resolvedRelPath, set);
        }
        for (const name of e.importedNames) set.add(name);
      }
    }
  }

  let changed = true;
  while (changed) {
    changed = false;
    for (const rel of wildcardReferencedFiles) {
      for (const e of edgesByFile.get(rel) ?? []) {
        if (
          e.isExportStar &&
          e.resolvedRelPath &&
          !wildcardReferencedFiles.has(e.resolvedRelPath)
        ) {
          wildcardReferencedFiles.add(e.resolvedRelPath);
          changed = true;
        }
      }
    }
  }

  let namedChanged = true;
  while (namedChanged) {
    namedChanged = false;
    for (const [barrelRel, names] of referencedSymbols.entries()) {
      for (const e of edgesByFile.get(barrelRel) ?? []) {
        if (!e.isExportStar || !e.resolvedRelPath) continue;
        let subSet = referencedSymbols.get(e.resolvedRelPath);
        if (!subSet) {
          subSet = new Set<string>();
          referencedSymbols.set(e.resolvedRelPath, subSet);
        }
        for (const n of names) {
          if (!subSet.has(n)) {
            subSet.add(n);
            namedChanged = true;
          }
        }
      }
    }
  }

  const deadFileSet = new Set(deadFiles);
  const unusedExports: ExportedSymbol[] = [];
  for (const [relPath, syms] of exportsByFile.entries()) {
    if (deadFileSet.has(relPath) || wildcardReferencedFiles.has(relPath)) continue;
    const usedNames = referencedSymbols.get(relPath);
    const isEntry = isNextEntrypoint(relPath);
    for (const sym of syms) {
      if (isEntry && NEXT_RESERVED_EXPORTS.has(sym.name)) continue;
      if (usedNames?.has(sym.name)) continue;
      unusedExports.push(sym);
    }
  }
  unusedExports.sort(
    (a, b) => a.relPath.localeCompare(b.relPath) || a.line - b.line
  );

  return {
    srcFiles,
    allFilesCount: allAbs.length,
    deadFiles,
    testOnlySrcFiles,
    unusedExports,
    unusedValueExports: unusedExports.filter((s) => s.kind === "value"),
    unusedTypeExports: unusedExports.filter((s) => s.kind === "type"),
    runtimeImports: runtimeSrcAdj,
    runtimeCycles: findRuntimeCycles(Array.from(srcRelSet), runtimeSrcAdj),
    barePackageSpecifiers,
  };
}
