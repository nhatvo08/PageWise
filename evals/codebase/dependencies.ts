import fs from "node:fs";
import path from "node:path";
import { collectFilesRecursive } from "./graph";

export interface DependencyAuditResult {
  declaredDependencies: number;
  unusedDependencies: string[];
}

/**
 * Runtime/peer packages required implicitly by Next.js, TipTap, or build tooling
 * even when not imported directly by name in user source files.
 */
const IMPLICIT_RUNTIME_DEPS = new Set([
  "next",
  "react",
  "react-dom",
  "@tiptap/pm",
]);

function scanCssImports(rootDir: string): Set<string> {
  const pkgs = new Set<string>();
  const cssFiles = collectFilesRecursive(path.join(rootDir, "src"), /\.css$/);
  const re = /@import\s+(?:url\()?["']([^"']+)["']/g;
  for (const file of cssFiles) {
    const content = fs.readFileSync(file, "utf8");
    let m: RegExpExecArray | null;
    while ((m = re.exec(content)) !== null) {
      const spec = m[1];
      if (!spec || spec.startsWith(".") || spec.startsWith("/")) continue;
      if (spec.startsWith("@")) {
        const parts = spec.split("/");
        if (parts.length >= 2) pkgs.add(`${parts[0]}/${parts[1]}`);
      } else {
        pkgs.add(spec.split("/")[0]);
      }
    }
  }
  return pkgs;
}

function scanConfigStringRefs(rootDir: string, pkgNames: string[]): Set<string> {
  const found = new Set<string>();
  const candidates = [
    "next.config.ts",
    "next.config.mjs",
    "postcss.config.mjs",
    "postcss.config.js",
    "eslint.config.mjs",
    "drizzle.config.ts",
    "package.json",
  ];
  let combined = "";
  for (const name of candidates) {
    const full = path.join(rootDir, name);
    if (!fs.existsSync(full)) continue;
    if (name === "package.json") {
      try {
        const pkg = JSON.parse(fs.readFileSync(full, "utf8")) as {
          scripts?: Record<string, string>;
        };
        combined += "\n" + Object.values(pkg.scripts ?? {}).join("\n");
      } catch {
        // ignore
      }
    } else {
      combined += "\n" + fs.readFileSync(full, "utf8");
    }
  }

  for (const dep of pkgNames) {
    if (combined.includes(`"${dep}"`) || combined.includes(`'${dep}'`) || combined.includes(dep)) {
      // Only count exact word/quote boundary matches in configs/scripts
      const escaped = dep.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`(["'\\s/]|^)${escaped}(["'\\s/]|$)`).test(combined)) {
        found.add(dep);
      }
    }
  }
  return found;
}

export function analyzeDependencies(
  rootDir: string,
  barePackageSpecifiers: Set<string>
): DependencyAuditResult {
  const pkgPath = path.join(rootDir, "package.json");
  if (!fs.existsSync(pkgPath)) {
    return { declaredDependencies: 0, unusedDependencies: [] };
  }

  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8")) as {
    dependencies?: Record<string, string>;
  };
  const declared = Object.keys(pkg.dependencies ?? {});
  const cssRefs = scanCssImports(rootDir);
  const configRefs = scanConfigStringRefs(rootDir, declared);

  const unusedDependencies: string[] = [];
  for (const dep of declared) {
    if (
      IMPLICIT_RUNTIME_DEPS.has(dep) ||
      barePackageSpecifiers.has(dep) ||
      cssRefs.has(dep) ||
      configRefs.has(dep)
    ) {
      continue;
    }
    unusedDependencies.push(dep);
  }

  unusedDependencies.sort();
  return {
    declaredDependencies: declared.length,
    unusedDependencies,
  };
}
