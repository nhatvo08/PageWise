export { analyzeComplexityAndHygiene, countNonBlankNonCommentLines } from "./complexity";
export type {
  ComplexityAndHygieneAnalysis,
  ComplexityThresholds,
  FileSizeEntry,
  FunctionFinding,
  TypeEscapeFinding,
} from "./complexity";
export { analyzeDependencies } from "./dependencies";
export type { DependencyAuditResult } from "./dependencies";
export { analyzeCodeDuplication } from "./duplication";
export type { DuplicateBlock, DuplicationAnalysis } from "./duplication";
export { analyzeModuleGraph, collectFilesRecursive, toPosixRel } from "./graph";
export type {
  ExportedSymbol,
  ImportEdge,
  ModuleGraphAnalysis,
  ParsedSourceFile,
} from "./graph";
export { formatCodebaseAuditMarkdown } from "./report";
export type { CodebaseAuditBundle } from "./report";
