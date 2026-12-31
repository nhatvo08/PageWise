import { cn } from "@/lib/utils";

export function CategoryFilters<T extends string>({
  categories, category, labels, onSelect, compact = false,
}: {
  categories: readonly T[];
  category: T;
  labels: Record<T, string>;
  onSelect: (value: T) => void;
  compact?: boolean;
}) {
  return (
    <div className={cn("flex flex-wrap gap-2", compact ? "mt-7" : "mt-10 items-center")}>
      {categories.map((cat) => (
        <button
          key={cat}
          type="button"
          aria-pressed={category === cat}
          onClick={() => onSelect(cat)}
          className={cn(
            "rounded-full border px-3.5 py-1.5 font-medium cursor-pointer",
            compact ? "text-[12px] transition-colors" : "text-[12.5px] transition-all",
            category === cat
              ? "border-accent bg-accent text-accent-foreground"
              : "border-border-subtle bg-bg-elevated text-text-secondary hover:border-border-strong hover:text-text-primary",
            category === cat && !compact && "shadow-xs"
          )}
        >
          {labels[cat]}
        </button>
      ))}
    </div>
  );
}
