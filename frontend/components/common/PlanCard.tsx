import { Check } from "lucide-react";

import { ACCENT_STYLES } from "@/constants/accents";
import { formatPlanPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Accent } from "@/types";
import type { Plan } from "@/types/auth";

// Each plan gets one of the home page's brand accents.
const PLAN_ACCENT: Record<string, Accent> = { free: "lime", pro: "purple", business: "blue" };
const FALLBACK: Accent[] = ["lime", "purple", "blue"];

type PlanCardProps = {
  plan: Plan;
  selected: boolean;
  onSelect: () => void;
  disabled?: boolean;
  /** Small pill in the corner, e.g. "Current". */
  badge?: string;
  index?: number;
};

/** Selectable plan card in the style of the home page's benefit cards. Use inside role="radiogroup". */
export function PlanCard({ plan, selected, onSelect, disabled, badge, index = 0 }: PlanCardProps) {
  const accent = ACCENT_STYLES[PLAN_ACCENT[plan.code] ?? FALLBACK[index % FALLBACK.length]];

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      className={cn(
        "flex h-full flex-col gap-5 rounded-2xl p-5 text-left transition-all outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed",
        selected ? cn(accent.panel, "shadow-md ring-2 ring-ink") : "bg-surface hover:bg-surface-strong",
        disabled && !selected && "opacity-70",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span
          aria-hidden
          className={cn("block size-10 rounded-[40%_60%_55%_45%/50%_45%_55%_50%] shadow-md", accent.solid)}
        />
        {badge ? (
          <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] text-white">{badge}</span>
        ) : (
          selected && (
            <span className="grid size-6 place-items-center rounded-full bg-ink text-white">
              <Check className="size-3.5" aria-hidden />
            </span>
          )
        )}
      </div>

      <div className="space-y-1">
        <p className="text-lg text-ink">{plan.name}</p>
        <p className="text-3xl leading-none text-ink">
          {formatPlanPrice(plan.priceMonthly, plan.currency)}
          {plan.priceMonthly > 0 && <span className="text-sm text-ink/60">/month</span>}
        </p>
        {plan.description && <p className="pt-1 text-xs leading-relaxed text-ink/70">{plan.description}</p>}
      </div>

      <ul className="mt-auto space-y-1.5 text-xs text-ink">
        {plan.features.map((feature) => (
          <li key={feature} className="flex items-start gap-2">
            <span className="mt-px grid size-4 shrink-0 place-items-center rounded-full bg-white/80">
              <Check className="size-2.5" aria-hidden />
            </span>
            {feature}
          </li>
        ))}
      </ul>
    </button>
  );
}
