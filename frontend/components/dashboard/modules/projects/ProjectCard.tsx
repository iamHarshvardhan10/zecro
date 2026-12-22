import { Building2, CalendarDays, CheckSquare, Crown } from "lucide-react";

import { MeterBar } from "@/components/dashboard/common/MeterBar";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { AvatarStack } from "@/components/dashboard/common/UserAvatar";
import { Card } from "@/components/ui/card";
import { ACCENT_STYLES } from "@/constants/accents";
import { PROJECT_STATUS } from "@/constants/dashboard/status";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ProjectItem } from "@/types/projects";

type ProjectCardProps = {
  project: ProjectItem;
  /** Opens the editor (people with projects.manage). */
  onOpen?: (project: ProjectItem) => void;
  /** Show the department chip (off when the list is already grouped by department). */
  showDepartment?: boolean;
};

export function ProjectCard({ project, onOpen, showDepartment = true }: ProjectCardProps) {
  const clickable = !!onOpen;
  const Wrapper = clickable ? "button" : "div";

  return (
    <Card className={cn("gap-0 overflow-hidden rounded-2xl p-0 ring-border", clickable && "transition-shadow hover:shadow-md")}>
      <Wrapper
        {...(clickable ? { type: "button" as const, onClick: () => onOpen(project) } : {})}
        className="block w-full text-left"
      >
        {/* Accent header strip, same gradients as the marketing feature panels */}
        <div className={cn("h-2", ACCENT_STYLES[project.accent].panel)} />

        <div className="space-y-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <h3 className="truncate text-base font-normal">{project.name}</h3>
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                {showDepartment && project.department && (
                  <span className={cn("rounded-full px-2 py-0.5 text-ink", ACCENT_STYLES[project.accent].soft)}>
                    {project.department}
                  </span>
                )}
                {project.client && (
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="size-3" aria-hidden /> {project.client.name}
                  </span>
                )}
              </div>
            </div>
            <StatusPill {...PROJECT_STATUS[project.status]} />
          </div>

          {project.description && <p className="line-clamp-2 text-xs text-ink-muted">{project.description}</p>}

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-ink-muted">Progress</span>
              <span className="font-medium text-ink">{project.progress}%</span>
            </div>
            <MeterBar value={project.progress} accent={project.accent} label={`${project.name} progress`} />
          </div>

          {project.tasks.total > 0 && (
            <p className="flex items-center gap-1.5 text-xs text-ink-muted">
              <CheckSquare className="size-3.5" aria-hidden />
              {project.tasks.done} of {project.tasks.total} tasks done
            </p>
          )}

          <div className="flex items-center justify-between gap-3 border-t border-border pt-4 text-xs text-ink-muted">
            <div className="min-w-0 space-y-1">
              <span className={cn("flex items-center gap-1.5", project.isOverdue && "font-medium text-red-600")}>
                <CalendarDays className="size-3.5" aria-hidden />
                {project.dueDate ? `${project.isOverdue ? "Overdue · " : "Due "}${formatDate(project.dueDate)}` : "No due date"}
              </span>
              {project.lead && (
                <span className="flex items-center gap-1.5 truncate">
                  <Crown className="size-3.5" aria-hidden /> {project.lead.name}
                </span>
              )}
            </div>
            {project.team.length > 0 && <AvatarStack names={project.team.map((p) => p.name)} />}
          </div>
        </div>
      </Wrapper>
    </Card>
  );
}
