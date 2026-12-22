"use client";

import type { JsonCanvasNode } from "@/contracts";
import { CanvasShapeSvg, getShapeStrokeDash } from "./canvas-shapes";
import { CanvasStencilSvg } from "./shapes/CanvasStencilSvg";

interface CanvasNodeBackgroundProps {
  node: JsonCanvasNode;
  effectiveHeight: number;
  customFill: string;
  customStroke: string;
  hasCustomShape: boolean;
}

export function CanvasNodeBackground({ node, effectiveHeight, customFill, customStroke, hasCustomShape }: CanvasNodeBackgroundProps) {
  return (
    <>
      {/* Vector Shape or Custom Stencil SVG Background */}
      {node.pwCustomStencil ? (
        <CanvasStencilSvg
          primitives={node.pwCustomStencil.primitives}
          svgBody={node.pwCustomStencil.svgBody}
          colorMode={node.pwCustomStencil.colorMode}
          svgPath={node.pwCustomStencil.svgPath}
          viewBox={node.pwCustomStencil.viewBox}
          width={node.width}
          height={effectiveHeight}
          fill={customFill}
          fillGradient={node.pwStyle?.fillGradient}
          gradientDir={node.pwStyle?.gradientDir}
          stroke={customStroke}
          strokeWidth={node.pwStyle?.strokeWidth ?? 1.8}
          strokeDash={getShapeStrokeDash(node.pwStyle?.strokeDash)}
          keepAspect={node.pwCustomStencil.keepAspect ?? true}
          shadow={node.pwStyle?.shadow}
          shadowFilter={
            node.pwStyle?.shadow &&
            (node.pwStyle.shadowColor ||
              node.pwStyle.shadowBlur !== undefined ||
              node.pwStyle.shadowOffsetX !== undefined ||
              node.pwStyle.shadowOffsetY !== undefined)
              ? `drop-shadow(${node.pwStyle.shadowOffsetX ?? 0}px ${node.pwStyle.shadowOffsetY ?? 6}px ${node.pwStyle.shadowBlur ?? 14}px ${node.pwStyle.shadowColor || "rgba(0,0,0,0.16)"})`
              : undefined
          }
          glass={node.pwStyle?.glass}
          sketch={node.pwStyle?.sketch}
          flipX={node.pwFlipX}
          flipY={node.pwFlipY}
        />
      ) : (
        hasCustomShape &&
        node.pwShape && (
          <CanvasShapeSvg
            shape={node.pwShape}
            shapeParams={node.pwShapeParams}
            width={node.width}
            height={effectiveHeight}
            fill={customFill}
            fillGradient={node.pwStyle?.fillGradient}
            gradientDir={node.pwStyle?.gradientDir}
            stroke={customStroke}
            strokeWidth={node.pwStyle?.strokeWidth ?? 2}
            strokeDash={node.pwStyle?.strokeDash}
            borderRadius={node.pwStyle?.borderRadius ?? 12}
            shadow={node.pwStyle?.shadow}
            shadowFilter={
              node.pwStyle?.shadow &&
              (node.pwStyle.shadowColor ||
                node.pwStyle.shadowBlur !== undefined ||
                node.pwStyle.shadowOffsetX !== undefined ||
                node.pwStyle.shadowOffsetY !== undefined)
                ? `drop-shadow(${node.pwStyle.shadowOffsetX ?? 0}px ${node.pwStyle.shadowOffsetY ?? 6}px ${node.pwStyle.shadowBlur ?? 14}px ${node.pwStyle.shadowColor || "rgba(0,0,0,0.16)"})`
                : undefined
            }
            doubleBorder={node.pwStyle?.doubleBorder}
            glass={node.pwStyle?.glass}
            sketch={node.pwStyle?.sketch}
            flipX={node.pwFlipX}
            flipY={node.pwFlipY}
          />
        )
      )}

      {/* Optional Icon / Emoji Badge */}
      {node.pwStyle?.iconBadge && node.pwStyle.iconPosition !== "inline" && (
        <span
          className={`pointer-events-none absolute z-20 flex items-center justify-center rounded-full px-1 text-base leading-none ${
            node.pwStyle.iconPosition === "top-right"
              ? "-right-2 -top-2"
              : node.pwStyle.iconPosition === "above"
                ? "-top-6 left-1/2 -translate-x-1/2"
                : "left-1.5 top-1.5"
          }`}
        >
          {node.pwStyle.iconBadge}
        </span>
      )}
    </>
  );
}
