"use client";

import { useId, useMemo } from "react";
import type { ShapePrimitive } from "@/core/shapes";
import { sanitizeSvgMarkup } from "@/lib/security/client-sanitize";
import {
  resolvePrimitiveAttrs,
  scopeSvgBodyIds,
  type StencilColorContext,
} from "./stencil-renderer";

export function CanvasStencilSvg({
  primitives,
  svgBody,
  colorMode,
  svgPath,
  viewBox = "0 0 100 100",
  width,
  height,
  fill,
  fillGradient,
  gradientDir = "vertical",
  stroke,
  bg,
  text,
  accent,
  strokeWidth = 1.8,
  strokeDash,
  keepAspect = true,
  shadow = false,
  shadowFilter,
  glass = false,
  sketch = false,
  flipX = false,
  flipY = false,
  className = "pointer-events-none absolute inset-0 overflow-visible",
}: {
  primitives?: readonly ShapePrimitive[];
  svgBody?: string;
  colorMode?: "preserve" | "tintable";
  svgPath?: string;
  viewBox?: string;
  width?: number;
  height?: number;
  fill: string;
  fillGradient?: string;
  gradientDir?: "vertical" | "horizontal" | "diagonal";
  stroke: string;
  bg?: string;
  text?: string;
  accent?: string;
  strokeWidth?: number;
  strokeDash?: string;
  keepAspect?: boolean;
  shadow?: boolean;
  shadowFilter?: string;
  glass?: boolean;
  sketch?: boolean;
  flipX?: boolean;
  flipY?: boolean;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const scopedSvgBody = useMemo(
    () =>
      svgBody
        ? sanitizeSvgMarkup(scopeSvgBodyIds(svgBody, `pw_${uid}`))
        : undefined,
    [svgBody, uid]
  );
  const gradId = `pw-st-grad-${uid}`;
  const glassId = `pw-st-glass-${uid}`;
  const sketchId = `pw-st-sketch-${uid}`;
  const gradCoords =
    gradientDir === "horizontal"
      ? { x1: "0%", y1: "0%", x2: "100%", y2: "0%" }
      : gradientDir === "diagonal"
        ? { x1: "0%", y1: "0%", x2: "100%", y2: "100%" }
        : { x1: "0%", y1: "0%", x2: "0%", y2: "100%" };
  const effectiveFill = fillGradient ? `url(#${gradId})` : fill;
  const ctx: StencilColorContext = {
    fill: effectiveFill,
    stroke,
    bg,
    text,
    accent,
    strokeWidth,
    strokeDash,
  };
  const flipTransform =
    flipX || flipY
      ? `translate(${flipX ? width ?? 100 : 0}, ${flipY ? height ?? 100 : 0}) scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})`
      : undefined;

  return (
    <svg
      width={width}
      height={height}
      viewBox={viewBox}
      preserveAspectRatio={keepAspect ? "xMidYMid meet" : "none"}
      className={className}
      style={
        shadowFilter
          ? { filter: shadowFilter }
          : shadow
            ? { filter: "drop-shadow(0 6px 14px rgba(0,0,0,0.16))" }
            : undefined
      }
    >
      {(fillGradient || glass || sketch) && (
        <defs>
          {fillGradient && (
            <linearGradient id={gradId} {...gradCoords}>
              <stop offset="0%" stopColor={fill} />
              <stop offset="100%" stopColor={fillGradient} />
            </linearGradient>
          )}
          {glass && (
            <linearGradient id={glassId} x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.42" />
              <stop offset="48%" stopColor="#ffffff" stopOpacity="0.1" />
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
      )}
      <g transform={flipTransform} filter={sketch ? `url(#${sketchId})` : undefined}>
        {scopedSvgBody ? (
          <g
            style={colorMode === "tintable" ? { color: stroke } : undefined}
            fill={colorMode === "tintable" ? stroke : undefined}
            dangerouslySetInnerHTML={{ __html: scopedSvgBody }}
          />
        ) : primitives && primitives.length > 0
          ? primitives.map((prim, idx) => {
              const a = resolvePrimitiveAttrs(prim, ctx);
              switch (prim.type) {
                case "path":
                  return <path key={idx} d={prim.d} {...a} />;
                case "rect":
                  return (
                    <rect
                      key={idx}
                      x={prim.x}
                      y={prim.y}
                      width={prim.width}
                      height={prim.height}
                      rx={prim.rx}
                      ry={prim.ry}
                      {...a}
                    />
                  );
                case "ellipse":
                  return (
                    <ellipse
                      key={idx}
                      cx={prim.cx}
                      cy={prim.cy}
                      rx={prim.rx}
                      ry={prim.ry}
                      {...a}
                    />
                  );
                case "polygon":
                  return <polygon key={idx} points={prim.points} {...a} />;
                case "polyline":
                  return <polyline key={idx} points={prim.points} {...a} />;
                case "line":
                  return (
                    <line
                      key={idx}
                      x1={prim.x1}
                      y1={prim.y1}
                      x2={prim.x2}
                      y2={prim.y2}
                      {...a}
                    />
                  );
              }
            })
          : svgPath && (
              <path
                d={svgPath}
                fill={effectiveFill}
                stroke={stroke}
                strokeWidth={strokeWidth}
                strokeDasharray={strokeDash}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            )}
        {glass && (
          <rect
            x="0"
            y="0"
            width="100%"
            height="100%"
            fill={`url(#${glassId})`}
            stroke="none"
          />
        )}
      </g>
    </svg>
  );
}
