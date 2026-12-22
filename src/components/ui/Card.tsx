import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  interactive?: boolean;
  padding?: "none" | "sm" | "md";
}

const PADDING_CLASSES = {
  none: "",
  sm: "p-3.5",
  md: "p-5",
};

export function Card({
  className,
  interactive = false,
  padding = "md",
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-border-subtle bg-bg-elevated",
        interactive &&
          "transition-colors duration-150 hover:border-border-strong hover:bg-bg-hover/35",
        PADDING_CLASSES[padding],
        className
      )}
      {...props}
    />
  );
}
