import { useId } from "react";
import { resolveShapeDefinition } from "@/core/shapes";
import type { CanvasNodeStyle, CanvasShapeParams, CanvasShapeType } from "@/contracts";
import {
  buildShapeDetailPaths,
  buildShapeSvgPath,
  getShapeStrokeDash,
} from "./canvas-shape-paths";
import { CanvasStencilSvg } from "./shapes/CanvasStencilSvg";

export {
  CANVAS_SHAPE_CATALOG,
  CANVAS_SHAPE_CATEGORIES,
  getShapeMeta,
  resolveShapeTextPadding,
  isStructuredTableShape,
  isSwimlaneOrContainerShape,
  type CanvasShapeCategory,
  type CanvasShapeMeta,
} from "./canvas-shape-catalog";

export {
  buildCylinderTopEllipse,
  buildShapeDetailPaths,
  buildShapeSvgPath,
  getShapeStrokeDash,
  getShapeTextPadding,
  type ShapeDetailPath,
} from "./canvas-shape-paths";

export function CanvasShapeSvg({
  shape,
  shapeParams,
  width,
  height,
  fill,
  fillGradient,
  gradientDir = "vertical",
  stroke,
  strokeWidth = 2,
  strokeDash,
  borderRadius = 12,
  shadow = false,
  shadowFilter,
  doubleBorder = false,
  glass = false,
  sketch = false,
  flipX = false,
  flipY = false,
}: {
  shape: CanvasShapeType;
  shapeParams?: CanvasShapeParams;
  width: number;
  height: number;
  fill: string;
  fillGradient?: string;
  gradientDir?: CanvasNodeStyle["gradientDir"];
  stroke: string;
  strokeWidth?: number;
  strokeDash?: CanvasNodeStyle["strokeDash"];
  borderRadius?: number;
  shadow?: boolean;
  shadowFilter?: string;
  doubleBorder?: boolean;
  glass?: boolean;
  sketch?: boolean;
  flipX?: boolean;
  flipY?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  if (shape === "plain_text") return null;

  const regDef = resolveShapeDefinition(shape);
  const dash = getShapeStrokeDash(strokeDash);

  // Declarative JSON stencil / pack shapes registered in `shapeRegistry`
  if ((regDef?.primitives && regDef.primitives.length > 0) || regDef?.svgBody) {
    return (
      <CanvasStencilSvg
        primitives={regDef.primitives}
        svgBody={regDef.svgBody}
        colorMode={regDef.colorMode}
        viewBox={regDef.viewBox || "0 0 100 100"}
        width={width}
        height={height}
        fill={fill}
        fillGradient={fillGradient}
        gradientDir={gradientDir}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDash={dash}
        keepAspect={regDef.keepAspect ?? true}
        shadow={shadow}
        shadowFilter={shadowFilter}
        glass={glass}
        sketch={sketch}
        flipX={flipX}
        flipY={flipY}
      />
    );
  }

  const d = regDef?.buildOutlinePath
    ? regDef.buildOutlinePath(
        width,
        height,
        borderRadius,
        shapeParams as Record<string, number | undefined> | undefined
      )
    : buildShapeSvgPath(shape, width, height, borderRadius, shapeParams);
  const details = regDef?.buildDetailPaths
    ? regDef.buildDetailPaths(
        width,
        height,
        shapeParams as Record<string, number | undefined> | undefined
      )
    : buildShapeDetailPaths(shape, width, height, shapeParams);
  const gradId = `pw-grad-${uid}`;
  const glassId = `pw-glass-${uid}`;
  const sketchId = `pw-sketch-${uid}`;

  const gradCoords =
    gradientDir === "horizontal"
      ? { x1: "0%", y1: "0%", x2: "100%", y2: "0%" }
      : gradientDir === "diagonal"
        ? { x1: "0%", y1: "0%", x2: "100%", y2: "100%" }
        : { x1: "0%", y1: "0%", x2: "0%", y2: "100%" };

  const effectiveFill = fillGradient ? `url(#${gradId})` : fill;
  const transformParts: string[] = [];
  if (flipX || flipY) {
    transformParts.push(
      `translate(${flipX ? width : 0}, ${flipY ? height : 0}) scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})`
    );
  }

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="pointer-events-none absolute inset-0 overflow-visible"
      style={
        shadowFilter
          ? { filter: shadowFilter }
          : shadow
            ? { filter: "drop-shadow(0 6px 14px rgba(0,0,0,0.16))" }
            : undefined
      }
    >
      <defs>
        {fillGradient && (
          <linearGradient id={gradId} {...gradCoords}>
            <stop offset="0%" stopColor={fill} />
            <stop offset="100%" stopColor={fillGradient} />
          </linearGradient>
        )}
        {glass && (
          <linearGradient id={glassId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
            <stop offset="48%" stopColor="#ffffff" stopOpacity="0.12" />
            <stop offset="52%" stopColor="#ffffff" stopOpacity="0" />
            <stop offset="100%" stopColor="#000000" stopOpacity="0.06" />
          </linearGradient>
        )}
        {sketch && (
          <filter id={sketchId} x="-6%" y="-6%" width="112%" height="112%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.035"
              numOctaves="2"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="2.2"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        )}
      </defs>

      <g
        transform={transformParts.length > 0 ? transformParts.join(" ") : undefined}
        filter={sketch ? `url(#${sketchId})` : undefined}
      >
        <path
          d={d}
          fill={effectiveFill}
          stroke={stroke}
          strokeWidth={strokeWidth}
          strokeDasharray={dash}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {doubleBorder && width > 20 && height > 20 && (
          <path
            d={
              regDef?.buildOutlinePath
                ? regDef.buildOutlinePath(
                    width - 10,
                    height - 10,
                    Math.max(0, borderRadius - 4),
                    shapeParams as Record<string, number | undefined> | undefined
                  )
                : buildShapeSvgPath(
                    shape,
                    width - 10,
                    height - 10,
                    Math.max(0, borderRadius - 4),
                    shapeParams
                  )
            }
            transform="translate(5, 5)"
            fill="none"
            stroke={stroke}
            strokeWidth={Math.max(1, strokeWidth * 0.75)}
            strokeDasharray={dash}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        )}
        {glass && (
          <path d={d} fill={`url(#${glassId})`} stroke="none" />
        )}
        {details.map((item, idx) => (
          <path
            key={idx}
            d={item.d}
            fill={item.fill ?? "none"}
            stroke={stroke}
            strokeOpacity={item.strokeOpacity}
            strokeWidth={Math.max(
              0.8,
              strokeWidth * (item.strokeWidthFactor ?? 1)
            )}
            strokeDasharray={item.dash ?? dash}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
      </g>
    </svg>
  );
}
