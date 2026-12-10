"use client";

import { CalendarDays, Trash2 } from "lucide-react";

import { MoveToMenu } from "@/components/dashboard/common/MoveToMenu";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { PRIORITY } from "@/constants/dashboard/status";
import { formatDate } from "@/lib/format";
import { useAppDispatch } from "@/redux/hooks";
import { deleteTask, moveTask } from "@/redux/slices/tasksSlice";
import type { Task } from "@/types/dashboard";

import { TASK_COLUMNS } from "./taskOptions";

export function TaskCard({ task }: { task: Task }) {
  const dispatch = useAppDispatch();

  return (
    <div className="space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          <StatusPill {...PRIORITY[task.priority]} />
          {task.tags.map((tag) => (
            <StatusPill key={tag} label={tag} tone="neutral" />
          ))}
        </div>
        <div className="flex">
          <MoveToMenu
            current={task.status}
            options={TASK_COLUMNS}
            onMove={(status) => dispatch(moveTask({ id: task.id, status }))}
          />
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label={`Delete ${task.title}`}
            onClick={() => dispatch(deleteTask(task.id))}
          >
            <Trash2 />
          </Button>
        </div>
      </div>

      <div>
        <p className="text-sm leading-snug text-ink">{task.title}</p>
        <p className="mt-1 text-xs text-ink-subtle">{task.project}</p>
      </div>

      <div className="flex items-center justify-between text-xs text-ink-subtle">
        <span className="flex items-center gap-1">
          <CalendarDays className="size-3" aria-hidden />
          {formatDate(task.dueDate)}
        </span>
        <UserAvatar name={task.assignee} size="sm" />
      </div>
    </div>
  );
}
