import { Badge } from "@/components/ui/badge";
import { TONE_CLASSES } from "@/constants/dashboard/status";
import { cn } from "@/lib/utils";
import type { StatusTone } from "@/types";

type StatusPillProps = {
  label: string;
  tone: StatusTone;
  className?: string;
};

/** Status badge used across every dashboard table and card. */
export function StatusPill({ label, tone, className }: StatusPillProps) {
  return (
    <Badge className={cn("rounded-md font-medium", TONE_CLASSES[tone], className)}>
      {label}
    </Badge>
  );
}
