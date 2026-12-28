"use client";

import React from "react";
import { SandboxWorkbench, type SandboxWorkbenchProps } from "./SandboxWorkbench";

export interface SandboxDrawerProps extends SandboxWorkbenchProps {
  mode?: "inline" | "pinned" | "drawer";
}

export const SandboxDrawer = React.memo(function SandboxDrawer({
  mode = "inline",
  onClose,
  ...rest
}: SandboxDrawerProps) {
  const panel = <SandboxWorkbench {...rest} onClose={onClose} />;

  if (mode === "inline") {
    return <div className="h-full w-full min-w-0 overflow-hidden">{panel}</div>;
  }

  if (mode === "pinned") {
    return (
      <div className="h-full w-[560px] xl:w-[640px] max-w-[54vw] shrink-0 overflow-hidden">
        {panel}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/35"
      onClick={onClose}
    >
      <div
        className="relative flex h-full shadow-2xl"
        style={{ width: "clamp(640px, 72vw, 1280px)", maxWidth: "98vw" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex-1 min-w-0 h-full overflow-hidden">{panel}</div>
      </div>
    </div>
  );
});
