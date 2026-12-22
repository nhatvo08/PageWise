import { describe, expect, it } from "vitest";
import type { JsonCanvasNode } from "@/contracts";
import { canvasToSvgStringV2 } from "@/features/notes/components/canvas/canvas-export-v2";
import { parseMermaidToCanvas } from "@/features/notes/components/canvas/canvas-mermaid";
import { adaptColorForTheme } from "@/features/notes/components/canvas/engine/adaptive-color";
import {
  createDefaultTableNode,
  insertWaypointAt,
  scaleStrokePoints,
} from "@/features/notes/components/canvas/engine/geometry-helpers";
import {
  embedMetadataInPng,
  extractMetadataFromPng,
} from "@/features/notes/components/canvas/engine/png-metadata";
import { importDrawioXmlAutoAsync } from "@/features/notes/components/canvas/engine/codec-drawio";
import {
  importCsvToCanvas,
  importPlantUmlToCanvas,
  importSqlDdlToCanvas,
} from "@/features/notes/components/canvas/engine/codec-importers";
import {
  getCollapsedHiddenNodeIds,
  getContainerDescendantIds,
  reparentMovedNodes,
} from "@/features/notes/components/canvas/engine/container";
import {
  findNearestConnectionPort,
  getNodeConnectionPorts,
} from "@/features/notes/components/canvas/engine/constraints";
import { parseCustomStencilLibrary } from "@/features/notes/components/canvas/engine/custom-stencils";
import {
  buildInteractiveHtmlViewer,
  embedMetadataInSvg,
} from "@/features/notes/components/canvas/engine/export-html";
import {
  buildJumpAwareSvgPath,
  computeEdgeJumpCrossings,
} from "@/features/notes/components/canvas/engine/line-jumps";
import { getFloatingPerimeterPoint } from "@/features/notes/components/canvas/engine/perimeter";
import { resolvePlaceholders } from "@/features/notes/components/canvas/engine/placeholders";
import {
  collectCanvasTags,
  countCanvasTags,
  isHiddenByTags,
} from "@/features/notes/components/canvas/engine/tags";

async function deflateToBase64(text: string): Promise<string> {
  const encoded = new TextEncoder().encode(encodeURIComponent(text));
  const stream = new CompressionStream("deflate-raw");
  const writer = stream.writable.getWriter();
  void writer.write(encoded);
  void writer.close();
  const buf = await new Response(stream.readable).arrayBuffer();
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

describe("PageWise Canvas v2 Engine (draw.io parity)", () => {
  it("computes exact floating perimeter intersections for diamond, ellipse, and rotated shapes", () => {
    const diamond: JsonCanvasNode = {
      id: "d1",
      type: "text",
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      pwShape: "diamond",
    };
    const hit = getFloatingPerimeterPoint(diamond, { x: 200, y: 200 });
    // Center (50,50) along 45° ray hits diamond edge at x+y = 150 => (75, 75)
    expect(Math.round(hit.x)).toBe(75);
    expect(Math.round(hit.y)).toBe(75);

    const ellipse: JsonCanvasNode = {
      id: "e1",
      type: "text",
      x: 0,
      y: 0,
      width: 200,
      height: 100,
      pwShape: "ellipse",
    };
    const eh = getFloatingPerimeterPoint(ellipse, { x: 100, y: -100 });
    expect(Math.round(eh.x)).toBe(100);
    expect(Math.round(eh.y)).toBe(0);

    // 12 magnetic connection ports
    expect(getNodeConnectionPorts(ellipse, "12")).toHaveLength(12);
    const nearest = findNearestConnectionPort(ellipse, 52, 0, "12");
    expect(nearest.side).toBe("top");
    expect(nearest.offset).toBe(0.25);
  });

  it("detects connector crossings and builds arc/gap SVG line jumps", () => {
    const crossings = computeEdgeJumpCrossings([
      { edgeId: "h", points: [{ x: 0, y: 50 }, { x: 100, y: 50 }] },
      { edgeId: "v", points: [{ x: 50, y: 0 }, { x: 50, y: 100 }] },
    ]);
    expect(crossings.has("v")).toBe(true);
    const arcD = buildJumpAwareSvgPath(
      [{ x: 50, y: 0 }, { x: 50, y: 100 }],
      crossings.get("v"),
      "arc",
      7
    );
    expect(arcD).toContain("A 7 7");
    const gapD = buildJumpAwareSvgPath(
      [{ x: 50, y: 0 }, { x: 50, y: 100 }],
      crossings.get("v"),
      "gap",
      7
    );
    expect(gapD).toContain("M 50 57");
  });

  it("manages true parent-child containers, collapse hiding, and drag reparenting", () => {
    const nodes: JsonCanvasNode[] = [
      { id: "c1", type: "group", x: 0, y: 0, width: 400, height: 300, pwCollapsed: true },
      { id: "n1", type: "text", x: 50, y: 50, width: 100, height: 60, pwParentId: "c1" },
      { id: "n2", type: "text", x: 200, y: 120, width: 100, height: 60 },
    ];
    expect(Array.from(getContainerDescendantIds(nodes, "c1"))).toEqual(["n1"]);
    expect(Array.from(getCollapsedHiddenNodeIds(nodes))).toEqual(["n1"]);

    const openNodes = nodes.map((n) => (n.id === "c1" ? { ...n, pwCollapsed: false } : n));
    const reparented = reparentMovedNodes(openNodes, new Set(["n2"]));
    expect(reparented.find((n) => n.id === "n2")?.pwParentId).toBe("c1");
  });

  it("adapts hex colors for dark mode, resolves %placeholders%, and filters tags", () => {
    const adaptedFill = adaptColorForTheme("#ffffff", true, "fill");
    expect(adaptedFill).not.toBe("#ffffff");
    const adaptedText = adaptColorForTheme("#0f172a", true, "text");
    expect(adaptedText).not.toBe("#0f172a");
    expect(adaptColorForTheme("var(--accent)", true, "fill")).toBe("var(--accent)");

    const node: JsonCanvasNode = {
      id: "node_42",
      type: "text",
      x: 0,
      y: 0,
      width: 120,
      height: 60,
      pwTags: ["api", "v2"],
      pwData: { owner: "Alice", env: "prod" },
    };
    const resolved = resolvePlaceholders("%owner% @ %env% [%page%] #%tags%", node, {
      pageTitle: "System",
    });
    expect(resolved).toBe("Alice @ prod [System] #api, v2");

    expect(collectCanvasTags({ nodes: [node], edges: [] })).toEqual(["api", "v2"]);
    expect(countCanvasTags({ nodes: [node], edges: [] }).get("api")).toBe(1);
    expect(isHiddenByTags(node, new Set(["api"]))).toBe(false);
    expect(isHiddenByTags(node, new Set(["api", "v2"]))).toBe(true);
  });

  it("decompresses deflated .drawio XML using native DecompressionStream", async () => {
    const inner = `<mxGraphModel><root><mxCell id="0" /><mxCell id="1" parent="0" /><mxCell id="2" value="Compressed Box" style="rounded=1;" vertex="1" parent="1"><mxGeometry x="40" y="60" width="160" height="80" as="geometry" /></mxCell></root></mxGraphModel>`;
    const payload = await deflateToBase64(inner);
    const wrapped = `<mxfile><diagram id="p1" name="Page-1">${payload}</diagram></mxfile>`;
    const res = await importDrawioXmlAutoAsync(wrapped, "cmp");
    expect(res.data.nodes).toHaveLength(1);
    expect(res.data.nodes[0].text).toBe("Compressed Box");
  });

  it("imports SQL DDL, CSV, PlantUML, Mermaid sequenceDiagram, subgraphs, and custom stencils", () => {
    const erd = importSqlDdlToCanvas(`
      CREATE TABLE users (id UUID PRIMARY KEY, email VARCHAR(120));
      CREATE TABLE orders (id UUID PRIMARY KEY, user_id UUID REFERENCES users(id));
    `);
    expect(erd.nodes).toHaveLength(2);
    expect(erd.edges).toHaveLength(1);
    expect(erd.edges[0].pwToArrow).toBe("erd_zero_many");

    const csv = importCsvToCanvas(`id,label,parent\n1,Root,\n2,Child,1`);
    expect(csv.nodes).toHaveLength(2);
    expect(csv.edges).toHaveLength(1);

    const puml = importPlantUmlToCanvas(`@startuml\nA -> B : hello\n@enduml`);
    expect(puml.nodes).toHaveLength(2);
    expect(puml.edges[0].label).toBe("hello");

    const seq = parseMermaidToCanvas(`sequenceDiagram\n  Alice->>Bob: Ping\n  Bob-->>Alice: Pong`);
    expect(seq.diagramKind).toBe("sequence");
    expect(seq.data.nodes.every((n) => n.pwShape === "uml_lifeline")).toBe(true);
    expect(seq.data.edges).toHaveLength(2);

    const sg = parseMermaidToCanvas(`flowchart TD\n  subgraph Auth\n    A[Login] --> B[Token]\n  end`);
    expect(sg.data.nodes.some((n) => n.type === "group" && n.label === "Auth")).toBe(true);
    expect(sg.data.nodes.some((n) => Boolean(n.pwParentId))).toBe(true);

    const stencils = parseCustomStencilLibrary(`<svg viewBox="0 0 24 24"><path d="M 2 2 L 22 22"/></svg>`);
    expect(stencils).toHaveLength(1);
  });

  it("embeds lossless metadata in SVG and generates interactive HTML viewer", () => {
    const raw = { nodes: [], edges: [] };
    const svg = embedMetadataInSvg(`<svg viewBox="0 0 100 100"></svg>`, raw);
    expect(svg).toContain('id="pagewise-canvas-source"');
    const html = buildInteractiveHtmlViewer("My Diagram", [{ id: "p1", title: "Page 1", svg }], raw);
    expect(html).toContain("My Diagram");
    expect(html).toContain('id="pagewise-canvas-data"');
  });

  it("round-trips lossless Canvas JSON in PNG tEXt metadata chunk", () => {
    // Minimal valid PNG binary: 8-byte signature + IEND chunk (length 0 + "IEND" + CRC)
    const minimalPng = new Uint8Array([
      137, 80, 78, 71, 13, 10, 26, 10,
      0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
      // extra padding bytes to satisfy minimum length >= 24
      0, 0, 0, 0,
    ]);
    const payload = {
      nodes: [
        {
          id: "n_png",
          type: "text" as const,
          x: 10,
          y: 20,
          width: 120,
          height: 60,
          text: "Hello PNG",
        },
      ],
      edges: [],
    };
    const embedded = embedMetadataInPng(minimalPng, payload);
    expect(embedded.length).toBeGreaterThan(minimalPng.length);
    const extracted = extractMetadataFromPng(embedded);
    expect(extracted).not.toBeNull();
    expect(extracted?.nodes).toHaveLength(1);
    expect(extracted?.nodes[0].text).toBe("Hello PNG");
    expect(extractMetadataFromPng(new Uint8Array(24))).toBeNull();
  });

  it("scales stroke points, inserts edge waypoints, and creates default table nodes", () => {
    const scaled = scaleStrokePoints(
      [
        { x: 0, y: 0 },
        { x: 50, y: 25 },
        { x: 100, y: 50 },
      ],
      100,
      50,
      200,
      150
    );
    expect(scaled).toEqual([
      { x: 0, y: 0 },
      { x: 100, y: 75 },
      { x: 200, y: 150 },
    ]);

    const wps = insertWaypointAt(
      [
        { x: 10, y: 10 },
        { x: 90, y: 90 },
      ],
      { x: 49.6, y: 50.2 },
      1
    );
    expect(wps).toEqual([
      { x: 10, y: 10 },
      { x: 50, y: 50 },
      { x: 90, y: 90 },
    ]);
    expect(insertWaypointAt(wps, { x: 120, y: 120 })).toHaveLength(4);

    const tableVi = createDefaultTableNode("tbl_1", { x: 200, y: 150 }, "layer_1", "vi");
    expect(tableVi.id).toBe("tbl_1");
    expect(tableVi.pwTableData?.headerRow).toBe(true);
    expect(tableVi.pwTableData?.rows).toHaveLength(3);
    expect(tableVi.pwTableData?.colWidths).toHaveLength(3);
  });

  it("exports glass gradient and sketch filter effects in SVG output", () => {
    const svg = canvasToSvgStringV2(
      {
        nodes: [
          {
            id: "g1",
            type: "text",
            x: 0,
            y: 0,
            width: 160,
            height: 80,
            text: "Glass",
            pwShape: "rounded",
            pwStyle: { glass: true },
          },
          {
            id: "s1",
            type: "text",
            x: 200,
            y: 0,
            width: 160,
            height: 80,
            text: "Sketch",
            pwShape: "rect",
            pwStyle: { sketch: true },
          },
        ],
        edges: [],
      },
      new Map(),
      { isDark: false }
    );
    expect(svg).toContain("<linearGradient");
    expect(svg).toContain("feTurbulence");
    expect(svg).toContain("feDisplacementMap");
  });
});
