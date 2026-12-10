"use client";

import Link from "next/link";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { buttonVariants } from "@/components/ui/button";
import { PRIORITY } from "@/constants/dashboard/status";
import { formatDate } from "@/lib/format";
import { useAppSelector } from "@/redux/hooks";
import { selectTasks } from "@/redux/slices/tasksSlice";

export function TasksDueSoon() {
  const tasks = useAppSelector(selectTasks)
    .filter((task) => task.status !== "done")
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 5);

  return (
    <SectionCard
      title="Due soon"
      description="Open tasks by due date"
      action={
        <Link href="/dashboard/tasks" className={buttonVariants({ variant: "ghost", size: "sm" })}>
          All tasks
        </Link>
      }
    >
      <ul className="divide-y divide-border">
        {tasks.map((task) => (
          <li key={task.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
            <UserAvatar name={task.assignee} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm text-ink">{task.title}</p>
              <p className="text-xs text-ink-subtle">
                {task.project} · {formatDate(task.dueDate)}
              </p>
            </div>
            <StatusPill {...PRIORITY[task.priority]} />
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
