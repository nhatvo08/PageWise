import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import {
  DRAWIO_GITHUB_STENCIL_CATALOG,
  DRAWIO_STENCIL_PATH_RE,
  compileDrawioStencilsXml,
  decodeDrawioInlineStencilAsync,
  parseShapePackImport,
} from "@/features/notes/components/canvas/shapes";
import {
  exportCanvasToDrawioXml,
  importDrawioXmlToCanvas,
} from "@/features/notes/components/canvas/canvas-drawio-interop";
import { importDrawioXmlAutoAsync } from "@/features/notes/components/canvas/engine/codec-drawio";

const SAMPLE_DRAWIO_STENCILS_XML = `
<shapes name="mxgraph.electrical.logic_gates">
  <shape name="AND Gate" h="60" w="100" aspect="fixed" strokewidth="inherit">
    <connections>
      <constraint x="0" y="0.25" perimeter="0" name="in1"/>
      <constraint x="0" y="0.75" perimeter="0" name="in2"/>
      <constraint x="1" y="0.5" perimeter="0" name="out"/>
    </connections>
    <background>
      <path>
        <move x="20" y="0"/>
        <line x="50" y="0"/>
        <arc rx="30" ry="30" x-axis-rotation="0" large-arc-flag="0" sweep-flag="1" x="50" y="60"/>
        <line x="20" y="60"/>
        <close/>
      </path>
    </background>
    <foreground>
      <fillstroke/>
      <save/>
      <strokecolor color="#ef4444"/>
      <dashed dashed="1"/>
      <path>
        <move x="0" y="15"/><line x="20" y="15"/>
        <move x="0" y="45"/><line x="20" y="45"/>
        <move x="80" y="30"/><line x="100" y="30"/>
      </path>
      <stroke/>
      <restore/>
    </foreground>
  </shape>
  <shape name="Status Node" h="80" w="80" aspect="variable">
    <foreground>
      <roundrect x="4" y="4" w="72" h="72" arcsize="20"/>
      <fillstroke/>
      <fillcolor color="#10b981"/>
      <ellipse x="25" y="25" w="30" h="30"/>
      <fill/>
    </foreground>
  </shape>
</shapes>`;

describe("jgraph/drawio native stencil engine and 2-way interop", () => {
  it("compiles official draw.io <shapes><shape> XML into validated ShapePackFile with anchors", () => {
    const compiled = compileDrawioStencilsXml(SAMPLE_DRAWIO_STENCILS_XML);
    expect(compiled.error).toBeUndefined();
    expect(compiled.pack).not.toBeNull();
    expect(compiled.pack!.shapes).toHaveLength(2);

    const gate = compiled.pack!.shapes[0];
    expect(gate.labelEn).toBe("AND Gate");
    expect(gate.keepAspect).toBe(true);
    expect(gate.viewBox).toBe("0 0 100 60");
    expect(gate.anchors).toHaveLength(3);
    expect(gate.anchors![0]).toMatchObject({ id: "in1", x: 0, y: 0.25 });
    expect(gate.primitives).toHaveLength(2);
    expect(gate.primitives![0].type).toBe("path");
    expect(gate.primitives![0].fill).toBe("$fill");
    expect(gate.primitives![1].stroke).toBe("#ef4444");
    expect(gate.primitives![1].strokeDash).toBeTruthy();

    const status = compiled.pack!.shapes[1];
    expect(status.keepAspect).toBe(false);
    expect(status.primitives!.map((p) => p.type)).toEqual(["rect", "ellipse"]);
    expect(status.primitives![1].fill).toBe("#10b981");
    expect(status.primitives![1].stroke).toBe("none");
  });

  it("auto-detects draw.io XML stencil files in parseShapePackImport", () => {
    const { result, error } = parseShapePackImport(
      SAMPLE_DRAWIO_STENCILS_XML,
      "logic_gates.xml"
    );
    expect(error).toBeUndefined();
    expect(result?.format).toBe("drawio-stencils");
    expect(result?.pack.shapes).toHaveLength(2);
  });

  it("decodes compressed inline shape=stencil(base64) inside .drawio diagrams", async () => {
    const shapeXml = `<shape name="StarBadge" w="100" h="100" aspect="fixed"><background><rect x="10" y="10" w="80" h="80"/></background><foreground><fillstroke/></foreground></shape>`;
    const b64 = deflateRawSync(Buffer.from(shapeXml, "utf8")).toString("base64");

    const direct = await decodeDrawioInlineStencilAsync(b64, "StarBadge");
    expect(direct?.primitives).toHaveLength(1);
    expect(direct?.primitives![0].type).toBe("rect");

    const mxfile = `<mxfile><diagram id="p1" name="Page 1"><mxGraphModel><root>
      <mxCell id="0"/><mxCell id="1" parent="0"/>
      <mxCell id="2" value="Custom Inline" style="shape=stencil(${b64});fillColor=#dbeafe;strokeColor=#2563eb;" vertex="1" parent="1">
        <mxGeometry x="40" y="50" width="100" height="100" as="geometry"/>
      </mxCell>
    </root></mxGraphModel></diagram></mxfile>`;

    const imported = await importDrawioXmlAutoAsync(mxfile, "t");
    expect(imported.data.nodes).toHaveLength(1);
    expect(imported.data.nodes[0].pwCustomStencil?.primitives).toHaveLength(1);
    expect(imported.data.nodes[0].pwCustomStencil?.primitives?.[0].type).toBe("rect");
    expect(imported.data.nodes[0].pwData?._drawioStencilB64).toBeUndefined();
  });

  it("round-trips custom stencil shapes, <object> metadata, and layers through .drawio XML", () => {
    const xml = exportCanvasToDrawioXml(
      {
        nodes: [
          {
            id: "n1",
            type: "text",
            x: 120,
            y: 80,
            width: 100,
            height: 100,
            text: "Sensor",
            pwShape: "iot:thermo",
            pwData: { owner: "ops-team", tier: "critical" },
            pwCustomStencil: {
              viewBox: "0 0 100 100",
              name: "Thermometer",
              primitives: [
                { type: "ellipse", cx: 50, cy: 50, rx: 40, ry: 40, fill: "$fill", stroke: "$stroke" },
              ],
              keepAspect: true,
            },
            pwStyle: { fill: "#fef3c7", stroke: "#d97706" },
          },
        ],
        edges: [],
      },
      "IoT"
    );

    expect(xml).toContain("image=data:image/svg+xml;base64,");
    expect(xml).toContain("<object ");
    expect(xml).toContain('owner="ops-team"');

    const reimported = importDrawioXmlToCanvas(xml, "re");
    expect(reimported.data.nodes).toHaveLength(1);
    const n = reimported.data.nodes[0];
    expect(n.pwCustomStencil?.primitives?.[0].type).toBe("ellipse");
    expect(n.pwData?.owner).toBe("ops-team");
    expect(n.pwData?.tier).toBe("critical");

    // Multi-layer draw.io XML import
    const layeredXml = `<mxfile><diagram id="p1" name="Layered"><mxGraphModel><root>
      <mxCell id="0"/>
      <mxCell id="1" value="Base" parent="0"/>
      <mxCell id="L2" value="Overlay" visible="0" style="locked=1;" parent="0"/>
      <mxCell id="3" value="Box" style="rounded=1;" vertex="1" parent="L2">
        <mxGeometry x="10" y="20" width="120" height="60" as="geometry"/>
      </mxCell>
    </root></mxGraphModel></diagram></mxfile>`;
    const layered = importDrawioXmlToCanvas(layeredXml, "lay");
    expect(layered.data.pwLayers).toHaveLength(2);
    expect(layered.data.pwLayers?.[1]).toMatchObject({
      id: "layer_L2",
      name: "Overlay",
      visible: false,
      locked: true,
    });
    expect(layered.data.nodes[0].pwLayerId).toBe("layer_L2");
  });

  it("parses real-world drawio-libs <mxlibrary title=...> with escaped mxGraphModel and CSS inline fills", () => {
    const k8sStyle = `<mxlibrary title="Kubernetes">${JSON.stringify([
      {
        title: "Pod",
        w: 64,
        h: 64,
        data: `data:image/svg+xml;base64,${Buffer.from(
          `<svg viewBox="0 0 1010 686.707"><rect x="49.991" y="211.8" width="400" height="300" style="fill:#3BAF29;stroke:#111"/></svg>`,
          "utf8"
        ).toString("base64")}`,
      },
      {
        title: "OSA Firewall",
        w: 64,
        h: 64,
        xml: `&lt;mxGraphModel&gt;&lt;root&gt;&lt;mxCell id="2" style="shape=image;image=data:image/svg+xml,${Buffer.from(
          `<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20" fill="none" stroke="#000"/></svg>`,
          "utf8"
        ).toString("base64")}"/&gt;&lt;/root&gt;&lt;/mxGraphModel&gt;`,
      },
    ])}</mxlibrary>`;

    const { result, error } = parseShapePackImport(k8sStyle, "kubernetes.xml");
    expect(error).toBeUndefined();
    expect(result?.format).toBe("drawio-mxlibrary");
    expect(result?.pack.shapes).toHaveLength(2);
    expect(result?.pack.shapes[0].svgBody).toContain("<rect");
    expect(result?.pack.shapes[0].svgBody).toContain("#3BAF29");
    expect(result?.pack.shapes[0].colorMode).toBe("preserve");
    expect(result?.pack.shapes[1].svgBody).toContain("<circle");
  });

  it("validates every curated GitHub jgraph/drawio-libs catalog path safely", () => {
    expect(DRAWIO_GITHUB_STENCIL_CATALOG.length).toBeGreaterThanOrEqual(8);
    for (const item of DRAWIO_GITHUB_STENCIL_CATALOG) {
      expect(DRAWIO_STENCIL_PATH_RE.test(item.path)).toBe(true);
      expect(item.path.includes("..")).toBe(false);
    }
    expect(DRAWIO_STENCIL_PATH_RE.test("../secret.xml")).toBe(false);
    expect(DRAWIO_STENCIL_PATH_RE.test("https://evil.com/x.xml")).toBe(false);
  });
});
