import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Badge } from "./Badge";
import { cn } from "@/lib/utils";

export interface PageHeaderProps {
  icon?: LucideIcon;
  title: string;
  count?: number;
  subtitle?: string;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({
  icon: Icon,
  title,
  count,
  subtitle,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-end justify-between gap-4",
        className
      )}
    >
      <div className="min-w-0">
        <h1 className="flex items-center gap-2.5 text-xl sm:text-[22px] font-semibold tracking-tight text-text-primary">
          {Icon && <Icon className="h-5 w-5 shrink-0 text-text-secondary" />}
          <span className="truncate">{title}</span>
          {typeof count === "number" && (
            <Badge variant="neutral" className="px-2 text-xs">
              {count}
            </Badge>
          )}
        </h1>
        {subtitle && (
          <p className="mt-1 text-[13.5px] text-text-secondary">{subtitle}</p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      )}
    </div>
  );
}
