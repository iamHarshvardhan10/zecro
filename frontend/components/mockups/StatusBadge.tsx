import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { TONE_CLASSES } from "@/constants/dashboard/status";
import { cn } from "@/lib/utils";
import type { StatusTone } from "@/types";

type StatusBadgeProps = {
  tone: StatusTone;
  children: ReactNode;
  className?: string;
};

/** Miniature badge sized for the marketing-page mockups. */
export function StatusBadge({ tone, children, className }: StatusBadgeProps) {
  return (
    <Badge
      className={cn(
        "h-4 rounded-md px-1.5 text-[9px] font-medium",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </Badge>
  );
}
