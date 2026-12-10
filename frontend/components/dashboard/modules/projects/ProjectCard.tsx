import { CalendarDays } from "lucide-react";

import { MeterBar } from "@/components/dashboard/common/MeterBar";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { AvatarStack } from "@/components/dashboard/common/UserAvatar";
import { Card } from "@/components/ui/card";
import { ACCENT_STYLES } from "@/constants/accents";
import { PROJECT_STATUS } from "@/constants/dashboard/status";
import { formatCurrency, formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Project } from "@/types/dashboard";

export function ProjectCard({ project }: { project: Project }) {
  const budgetUsed = Math.round((project.spent / project.budget) * 100);
  const overBudgetRisk = budgetUsed > project.progress + 15;

  return (
    <Card className="gap-0 overflow-hidden rounded-2xl p-0 ring-border">
      {/* Accent header strip, same gradients as the marketing feature panels */}
      <div className={cn("h-2", ACCENT_STYLES[project.accent].panel)} />

      <div className="space-y-5 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-base font-normal">{project.name}</h3>
            <p className="text-xs text-ink-muted">{project.client}</p>
          </div>
          <StatusPill {...PROJECT_STATUS[project.status]} />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="text-ink-muted">Progress</span>
            <span className="font-medium text-ink">{project.progress}%</span>
          </div>
          <MeterBar value={project.progress} accent={project.accent} label={`${project.name} progress`} />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs">
            <span className="text-ink-muted">Budget used</span>
            <span className={cn("font-medium", overBudgetRisk ? "text-red-600" : "text-ink")}>
              {formatCurrency(project.spent)} / {formatCurrency(project.budget)}
            </span>
          </div>
          <MeterBar
            value={budgetUsed}
            accent={overBudgetRisk ? "danger" : "blue"}
            label={`${project.name} budget used`}
          />
        </div>

        <div className="flex items-center justify-between border-t border-border pt-4 text-xs text-ink-muted">
          <span className="flex items-center gap-1.5">
            <CalendarDays className="size-3.5" aria-hidden /> Due {formatDate(project.dueDate)}
          </span>
          <AvatarStack names={project.team} />
        </div>
      </div>
    </Card>
  );
}
