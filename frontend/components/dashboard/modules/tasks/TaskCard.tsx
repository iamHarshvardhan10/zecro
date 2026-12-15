"use client";

import { CalendarClock, CheckCheck, CornerDownRight, Pencil, Trash2 } from "lucide-react";

import { MoveToMenu } from "@/components/dashboard/common/MoveToMenu";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { Button } from "@/components/ui/button";
import { PRIORITY } from "@/constants/dashboard/status";
import { shortDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { TaskStatus } from "@/types/dashboard";
import type { DailyTask } from "@/types/tasks";

import { TASK_COLUMNS } from "./taskOptions";

const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;

/**
 * How long a task has been open, as of the day being viewed:
 *   - carried on to a later day (history):  "Not finished · carried to Dec 16"
 *   - still open after earlier days:        "Pending for 3 days · since Dec 13"
 *   - finished after earlier days:          "Done after 3 days · planned Dec 13"
 */
export function TaskRemark({ task, className }: { task: DailyTask; className?: string }) {
  if (task.carriedForwardTo) {
    return (
      <p className={cn("flex items-center gap-1 text-xs text-ink-subtle", className)}>
        <CornerDownRight className="size-3 shrink-0" aria-hidden />
        Not finished this day · carried to {shortDate(task.carriedForwardTo)}
      </p>
    );
  }
  if (task.pendingDays <= 0) return null;
  if (task.status === "done") {
    return (
      <p className={cn("flex items-center gap-1 text-xs text-emerald-700", className)}>
        <CheckCheck className="size-3 shrink-0" aria-hidden />
        Done after {days(task.pendingDays)} · planned {shortDate(task.plannedDate)}
      </p>
    );
  }
  return (
    <p
      className={cn(
        "flex items-center gap-1 text-xs",
        task.pendingDays >= 3 ? "text-red-600" : "text-amber-700",
        className,
      )}
    >
      <CalendarClock className="size-3 shrink-0" aria-hidden />
      Pending for {days(task.pendingDays)} · since {shortDate(task.plannedDate)}
    </p>
  );
}

type TaskCardProps = {
  task: DailyTask;
  onMove: (status: TaskStatus) => void;
  onEdit: () => void;
  onDelete: () => void;
};

export function TaskCard({ task, onMove, onEdit, onDelete }: TaskCardProps) {
  return (
    <div className={cn("space-y-2.5", task.carriedForwardTo && "opacity-70")}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          <StatusPill {...PRIORITY[task.priority]} />
          {task.tags.map((tag) => (
            <StatusPill key={tag} label={tag} tone="neutral" />
          ))}
        </div>
        {task.canEdit && (
          <div className="flex shrink-0">
            <MoveToMenu current={task.status} options={TASK_COLUMNS} onMove={onMove} />
            <Button variant="ghost" size="icon-xs" aria-label={`Edit ${task.title}`} onClick={onEdit}>
              <Pencil />
            </Button>
            <Button variant="ghost" size="icon-xs" aria-label={`Delete ${task.title}`} onClick={onDelete}>
              <Trash2 />
            </Button>
          </div>
        )}
      </div>

      <div>
        <p className={task.status === "done" ? "text-sm leading-snug text-ink-subtle line-through" : "text-sm leading-snug text-ink"}>
          {task.title}
        </p>
        {task.description && (
          <p className="mt-1 line-clamp-3 text-xs whitespace-pre-wrap text-ink-subtle">{task.description}</p>
        )}
      </div>

      <TaskRemark task={task} />

      {task.createdBy && task.createdBy.id !== task.assignee?.id && (
        <p className="text-xs text-ink-subtle">Assigned by {task.createdBy.name}</p>
      )}
    </div>
  );
}
