import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { resetDbForTests } from "@/db";
import {
  compileMxLibraryXmlToPack,
  exportShapePackToMxLibraryXml,
  sanitizeAndOptimizeSvg,
} from "@/lib/shape-library";
import { inflateDrawioXmlNode } from "@/lib/shape-library/node-compiler";
import {
  renderStencilToSvgXml,
  scopeSvgBodyIds,
} from "@/features/notes/components/canvas/shapes/stencil-renderer";
import {
  SHAPE_PACK_FORMAT,
  SHAPE_PACK_VERSION,
  type ShapePackFile,
} from "@/features/notes/components/canvas/shapes/stencil-schema";
import {
  deleteCustomShapePack,
  getCompiledShapeCatalog,
  getCompiledShapePackById,
  getCustomShapePackById,
  listCustomShapePacks,
  upsertCustomShapePack,
} from "@/features/notes/server";

describe("PageWise Shape Library v2 — SVG sanitizer & codec", () => {
  it("strips dangerous tags/handlers and detects preserve vs tintable colorMode", () => {
    const monoRaw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
      <script>alert(1)</script>
      <metadata>inkscape bloat</metadata>
      <path d="M2 2h20v20H2z" fill="#000000" onclick="evil()"/>
    </svg>`;
    const mono = sanitizeAndOptimizeSvg(monoRaw);
    expect(mono).not.toBeNull();
    expect(mono!.colorMode).toBe("tintable");
    expect(mono!.svgBody).not.toContain("<script");
    expect(mono!.svgBody).not.toContain("onclick");
    expect(mono!.svgBody).not.toContain("<metadata");
    expect(mono!.svgBody).toContain("currentColor");

    const colorRaw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80">
      <defs><linearGradient id="g1"><stop offset="0%" stop-color="#326ce5"/></linearGradient></defs>
      <rect width="80" height="80" fill="url(#g1)"/>
    </svg>`;
    const color = sanitizeAndOptimizeSvg(colorRaw);
    expect(color).not.toBeNull();
    expect(color!.colorMode).toBe("preserve");
    expect(color!.svgBody).toContain("linearGradient");
  });

  it("scopes internal SVG defs IDs to prevent collisions across instances", () => {
    const body = `<defs><linearGradient id="gradA"></linearGradient></defs><rect fill="url(#gradA)"/><use href="#gradA"/>`;
    const scoped = scopeSvgBodyIds(body, "inst1");
    expect(scoped).toContain('id="inst1_gradA"');
    expect(scoped).toContain("url(#inst1_gradA)");
    expect(scoped).toContain('href="#inst1_gradA"');
  });

  it("decodes deflate-raw compressed draw.io <mxlibrary> and round-trips back to draw.io XML", () => {
    const mxGraph = `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><mxCell id="2" value="API" style="rounded=1;fillColor=#326ce5;strokeColor=#ffffff;" vertex="1" parent="1"><mxGeometry width="60" height="40" as="geometry"/></mxCell></root></mxGraphModel>`;
    const deflated = zlib
      .deflateRawSync(Buffer.from(encodeURIComponent(mxGraph), "utf8"))
      .toString("base64");
    const mxLibXml = `<mxlibrary title="Test Lib">${JSON.stringify([
      { xml: deflated, w: 60, h: 40, title: "API Gateway", aspect: "fixed" },
    ])}</mxlibrary>`;

    const compiled = compileMxLibraryXmlToPack(mxLibXml, {
      packId: "test-deflate",
      name: "Test Deflate",
      labelVi: "Test Deflate",
      labelEn: "Test Deflate",
      inflateRaw: inflateDrawioXmlNode,
    });
    expect(compiled.pack).not.toBeNull();
    expect(compiled.pack!.shapes).toHaveLength(1);
    expect(compiled.pack!.shapes[0].svgBody).toContain("#326ce5");

    // Round-trip export back to draw.io <mxlibrary> and re-import
    const exportedXml = exportShapePackToMxLibraryXml(compiled.pack!);
    expect(exportedXml).toContain("<mxlibrary");
    expect(exportedXml).toContain("data:image/svg+xml;base64,");

    const reimported = compileMxLibraryXmlToPack(exportedXml, {
      packId: "test-roundtrip",
      name: "Roundtrip",
      labelVi: "Roundtrip",
      labelEn: "Roundtrip",
    });
    expect(reimported.pack).not.toBeNull();
    expect(reimported.pack!.shapes).toHaveLength(1);
    expect(reimported.pack!.shapes[0].labelEn).toBe("API Gateway");

    const rendered = renderStencilToSvgXml({
      width: 60,
      height: 40,
      viewBox: reimported.pack!.shapes[0].viewBox,
      svgBody: reimported.pack!.shapes[0].svgBody,
      colorMode: reimported.pack!.shapes[0].colorMode,
      colors: { fill: "#fff", stroke: "#000" },
    });
    expect(rendered).toContain("<svg");
  });
});

describe("PageWise Shape Library — SQLite custom packs & compiled catalog", () => {
  let tmpDir: string;
  const origDataDir = process.env.PAGEWISE_DATA_DIR;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "pw-shape-packs-"));
    process.env.PAGEWISE_DATA_DIR = tmpDir;
    resetDbForTests();
  });

  afterEach(() => {
    resetDbForTests();
    if (origDataDir === undefined) delete process.env.PAGEWISE_DATA_DIR;
    else process.env.PAGEWISE_DATA_DIR = origDataDir;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("persists, updates, and deletes custom shape packs in SQLite", () => {
    const samplePack: ShapePackFile = {
      format: SHAPE_PACK_FORMAT,
      version: SHAPE_PACK_VERSION,
      id: "custom-arch-pack",
      name: "My Architecture Pack",
      group: "custom",
      category: {
        id: "custom_arch",
        labelVi: "Kiến trúc riêng",
        labelEn: "My Architecture",
        order: 300,
      },
      shapes: [
        {
          id: "custom-arch-pack:service",
          labelVi: "Dịch vụ",
          labelEn: "Service",
          defaultW: 96,
          defaultH: 64,
          keepAspect: true,
          viewBox: "0 0 96 64",
          svgBody: '<rect x="2" y="2" width="92" height="60" rx="8" fill="#326ce5"/>',
          colorMode: "preserve",
        },
      ],
    };

    const created = upsertCustomShapePack(samplePack);
    expect(created.id).toBe("custom-arch-pack");
    expect(listCustomShapePacks()).toHaveLength(1);

    const fetched = getCustomShapePackById("custom-arch-pack");
    expect(fetched.shapes[0].svgBody).toContain("#326ce5");

    const updated = upsertCustomShapePack({
      ...samplePack,
      name: "Updated Pack",
    });
    expect(updated.name).toBe("Updated Pack");
    expect(listCustomShapePacks()).toHaveLength(1);

    deleteCustomShapePack("custom-arch-pack");
    expect(listCustomShapePacks()).toHaveLength(0);
  });

  it("serves compiled local catalog and loads a gzipped pack on demand", () => {
    const catalog = getCompiledShapeCatalog();
    expect(catalog.totalPacks).toBeGreaterThanOrEqual(100);
    expect(catalog.totalShapes).toBeGreaterThan(30000);

    const k8s = getCompiledShapePackById("pwlib-kubernetes");
    expect(k8s.shapes.length).toBeGreaterThan(20);
    expect(k8s.shapes[0].svgBody).toBeTruthy();
  });
});
