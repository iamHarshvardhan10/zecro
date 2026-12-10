import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import type { Accent } from "@/types";

// Progress renders its own track/indicator, so we colour them via descendant selectors.
const INDICATOR: Record<Accent | "danger", string> = {
  purple: "[&_[data-slot=progress-indicator]]:bg-brand-purple",
  blue: "[&_[data-slot=progress-indicator]]:bg-brand-blue",
  lime: "[&_[data-slot=progress-indicator]]:bg-[#a8cc2e]",
  danger: "[&_[data-slot=progress-indicator]]:bg-red-400",
};

type MeterBarProps = {
  /** 0–100 */
  value: number;
  accent?: Accent | "danger";
  label: string;
  className?: string;
};

/** Thin, brand-coloured progress bar (budgets, project progress, stock levels). */
export function MeterBar({ value, accent = "purple", label, className }: MeterBarProps) {
  return (
    <Progress
      value={Math.min(100, Math.max(0, value))}
      aria-label={label}
      className={cn(
        "[&_[data-slot=progress-track]]:h-1.5 [&_[data-slot=progress-track]]:bg-surface-strong",
        INDICATOR[accent],
        className,
      )}
    />
  );
}
