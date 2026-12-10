"use client";

import { cn } from "@/lib/utils";

export type FilterOption<V extends string> = {
  value: V;
  label: string;
  count?: number;
};

type FilterTabsProps<V extends string> = {
  options: FilterOption<V>[];
  value: V;
  onChange: (value: V) => void;
  className?: string;
};

/** Segmented control used for status filters above tables. */
export function FilterTabs<V extends string>({
  options,
  value,
  onChange,
  className,
}: FilterTabsProps<V>) {
  return (
    <div
      role="tablist"
      className={cn("inline-flex flex-wrap gap-1 rounded-xl bg-surface p-1", className)}
    >
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(option.value)}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-lg px-3 text-xs transition-colors",
              isActive
                ? "bg-white font-medium text-ink shadow-xs"
                : "text-ink-muted hover:text-ink",
            )}
          >
            {option.label}
            {option.count !== undefined && (
              <span className="text-[10px] text-ink-subtle">{option.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
