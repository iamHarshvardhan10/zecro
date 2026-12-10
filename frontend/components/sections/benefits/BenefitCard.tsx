import { Card } from "@/components/ui/card";
import { ACCENT_STYLES } from "@/constants/accents";
import { cn } from "@/lib/utils";
import type { Benefit } from "@/types";

type BenefitCardProps = {
  benefit: Benefit;
  className?: string;
};

export function BenefitCard({ benefit, className }: BenefitCardProps) {
  const accent = ACCENT_STYLES[benefit.accent];

  return (
    <Card
      className={cn(
        "h-full min-h-64 justify-between gap-10 rounded-2xl bg-surface p-5 ring-0",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "block size-12 rounded-[40%_60%_55%_45%/50%_45%_55%_50%] shadow-md",
          accent.solid,
        )}
      />
      <div className="space-y-2">
        <h3 className="text-lg font-normal">{benefit.title}</h3>
        <p className="text-sm leading-relaxed text-ink-muted">
          {benefit.description}
        </p>
      </div>
    </Card>
  );
}
