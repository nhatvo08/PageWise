import { describe, expect, it } from "vitest";
import type { JsonCanvasData } from "@/contracts";
import { jsonCanvasDataSchema } from "@/features/notes/server";
import {
  addSecondaryPage,
  duplicateCanvasPageById,
  reorderCanvasPage,
  updatePageCamera,
} from "@/features/notes/components/canvas/canvas-pages";
import {
  buildExtendedCanvasTemplate,
  type ExtendedCanvasTemplateId,
} from "@/features/notes/components/canvas/canvas-templates";
import { canvasToSvgStringV2 } from "@/features/notes/components/canvas/canvas-export-v2";
import {
  buildInteractiveHtmlViewer,
  embedMetadataInSvg,
  extractMetadataFromSvg,
} from "@/features/notes/components/canvas/engine/export-html";
import {
  exportCanvasToDrawioXml,
  importDrawioXmlToCanvas,
} from "@/features/notes/components/canvas/canvas-drawio-interop";

describe("Canvas Completeness & Regression Audit", () => {
  it("deep-clones nested node/edge extensions across page duplication, camera persistence, and reordering", () => {
    let data: JsonCanvasData = {
      nodes: [
        {
          id: "n1",
          type: "text",
          x: 10,
          y: 20,
          width: 240,
          height: 140,
          text: "Root %owner%",
          pwShape: "star",
          pwShapeParams: { points: 6, innerRadius: 0.45 },
          pwTags: ["core", "v2"],
          pwData: { owner: "An" },
          pwTableData: {
            rows: [
              ["Col A", "Col B"],
              ["1", "2"],
            ],
            colWidths: [120, 120],
            headerRow: true,
          },
          pwCustomStencil: {
            svgPath: "M 0 0 L 10 10",
            viewBox: "0 0 24 24",
            name: "Custom",
          },
        },
      ],
      edges: [
        {
          id: "e1",
          fromNode: "n1",
          toNode: "n1",
          pwTags: ["flow"],
          pwData: { weight: "high" },
        },
      ],
    };

    data = addSecondaryPage(data, "p2", "Details");
    data = updatePageCamera(data, "p2", { x: 150, y: -40, zoom: 1.4 });
    expect(data.pwPages?.[0].camera).toEqual({ x: 150, y: -40, zoom: 1.4 });

    // Duplicate Page 1 and mutate the original's nested fields
    data = duplicateCanvasPageById(data, "page_1", "p3", "(Copy)");
    const copy = data.pwPages?.find((p) => p.id === "p3");
    if (!copy) throw new Error("Expected duplicated page p3");
    data.nodes[0].pwShapeParams!.points = 10;
    data.nodes[0].pwTags!.push("mutated");
    data.nodes[0].pwData!.owner = "Changed";
    data.nodes[0].pwTableData!.rows[1][0] = "999";
    data.nodes[0].pwCustomStencil!.name = "Changed";
    data.edges[0].pwTags!.push("mutated");
    data.edges[0].pwData!.weight = "low";

    expect(copy.nodes[0].pwShapeParams?.points).toBe(6);
    expect(copy.nodes[0].pwTags).toEqual(["core", "v2"]);
    expect(copy.nodes[0].pwData?.owner).toBe("An");
    expect(copy.nodes[0].pwTableData?.rows[1][0]).toBe("1");
    expect(copy.nodes[0].pwCustomStencil?.name).toBe("Custom");
    expect(copy.edges[0].pwTags).toEqual(["flow"]);
    expect(copy.edges[0].pwData?.weight).toBe("high");

    // Reorder page 3 (index 2) to root (index 0)
    const reordered = reorderCanvasPage(data, 2, 0);
    expect(reordered.pwPageMeta?.id).toBe("p3");
    expect(reordered.nodes[0].pwData?.owner).toBe("An");
    expect(reordered.pwPages).toHaveLength(2);
    expect(jsonCanvasDataSchema.safeParse(reordered).success).toBe(true);
  });

  it("extracts lossless JSON Canvas metadata from SVG including escaped CDATA sequences", () => {
    const raw: JsonCanvasData = {
      nodes: [
        {
          id: "s1",
          type: "text",
          x: 0,
          y: 0,
          width: 180,
          height: 80,
          text: "Tricky ]]> text",
        },
      ],
      edges: [],
    };
    const svg = embedMetadataInSvg(`<svg xmlns="http://www.w3.org/2000/svg"></svg>`, raw);
    const extracted = extractMetadataFromSvg(svg);
    expect(extracted).not.toBeNull();
    expect(extracted?.nodes[0].text).toBe("Tricky ]]> text");
    expect(extractMetadataFromSvg("<svg></svg>")).toBeNull();
    expect(extractMetadataFromSvg('<svg><metadata id="pagewise-canvas-source"><![CDATA[{bad}]]></metadata></svg>')).toBeNull();
  });

  it("escapes page titles safely in interactive HTML viewer without innerHTML XSS", () => {
    const xssTitle = `<img src=x onerror=alert(1)>`;
    const html = buildInteractiveHtmlViewer(
      "Title",
      [{ id: "p1", title: xssTitle, svg: "<svg></svg>" }],
      { nodes: [], edges: [] }
    );
    expect(html).not.toContain("tabs.innerHTML = pages.map");
    expect(html).toContain("b.textContent = p.title");
  });

  it("renders rich pwTableData, text styles, shadows, icon badges, external labels, and filters hidden tags/collapsed nodes in SVG v2", () => {
    const data: JsonCanvasData = {
      pwHiddenTags: ["secret"],
      pwPageMeta: { id: "p_arch", title: "SystemPage" },
      nodes: [
        {
          id: "tbl1",
          type: "text",
          x: 0,
          y: 0,
          width: 280,
          height: 150,
          pwShape: "rounded",
          pwTableData: {
            headerRow: true,
            colWidths: [140, 140],
            rows: [
              ["Service", "Owner"],
              ["API", "%page% / %title%"],
            ],
          },
          pwStyle: {
            shadow: true,
            fontFamily: "mono",
            fontStyle: "italic",
            textDecoration: "underline",
            iconBadge: "🚀",
          },
        },
        {
          id: "ext1",
          type: "text",
          x: 340,
          y: 0,
          width: 120,
          height: 60,
          text: "Outside Label",
          pwShape: "diamond",
          pwStyle: { labelPosition: "bottom", fontFamily: "serif" },
        },
        {
          id: "hid1",
          type: "text",
          x: 500,
          y: 0,
          width: 100,
          height: 60,
          text: "HiddenByTag",
          pwTags: ["secret"],
        },
        {
          id: "grp_c",
          type: "group",
          x: 0,
          y: 220,
          width: 200,
          height: 120,
          pwCollapsed: true,
          label: "Collapsed",
        },
        {
          id: "child_h",
          type: "text",
          x: 20,
          y: 250,
          width: 100,
          height: 40,
          text: "CollapsedChild",
          pwParentId: "grp_c",
        },
      ],
      edges: [
        { id: "e_hid", fromNode: "tbl1", toNode: "hid1", label: "ShouldHide" },
      ],
    };

    const svg = canvasToSvgStringV2(data, new Map(), {
      isDark: false,
      canvasTitle: "ArchBoard",
    });
    expect(svg).toContain("Service");
    expect(svg).toContain("SystemPage / ArchBoard");
    expect(svg).toContain("feDropShadow");
    expect(svg).toContain("🚀");
    expect(svg).toContain("Outside Label");
    expect(svg).not.toContain("HiddenByTag");
    expect(svg).not.toContain("CollapsedChild");
    expect(svg).not.toContain("ShouldHide");
  });

  it("round-trips multi-page draw.io XML preserving separate pages, pwParentId, and edge styling", () => {
    const data: JsonCanvasData = {
      pwPageMeta: { id: "page_1", title: "Overview" },
      nodes: [
        { id: "g1", type: "group", x: 100, y: 100, width: 400, height: 260, label: "Backend" },
        { id: "a", type: "text", x: 140, y: 160, width: 120, height: 60, text: "API", pwParentId: "g1" },
        { id: "b", type: "text", x: 320, y: 160, width: 120, height: 60, text: "DB", pwShape: "cylinder", pwParentId: "g1" },
      ],
      edges: [
        {
          id: "e1",
          fromNode: "a",
          toNode: "b",
          label: "SQL",
          color: "#dc2626",
          pwStrokeWidth: 3,
          pwFontSize: 12,
          pwLineStyle: "dotted",
          pwFromArrow: "erd_only_one",
          pwToArrow: "erd_zero_many",
          pwPathStyle: "orthogonal",
        },
      ],
      pwPages: [
        {
          id: "page_2",
          title: "Frontend",
          nodes: [
            { id: "f1", type: "text", x: 50, y: 50, width: 160, height: 70, text: "Web App" },
          ],
          edges: [],
        },
      ],
    };

    const xml = exportCanvasToDrawioXml(data, "MultiPage");
    const imported = importDrawioXmlToCanvas(xml, "rt");
    expect(imported.data.pwPageMeta?.title).toBe("Overview");
    expect(imported.data.nodes).toHaveLength(3);
    expect(imported.data.pwPages).toHaveLength(1);
    expect(imported.data.pwPages?.[0].title).toBe("Frontend");
    expect(imported.data.pwPages?.[0].nodes).toHaveLength(1);
    expect(imported.data.pwPages?.[0].nodes[0].text).toBe("Web App");

    // Child keeps pwParentId and absolute coordinates match
    const grp = imported.data.nodes.find((n) => n.type === "group");
    const api = imported.data.nodes.find((n) => n.text === "API");
    expect(grp).toBeDefined();
    expect(api?.pwParentId).toBe(grp?.id);
    expect(api?.x).toBe(140);
    expect(api?.y).toBe(160);

    // Edge style & arrows preserved
    const edge = imported.data.edges[0];
    expect(edge.color).toBe("#dc2626");
    expect(edge.pwStrokeWidth).toBe(3);
    expect(edge.pwFontSize).toBe(12);
    expect(edge.pwLineStyle).toBe("dotted");
    expect(edge.pwFromArrow).toBe("erd_only_one");
    expect(edge.pwToArrow).toBe("erd_zero_many");
  });

  it("generates all 9 canvas templates cleanly passing Zod validation", () => {
    const ids: ExtendedCanvasTemplateId[] = [
      "concept_map",
      "comparison",
      "cornell",
      "flowchart",
      "mindmap",
      "architecture",
      "swimlane",
      "uml_class_diagram",
      "erd_schema",
    ];
    let seq = 0;
    const mk = (p: string) => `${p}_${++seq}`;
    for (const id of ids) {
      const tpl = buildExtendedCanvasTemplate(id, "vi", { x: 0, y: 0 }, mk);
      expect(tpl.nodes.length).toBeGreaterThan(0);
      expect(jsonCanvasDataSchema.safeParse(tpl).success).toBe(true);
    }
  });
});
