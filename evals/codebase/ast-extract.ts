import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

export interface ParsedSourceFile {
  absPath: string;
  relPath: string;
  content: string;
  sourceFile: ts.SourceFile;
}

export interface ImportEdge {
  specifier: string;
  resolvedRelPath: string | null;
  isTypeOnly: boolean;
  importedNames: string[];
  isNamespaceImport: boolean;
  isDefaultImport: boolean;
  isSideEffectOnly: boolean;
  isExportFrom: boolean;
  isExportStar: boolean;
}

export interface ExportedSymbol {
  name: string;
  relPath: string;
  line: number;
  kind: "value" | "type";
  isReExport: boolean;
}

const SKIP_DIRS = new Set([
  "node_modules",
  ".next",
  ".next-dev",
  ".git",
  ".eval-results",
  ".pagewise",
  "data",
  "drizzle",
  "dist",
  "build",
  "out",
  "public",
  "extensions",
  "docs",
]);

const NEXT_ENTRYPOINT_NAMES = new Set([
  "page",
  "layout",
  "route",
  "loading",
  "error",
  "not-found",
  "global-error",
  "template",
  "default",
  "icon",
  "apple-icon",
  "opengraph-image",
  "twitter-image",
  "sitemap",
  "robots",
  "manifest",
]);

export const NEXT_RESERVED_EXPORTS = new Set([
  "default",
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
  "metadata",
  "generateMetadata",
  "viewport",
  "generateViewport",
  "dynamic",
  "dynamicParams",
  "revalidate",
  "fetchCache",
  "runtime",
  "preferredRegion",
  "maxDuration",
  "generateStaticParams",
  "config",
  "middleware",
  "register",
  "onRequestError",
]);

const TS_EXTENSIONS = [".ts", ".tsx", ".mts", ".cts", ".js", ".jsx", ".mjs", ".cjs"];

export function toPosixRel(rootDir: string, absPath: string): string {
  return path.relative(rootDir, absPath).split(path.sep).join("/");
}

export function collectFilesRecursive(
  dir: string,
  extensions: RegExp,
  acc: string[] = []
): string[] {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectFilesRecursive(full, extensions, acc);
    } else if (extensions.test(entry.name)) {
      acc.push(full);
    }
  }
  return acc;
}

export function isNextEntrypoint(relPath: string): boolean {
  if (relPath === "src/middleware.ts" || relPath === "src/instrumentation.ts") {
    return true;
  }
  if (!relPath.startsWith("src/app/")) return false;
  const base = path.posix.basename(relPath).replace(/\.(ts|tsx|js|jsx)$/, "");
  return NEXT_ENTRYPOINT_NAMES.has(base);
}

function resolveImportPath(
  rootDir: string,
  fromAbsPath: string,
  specifier: string,
  knownFiles: Set<string>
): string | null {
  let baseCandidate: string | null = null;
  if (specifier.startsWith("@/")) {
    baseCandidate = path.join(rootDir, "src", specifier.slice(2));
  } else if (specifier.startsWith("./") || specifier.startsWith("../")) {
    baseCandidate = path.resolve(path.dirname(fromAbsPath), specifier);
  } else {
    return null;
  }

  const normalizedRel = toPosixRel(rootDir, baseCandidate);
  if (knownFiles.has(normalizedRel)) return normalizedRel;

  const stripped = baseCandidate.replace(/\.(mjs|cjs|js|jsx)$/, "");
  const candidates = [
    ...TS_EXTENSIONS.map((ext) => `${baseCandidate}${ext}`),
    ...TS_EXTENSIONS.map((ext) => path.join(baseCandidate, `index${ext}`)),
    ...(stripped !== baseCandidate
      ? TS_EXTENSIONS.map((ext) => `${stripped}${ext}`)
      : []),
  ];

  for (const cand of candidates) {
    const rel = toPosixRel(rootDir, cand);
    if (knownFiles.has(rel)) return rel;
  }
  return null;
}

function extractBarePackageName(specifier: string): string | null {
  if (
    !specifier ||
    specifier.startsWith(".") ||
    specifier.startsWith("/") ||
    specifier.startsWith("@/") ||
    specifier.startsWith("node:") ||
    specifier.startsWith("http://") ||
    specifier.startsWith("https://")
  ) {
    return null;
  }
  if (specifier.startsWith("@")) {
    const parts = specifier.split("/");
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : specifier;
  }
  return specifier.split("/")[0] ?? null;
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  const mods = ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined;
  return Boolean(mods?.some((m) => m.kind === kind));
}

function collectBindingNames(
  name: ts.BindingName,
  cb: (id: string, node: ts.Node) => void
) {
  if (ts.isIdentifier(name)) {
    cb(name.text, name);
  } else if (ts.isObjectBindingPattern(name) || ts.isArrayBindingPattern(name)) {
    for (const el of name.elements) {
      if (ts.isBindingElement(el)) collectBindingNames(el.name, cb);
    }
  }
}

export function extractImportsAndExports(
  rootDir: string,
  parsed: ParsedSourceFile,
  knownFiles: Set<string>,
  collectExports: boolean
): {
  edges: ImportEdge[];
  exports: ExportedSymbol[];
  barePackages: string[];
} {
  const edges: ImportEdge[] = [];
  const exports: ExportedSymbol[] = [];
  const barePackages: string[] = [];
  const sf = parsed.sourceFile;
  const lineOf = (pos: number) => sf.getLineAndCharacterOfPosition(pos).line + 1;

  const recordEdge = (
    specifier: string,
    opts: Omit<ImportEdge, "specifier" | "resolvedRelPath">
  ) => {
    const pkg = extractBarePackageName(specifier);
    if (pkg) barePackages.push(pkg);
    const resolvedRelPath = resolveImportPath(
      rootDir,
      parsed.absPath,
      specifier,
      knownFiles
    );
    edges.push({ specifier, resolvedRelPath, ...opts });
  };

  for (const stmt of sf.statements) {
    if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
      const spec = stmt.moduleSpecifier.text;
      const clause = stmt.importClause;
      if (!clause) {
        recordEdge(spec, {
          isTypeOnly: false,
          importedNames: [],
          isNamespaceImport: false,
          isDefaultImport: false,
          isSideEffectOnly: true,
          isExportFrom: false,
          isExportStar: false,
        });
        continue;
      }

      const importedNames: string[] = [];
      let isNamespaceImport = false;
      let isDefaultImport = false;
      let isTypeOnly = Boolean(clause.isTypeOnly);
      if (clause.name) {
        isDefaultImport = true;
        importedNames.push("default");
      }

      let allNamedTypeOnly = Boolean(clause.namedBindings) && !clause.name;
      if (clause.namedBindings) {
        if (ts.isNamespaceImport(clause.namedBindings)) {
          isNamespaceImport = true;
          allNamedTypeOnly = false;
        } else if (ts.isNamedImports(clause.namedBindings)) {
          for (const el of clause.namedBindings.elements) {
            importedNames.push(el.propertyName?.text ?? el.name.text);
            if (!el.isTypeOnly) allNamedTypeOnly = false;
          }
          if (clause.namedBindings.elements.length === 0) allNamedTypeOnly = false;
        }
      }
      if (allNamedTypeOnly) isTypeOnly = true;

      recordEdge(spec, {
        isTypeOnly,
        importedNames,
        isNamespaceImport,
        isDefaultImport,
        isSideEffectOnly: false,
        isExportFrom: false,
        isExportStar: false,
      });
      continue;
    }

    if (ts.isExportDeclaration(stmt)) {
      const spec =
        stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)
          ? stmt.moduleSpecifier.text
          : null;

      if (spec) {
        const importedNames: string[] = [];
        let isExportStar = false;
        let isTypeOnly = stmt.isTypeOnly;
        if (!stmt.exportClause) {
          isExportStar = true;
        } else if (ts.isNamespaceExport(stmt.exportClause)) {
          isExportStar = true;
          if (collectExports) {
            exports.push({
              name: stmt.exportClause.name.text,
              relPath: parsed.relPath,
              line: lineOf(stmt.exportClause.name.getStart(sf)),
              kind: stmt.isTypeOnly ? "type" : "value",
              isReExport: true,
            });
          }
        } else if (ts.isNamedExports(stmt.exportClause)) {
          let allElemTypeOnly = stmt.exportClause.elements.length > 0;
          for (const el of stmt.exportClause.elements) {
            importedNames.push(el.propertyName?.text ?? el.name.text);
            if (!el.isTypeOnly) allElemTypeOnly = false;
            if (collectExports) {
              exports.push({
                name: el.name.text,
                relPath: parsed.relPath,
                line: lineOf(el.getStart(sf)),
                kind: stmt.isTypeOnly || el.isTypeOnly ? "type" : "value",
                isReExport: true,
              });
            }
          }
          if (allElemTypeOnly) isTypeOnly = true;
        }
        recordEdge(spec, {
          isTypeOnly,
          importedNames,
          isNamespaceImport: isExportStar,
          isDefaultImport: importedNames.includes("default"),
          isSideEffectOnly: false,
          isExportFrom: true,
          isExportStar,
        });
      } else if (
        collectExports &&
        stmt.exportClause &&
        ts.isNamedExports(stmt.exportClause)
      ) {
        for (const el of stmt.exportClause.elements) {
          exports.push({
            name: el.name.text,
            relPath: parsed.relPath,
            line: lineOf(el.getStart(sf)),
            kind: stmt.isTypeOnly || el.isTypeOnly ? "type" : "value",
            isReExport: false,
          });
        }
      }
      continue;
    }

    if (collectExports && ts.isExportAssignment(stmt)) {
      exports.push({
        name: "default",
        relPath: parsed.relPath,
        line: lineOf(stmt.getStart(sf)),
        kind: "value",
        isReExport: false,
      });
      continue;
    }

    if (collectExports && hasModifier(stmt, ts.SyntaxKind.ExportKeyword)) {
      const isDefault = hasModifier(stmt, ts.SyntaxKind.DefaultKeyword);
      if (ts.isVariableStatement(stmt)) {
        for (const decl of stmt.declarationList.declarations) {
          collectBindingNames(decl.name, (name, node) => {
            exports.push({
              name,
              relPath: parsed.relPath,
              line: lineOf(node.getStart(sf)),
              kind: "value",
              isReExport: false,
            });
          });
        }
      } else if (
        ts.isFunctionDeclaration(stmt) ||
        ts.isClassDeclaration(stmt) ||
        ts.isEnumDeclaration(stmt)
      ) {
        const name = isDefault ? "default" : stmt.name?.text;
        if (name) {
          exports.push({
            name,
            relPath: parsed.relPath,
            line: lineOf(stmt.getStart(sf)),
            kind: "value",
            isReExport: false,
          });
        }
      } else if (
        ts.isInterfaceDeclaration(stmt) ||
        ts.isTypeAliasDeclaration(stmt)
      ) {
        exports.push({
          name: isDefault ? "default" : stmt.name.text,
          relPath: parsed.relPath,
          line: lineOf(stmt.getStart(sf)),
          kind: "type",
          isReExport: false,
        });
      }
    }
  }

  const visitDynamic = (node: ts.Node) => {
    if (ts.isImportTypeNode(node)) {
      if (
        ts.isLiteralTypeNode(node.argument) &&
        ts.isStringLiteral(node.argument.literal)
      ) {
        const importedNames: string[] = [];
        const qual = node.qualifier;
        if (qual && ts.isIdentifier(qual)) {
          importedNames.push(qual.text);
        } else if (qual && ts.isQualifiedName(qual)) {
          let cur: ts.EntityName = qual;
          while (ts.isQualifiedName(cur)) cur = cur.left;
          if (ts.isIdentifier(cur)) importedNames.push(cur.text);
        }
        recordEdge(node.argument.literal.text, {
          isTypeOnly: true,
          importedNames,
          isNamespaceImport: importedNames.length === 0,
          isDefaultImport: false,
          isSideEffectOnly: false,
          isExportFrom: false,
          isExportStar: false,
        });
      }
    } else if (ts.isCallExpression(node) && node.arguments.length >= 1) {
      const arg0 = node.arguments[0];
      const isDyn = node.expression.kind === ts.SyntaxKind.ImportKeyword;
      const isReq =
        ts.isIdentifier(node.expression) && node.expression.text === "require";
      if ((isDyn || isReq) && ts.isStringLiteralLike(arg0)) {
        recordEdge(arg0.text, {
          isTypeOnly: false,
          importedNames: [],
          isNamespaceImport: true,
          isDefaultImport: true,
          isSideEffectOnly: false,
          isExportFrom: false,
          isExportStar: false,
        });
      }
    }
    ts.forEachChild(node, visitDynamic);
  };
  visitDynamic(sf);

  return { edges, exports, barePackages };
}
