export {
  CLAIM_CHANGE_TYPES,
  CLAIM_STANCES,
  CLAIM_STATUSES,
  KNOWLEDGE_EDGE_RELATIONS,
  MEMORY_ENTITY_TYPES,
  READING_INTENTS,
  createClaimSchema,
  createKnowledgeEdgeSchema,
  noteRevisionActionSchema,
  reviseClaimSchema,
  upsertAcquisitionContextSchema,
  type AcquisitionContextItem,
  type ClaimChangeType,
  type ClaimItem,
  type ClaimRevisionItem,
  type ClaimStance,
  type ClaimStatus,
  type CreateClaimInput,
  type CreateKnowledgeEdgeInput,
  type KnowledgeEdgeItem,
  type KnowledgeEdgeRelation,
  type MemoryEntityType,
  type MemoryOverview,
  type NoteRevisionItem,
  type ReadingIntent,
  type ReviseClaimInput,
  type UpsertAcquisitionContextInput,
} from "./schemas";

export {
  createKnowledgeClaim,
  deleteKnowledgeClaim,
  listBeliefEvolutionTimeline,
  listKnowledgeClaims,
  reviseKnowledgeClaim,
} from "./claims-service";

export {
  captureNoteRevisionIfChanged,
  createManualNoteSnapshot,
  listNoteRevisions,
  restoreNoteRevision,
} from "./revisions-service";

export {
  createKnowledgeEdge,
  deleteKnowledgeEdge,
  getMemoryOverview,
  listAcquisitionContexts,
  listKnowledgeEdges,
  upsertAcquisitionContext,
} from "./graph-context-service";

export { ensureMemoryExporterRegistered } from "./exporter-plugin";
