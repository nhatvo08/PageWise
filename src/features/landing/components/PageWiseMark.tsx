import { useId } from "react";
import { cn } from "@/lib/utils";

interface PageWiseMarkProps {
  className?: string;
}

/**
 * Brand owl-book mark matching src/app/icon.svg, rendered inline so it stays razor-sharp at any DPI.
 */
export function PageWiseMark({ className }: PageWiseMarkProps) {
  const gradId = useId();

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      aria-hidden="true"
      className={cn("h-8 w-8 shrink-0", className)}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0.65" y2="1">
          <stop stopColor="#398bff" />
          <stop offset="1" stopColor="#203ac1" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${gradId})`} />
      <path
        fill="#fff"
        d="M8 13Q22 13 32 21Q42 13 56 13V38Q56 44 50 45Q39 47 32 53Q25 47 14 45Q8 44 8 38Z"
      />
      <path
        fill="#c5eaff"
        d="M32 21Q42 13 56 13V38Q56 44 50 45Q39 47 32 53Z"
      />
      <g fill="#142d86">
        <circle cx="21" cy="30" r="7" />
        <circle cx="43" cy="30" r="7" />
      </g>
      <path fill="#ff9614" d="M26 37L32 34L38 37L32 45Z" />
    </svg>
  );
}
