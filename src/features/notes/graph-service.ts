import { getDb, schema } from "@/db";
import { safeJsonParse } from "@/lib/utils";
import type {
  NoteCategory,
  VaultGraphData,
  VaultGraphEdge,
  VaultGraphNode,
} from "@/contracts";
import { normalizeNoteKey } from "./wikilink-parser";
import { ensureNoteLinksInitialized } from "./link-index-service";

export interface VaultGraphQuery {
  centerNoteId?: string | null;
  depth?: number;
  includeTags?: boolean;
  includeDocuments?: boolean;
  includeGhosts?: boolean;
  includeOrphans?: boolean;
}

export function buildVaultGraph(query: VaultGraphQuery = {}): VaultGraphData {
  ensureNoteLinksInitialized();
  const includeTags = query.includeTags ?? true;
  const includeDocuments = query.includeDocuments ?? true;
  const includeGhosts = query.includeGhosts ?? true;
  const includeOrphans = query.includeOrphans ?? true;
  const depth = Math.max(1, Math.min(3, query.depth ?? 1));

  const db = getDb();
  const noteRows = db
    .select({
      id: schema.notes.id,
      documentId: schema.notes.documentId,
      folderId: schema.notes.folderId,
      title: schema.notes.title,
      category: schema.notes.category,
      tagsJson: schema.notes.tagsJson,
      dailyDate: schema.notes.dailyDate,
      isPinned: schema.notes.isPinned,
    })
    .from(schema.notes)
    .all();

  const docRows = db
    .select({
      id: schema.documents.id,
      title: schema.documents.title,
    })
    .from(schema.documents)
    .all();

  const linkRows = db.select().from(schema.noteLinks).all();

  const nodeMap = new Map<string, VaultGraphNode>();
  const edgeMap = new Map<string, VaultGraphEdge>();
  const docMap = new Map(docRows.map((d) => [d.id, d]));

  const EDGE_PRIORITY: Record<VaultGraphEdge["type"], number> = {
    wikilink: 5,
    embed: 4,
    doc_attach: 3,
    doc_ref: 2,
    tag: 1,
  };

  const addEdge = (
    source: string,
    target: string,
    type: VaultGraphEdge["type"]
  ) => {
    if (source === target) return;
    // Canonical undirected pair key prevents duplicate edges & inflated degrees
    // when a note both [[wikilinks]] and ![[embeds]] the same target or links mutually.
    const key = source < target ? `${source}|${target}` : `${target}|${source}`;
    const existing = edgeMap.get(key);
    if (!existing) {
      edgeMap.set(key, { source, target, type });
    } else if (EDGE_PRIORITY[type] > EDGE_PRIORITY[existing.type]) {
      edgeMap.set(key, { source, target, type });
    }
  };

  // 1. Add all note nodes
  for (const n of noteRows) {
    const nodeId = `note:${n.id}`;
    nodeMap.set(nodeId, {
      id: nodeId,
      type: "note",
      label: n.title.trim() || "Untitled",
      degree: 0,
      folderId: n.folderId ?? null,
      documentId: n.documentId ?? null,
      category: n.category as NoteCategory,
      isPinned: Boolean(n.isPinned),
      isDaily: Boolean(n.dailyDate),
    });

    // Document attachment edge
    if (includeDocuments && n.documentId && docMap.has(n.documentId)) {
      const docNodeId = `doc:${n.documentId}`;
      if (!nodeMap.has(docNodeId)) {
        nodeMap.set(docNodeId, {
          id: docNodeId,
          type: "document",
          label: docMap.get(n.documentId)!.title,
          degree: 0,
          documentId: n.documentId,
        });
      }
      addEdge(nodeId, docNodeId, "doc_attach");
    }

    // Tag nodes & edges
    if (includeTags) {
      const tags = safeJsonParse<string[]>(n.tagsJson, []);
      for (const tg of tags) {
        const cleanTag = tg.trim();
        if (!cleanTag) continue;
        const tagNodeId = `tag:${cleanTag.toLowerCase()}`;
        if (!nodeMap.has(tagNodeId)) {
          nodeMap.set(tagNodeId, {
            id: tagNodeId,
            type: "tag",
            label: `#${cleanTag}`,
            degree: 0,
          });
        }
        addEdge(nodeId, tagNodeId, "tag");
      }
    }
  }

  // 2. Add wikilink / embed / doc_ref edges & ghost nodes
  for (const l of linkRows) {
    const srcNodeId = `note:${l.sourceNoteId}`;
    if (!nodeMap.has(srcNodeId)) continue;

    if (l.linkType === "wikilink" || l.linkType === "embed") {
      if (l.targetNoteId && nodeMap.has(`note:${l.targetNoteId}`)) {
        addEdge(
          srcNodeId,
          `note:${l.targetNoteId}`,
          l.linkType === "embed" ? "embed" : "wikilink"
        );
      } else if (includeGhosts && l.targetTitle.trim()) {
        const ghostKey = normalizeNoteKey(l.targetTitle);
        const ghostNodeId = `ghost:${ghostKey}`;
        if (!nodeMap.has(ghostNodeId)) {
          nodeMap.set(ghostNodeId, {
            id: ghostNodeId,
            type: "ghost",
            label: l.targetTitle.trim(),
            degree: 0,
          });
        }
        addEdge(
          srcNodeId,
          ghostNodeId,
          l.linkType === "embed" ? "embed" : "wikilink"
        );
      }
    } else if (
      includeDocuments &&
      l.linkType === "doc_ref" &&
      l.targetDocId &&
      docMap.has(l.targetDocId)
    ) {
      const docNodeId = `doc:${l.targetDocId}`;
      if (!nodeMap.has(docNodeId)) {
        nodeMap.set(docNodeId, {
          id: docNodeId,
          type: "document",
          label: docMap.get(l.targetDocId)!.title,
          degree: 0,
          documentId: l.targetDocId,
        });
      }
      addEdge(srcNodeId, docNodeId, "doc_ref");
    }
  }

  let edges = Array.from(edgeMap.values());
  let nodes = Array.from(nodeMap.values());

  // 3. Local Graph BFS filtering when centerNoteId is specified
  if (query.centerNoteId) {
    const startId = `note:${query.centerNoteId}`;
    if (!nodeMap.has(startId)) {
      return { nodes: [], edges: [] };
    }

    const adj = new Map<string, Set<string>>();
    for (const e of edges) {
      if (!adj.has(e.source)) adj.set(e.source, new Set());
      if (!adj.has(e.target)) adj.set(e.target, new Set());
      adj.get(e.source)!.add(e.target);
      adj.get(e.target)!.add(e.source);
    }

    const visited = new Set<string>([startId]);
    let frontier = [startId];
    for (let step = 0; step < depth; step++) {
      const nextFrontier: string[] = [];
      for (const cur of frontier) {
        const neighbors = adj.get(cur);
        if (!neighbors) continue;
        for (const nb of neighbors) {
          if (!visited.has(nb)) {
            visited.add(nb);
            nextFrontier.push(nb);
          }
        }
      }
      frontier = nextFrontier;
      if (frontier.length === 0) break;
    }

    nodes = nodes.filter((n) => visited.has(n.id));
    edges = edges.filter((e) => visited.has(e.source) && visited.has(e.target));
  }

  // Compute node degrees
  const degreeMap = new Map<string, number>();
  for (const e of edges) {
    degreeMap.set(e.source, (degreeMap.get(e.source) || 0) + 1);
    degreeMap.set(e.target, (degreeMap.get(e.target) || 0) + 1);
  }
  for (const n of nodes) {
    n.degree = degreeMap.get(n.id) || 0;
  }

  // Filter orphans if requested (never hide center node in local graph)
  if (!includeOrphans && !query.centerNoteId) {
    const keepIds = new Set(
      nodes.filter((n) => n.degree > 0).map((n) => n.id)
    );
    nodes = nodes.filter((n) => keepIds.has(n.id));
    edges = edges.filter((e) => keepIds.has(e.source) && keepIds.has(e.target));
  }

  return { nodes, edges };
}
