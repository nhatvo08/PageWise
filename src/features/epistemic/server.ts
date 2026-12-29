export {
  EPISTEMIC_MODES,
  INDEPENDENCE_EVENT_KINDS,
  INDEPENDENCE_SURFACES,
  aiEpistemicStructuredSchema,
  recordIndependenceEventSchema,
  runEpistemicAnalysisSchema,
  type CognitiveIndependenceSummary,
  type ContradictionMatch,
  type EpistemicAnalysisItem,
  type EpistemicFinding,
  type EpistemicMode,
  type EpistemicOverview,
  type IndependenceEventKind,
  type IndependenceSurface,
  type RecordIndependenceEventInput,
  type RunEpistemicAnalysisInput,
} from "./schemas";

export {
  analyzeArgumentDeterministically,
  detectMemoryContradictions,
} from "./contradiction-detector";

export {
  getCognitiveIndependenceSummary,
  recordCognitiveIndependenceEvent,
} from "./independence-service";

export {
  getEpistemicOverview,
  listEpistemicAnalyses,
  runEpistemicAnalysis,
} from "./analysis-service";

export { ensureEpistemicExporterRegistered } from "./exporter-plugin";
export { ensureEpistemicSlashCommandsRegistered } from "./slash-commands";
