"use client";

import React from "react";
import type { ImageOcclusionData } from "@/contracts";

interface ImageOcclusionViewProps {
  data: ImageOcclusionData;
  flipped: boolean;
  compact?: boolean;
}

export const ImageOcclusionView = React.memo(function ImageOcclusionView({
  data,
  flipped,
  compact = false,
}: ImageOcclusionViewProps) {
  return (
    <div className="flex justify-center">
      <div
        className="relative inline-block overflow-hidden rounded-xl border select-none"
        style={{
          borderColor: "var(--border-subtle)",
          maxWidth: "100%",
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={data.imageAssetUrl}
          alt="Image occlusion diagram"
          draggable={false}
          className={`block w-auto max-w-full object-contain ${
            compact ? "max-h-40" : "max-h-[420px]"
          }`}
        />

        <div className="pointer-events-none absolute inset-0">
          {data.masks.map((mask, idx) => {
            const isTarget = mask.id === data.activeMaskId;
            const hideOther =
              !isTarget && !flipped && data.hideMode === "hide_all_guess_one";

            if (!isTarget && !hideOther && !flipped) {
              return null;
            }

            let bg = "transparent";
            let border = "1.5px solid rgba(100, 116, 139, 0.4)";

            if (isTarget && !flipped) {
              bg = "rgba(234, 88, 12, 0.94)";
              border = "2px solid #ffffff";
            } else if (isTarget && flipped) {
              bg = "rgba(34, 197, 94, 0.14)";
              border = "2px solid #16a34a";
            } else if (hideOther) {
              bg = "rgba(51, 65, 85, 0.9)";
              border = "1.5px solid rgba(148, 163, 184, 0.7)";
            }

            return (
              <div
                key={mask.id}
                className="absolute flex items-center justify-center rounded-[3px] transition-colors"
                style={{
                  left: `${mask.x * 100}%`,
                  top: `${mask.y * 100}%`,
                  width: `${mask.w * 100}%`,
                  height: `${mask.h * 100}%`,
                  backgroundColor: bg,
                  border,
                }}
              >
                {isTarget && !flipped && (
                  <span className="text-[11px] font-extrabold text-white drop-shadow-xs">
                    ?
                  </span>
                )}
                {hideOther && !compact && (
                  <span className="text-[9px] font-bold text-slate-200/80">
                    {idx + 1}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
});
