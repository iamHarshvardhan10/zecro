import { ArrowDownRight, ArrowUpRight, type LucideIcon } from "lucide-react";

import { Card } from "@/components/ui/card";
import { ACCENT_STYLES } from "@/constants/accents";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Accent } from "@/types";

type StatCardProps = {
  label: string;
  value: string;
  icon: LucideIcon;
  accent?: Accent;
  /** % change vs previous period; omitted = no trend chip. */
  change?: number;
  hint?: string;
  /** Set when a decrease is good news, e.g. expenses or overdue invoices. */
  invertTrend?: boolean;
};

export function StatCard({
  label,
  value,
  icon: Icon,
  accent = "purple",
  change,
  hint,
  invertTrend = false,
}: StatCardProps) {
  const isUp = (change ?? 0) >= 0;
  const isPositive = invertTrend ? !isUp : isUp;

  return (
    <Card className="gap-4 rounded-2xl p-5 ring-border">
      <div className="flex items-center justify-between">
        <p className="text-sm text-ink-muted">{label}</p>
        <span
          className={cn(
            "grid size-8 place-items-center rounded-lg",
            ACCENT_STYLES[accent].soft,
            ACCENT_STYLES[accent].text,
          )}
        >
          <Icon className="size-4" aria-hidden />
        </span>
      </div>

      <div className="space-y-1">
        <p className="text-2xl font-medium tracking-tight text-ink">{value}</p>
        {(change !== undefined || hint) && (
          <div className="flex items-center gap-2 text-xs">
            {change !== undefined && (
              <span
                className={cn(
                  "inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 font-medium",
                  isPositive ? "bg-brand-lime-soft text-[#55700a]" : "bg-red-50 text-red-600",
                )}
              >
                {isUp ? (
                  <ArrowUpRight className="size-3" aria-hidden />
                ) : (
                  <ArrowDownRight className="size-3" aria-hidden />
                )}
                {formatPercent(Math.abs(change))}
              </span>
            )}
            {hint && <span className="text-ink-subtle">{hint}</span>}
          </div>
        )}
      </div>
    </Card>
  );
}
