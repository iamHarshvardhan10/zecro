"use client";

import { ChevronDown, Plus, Search, Users } from "lucide-react";
import { useMemo, useState } from "react";

import { MoveToMenu } from "@/components/dashboard/common/MoveToMenu";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { PRIORITY, TASK_STATUS } from "@/constants/dashboard/status";
import { longDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { TaskStatus } from "@/types/dashboard";
import type { DailyTask, TaskDay, TeamMemberTasks } from "@/types/tasks";

import { TaskRemark } from "./TaskCard";
import { TASK_COLUMNS } from "./taskOptions";

type TeamTasksSheetProps = {
  day: TaskDay | null;
  onMove: (task: DailyTask, status: TaskStatus) => void;
  onEdit: (task: DailyTask) => void;
  /** Opens the new-task form for this member (managers only). */
  onAddFor: (memberId: string) => void;
};

type StatusFilter = TaskStatus | "all";

const countByStatus = (tasks: DailyTask[]) =>
  TASK_COLUMNS.map((c) => ({ ...c, count: tasks.filter((t) => t.status === c.id).length }));

/** Right-hand drawer with every other employee's tasks for the selected day. */
export function TeamTasksSheet({ day, onMove, onEdit, onAddFor }: TeamTasksSheetProps) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");

  const all = useMemo(() => day?.team.flatMap((t) => t.tasks) ?? [], [day]);
  const done = all.filter((t) => t.status === "done").length;
  const totals = countByStatus(all);

  // Search by member; the status filter keeps only matching tasks and the members who have any.
  const team = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (day?.team ?? [])
      .filter(({ member }) => !q || member.name.toLowerCase().includes(q) || member.designation?.toLowerCase().includes(q))
      .map((entry) => ({ entry, shown: status === "all" ? entry.tasks : entry.tasks.filter((t) => t.status === status) }))
      .filter(({ shown }) => status === "all" || shown.length > 0);
  }, [day, query, status]);

  return (
    <Sheet>
      <SheetTrigger render={<Button variant="outline" className="rounded-full" disabled={!day} />}>
        <Users /> Team tasks
        {all.length > 0 && (
          <span className="rounded-full bg-brand-purple-soft px-1.5 text-[11px] font-medium text-[#7a3fc4]">{all.length}</span>
        )}
      </SheetTrigger>
      <SheetContent side="right" className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-md">
        <SheetHeader className="border-b border-border pr-12">
          <SheetTitle>Team tasks</SheetTitle>
          <SheetDescription>
            {day ? longDate(day.date) : ""} · {day?.team.length ?? 0} member{day?.team.length === 1 ? "" : "s"} · {done}/
            {all.length} done
          </SheetDescription>
          <div className="relative mt-3">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-subtle" aria-hidden />
            <Input
              aria-label="Search members"
              placeholder="Search by name or designation"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-8 pl-8 text-xs"
            />
          </div>
          <div role="group" aria-label="Filter by status" className="mt-2 flex flex-wrap gap-1">
            {[{ id: "all" as const, label: "All", count: all.length }, ...totals].map((option) => (
              <button
                key={option.id}
                type="button"
                aria-pressed={status === option.id}
                onClick={() => setStatus(option.id)}
                className={cn(
                  "rounded-full border px-2.5 py-1 text-[11px] transition-colors",
                  status === option.id
                    ? "border-transparent bg-brand-purple-soft text-[#7a3fc4]"
                    : "border-border text-ink-muted hover:bg-surface",
                )}
              >
                {option.label} <span className="font-medium">{option.count}</span>
              </button>
            ))}
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-4">
          {team.length ? (
            <ul className="grid gap-3">
              {team.map(({ entry, shown }) => (
                <MemberTasks
                  key={entry.member.id}
                  entry={entry}
                  shown={shown}
                  filtered={status !== "all"}
                  canAssign={day?.canManage ?? false}
                  onMove={onMove}
                  onEdit={onEdit}
                  onAddFor={onAddFor}
                />
              ))}
            </ul>
          ) : (
            <p className="py-10 text-center text-sm text-ink-subtle">
              {query
                ? "No members match your search."
                : status !== "all"
                  ? `Nobody has ${TASK_STATUS[status].label.toLowerCase()} tasks on this day.`
                  : "No other members in your organization yet."}
            </p>
          )}

          {!!day?.unassigned.length && !query && status === "all" && (
            <div className="mt-5 grid gap-2">
              <h3 className="text-xs font-medium tracking-wide text-ink-muted uppercase">Unassigned</h3>
              <ul className="grid gap-2">
                {day.unassigned.map((task) => (
                  <TaskRow key={task.id} task={task} onMove={onMove} onEdit={onEdit} />
                ))}
              </ul>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

type MemberTasksProps = {
  entry: TeamMemberTasks;
  /** The member's tasks that pass the status filter. */
  shown: DailyTask[];
  /** A status filter is on: always show the matching tasks. */
  filtered: boolean;
  canAssign: boolean;
  onMove: TeamTasksSheetProps["onMove"];
  onEdit: TeamTasksSheetProps["onEdit"];
  onAddFor: TeamTasksSheetProps["onAddFor"];
};

function MemberTasks({ entry: { member, tasks }, shown, filtered, canAssign, onMove, onEdit, onAddFor }: MemberTasksProps) {
  const [expanded, setExpanded] = useState(tasks.length > 0);
  const open = filtered || expanded;
  const done = tasks.filter((t) => t.status === "done").length;
  const percent = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
  const breakdown = countByStatus(tasks).filter((s) => s.count > 0);

  return (
    <li className="rounded-xl ring-1 ring-border">
      <div className="flex items-center gap-3 p-3">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          disabled={filtered}
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center gap-3 text-left"
        >
          <UserAvatar name={member.name} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-ink">{member.name}</span>
            <span className="block truncate text-xs text-ink-subtle">{member.designation ?? "Team member"}</span>
          </span>
          <span className="grid justify-items-end gap-1">
            <span className="text-xs text-ink-muted">
              {tasks.length ? `${done}/${tasks.length} done` : "No tasks"}
            </span>
            {tasks.length > 0 && (
              <span className="h-1.5 w-16 overflow-hidden rounded-full bg-surface" aria-hidden>
                <span className="block h-full rounded-full bg-emerald-500" style={{ width: `${percent}%` }} />
              </span>
            )}
          </span>
          <ChevronDown className={cn("size-4 shrink-0 text-ink-subtle transition-transform", open && "rotate-180")} aria-hidden />
        </button>
        {canAssign && (
          <Button variant="ghost" size="icon-xs" aria-label={`Add a task for ${member.name}`} onClick={() => onAddFor(member.id)}>
            <Plus />
          </Button>
        )}
      </div>

      {/* The member's day at a glance: how many tasks in each status. */}
      {breakdown.length > 0 && (
        <div className="flex flex-wrap gap-1 px-3 pb-3">
          {breakdown.map((s) => (
            <StatusPill key={s.id} label={`${s.label} ${s.count}`} tone={s.tone} />
          ))}
        </div>
      )}

      {open && (
        <div className="border-t border-border p-3">
          {shown.length ? (
            <ul className="grid gap-2">
              {shown.map((task) => (
                <TaskRow key={task.id} task={task} onMove={onMove} onEdit={onEdit} />
              ))}
            </ul>
          ) : (
            <p className="text-xs text-ink-subtle">Nothing planned for this day.</p>
          )}
        </div>
      )}
    </li>
  );
}

function TaskRow({
  task,
  onMove,
  onEdit,
}: {
  task: DailyTask;
  onMove: TeamTasksSheetProps["onMove"];
  onEdit: TeamTasksSheetProps["onEdit"];
}) {
  return (
    <li className="flex items-start gap-2 rounded-lg bg-surface px-3 py-2">
      <div className="min-w-0 flex-1">
        <button
          type="button"
          disabled={!task.canEdit}
          onClick={() => onEdit(task)}
          className={cn(
            "text-left text-sm leading-snug",
            task.status === "done" ? "text-ink-subtle line-through" : "text-ink",
            task.canEdit && "hover:underline",
          )}
        >
          {task.title}
        </button>
        <div className="mt-1 flex flex-wrap gap-1">
          <StatusPill {...TASK_STATUS[task.status]} />
          <StatusPill {...PRIORITY[task.priority]} />
        </div>
        <TaskRemark task={task} className="mt-1" />
      </div>
      {task.canEdit && <MoveToMenu current={task.status} options={TASK_COLUMNS} onMove={(status) => onMove(task, status)} />}
    </li>
  );
}
