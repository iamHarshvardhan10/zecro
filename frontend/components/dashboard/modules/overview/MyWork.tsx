"use client";

import { ListChecks, Mail, MessageSquare, Phone, StickyNote, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { MeterBar } from "@/components/dashboard/common/MeterBar";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { buttonVariants } from "@/components/ui/button";
import { PRIORITY, TASK_STATUS } from "@/constants/dashboard/status";
import { cn } from "@/lib/utils";
import type { OverviewMe, OverviewProject } from "@/types/overview";

import { CardLink, EmptyLine, LEAVE_TYPE_LABEL, ListRow, dateRange, plural, shortDate } from "./overviewUtils";

export function MyTasksCard({ tasks }: { tasks: NonNullable<OverviewMe["tasks"]> }) {
  return (
    <SectionCard
      title="My tasks"
      description="Open work on today's board, most urgent first"
      action={<CardLink href="/dashboard/tasks">Open board</CardLink>}
    >
      {tasks.items.length === 0 ? (
        <EmptyState
          icon={ListChecks}
          title={tasks.doneToday ? `You finished ${plural(tasks.doneToday, "task")} today` : "No open tasks"}
          description="Plan your day on the Tasks board."
          action={
            <Link href="/dashboard/tasks" className={buttonVariants({ variant: "outline", size: "sm" })}>
              Add a task
            </Link>
          }
        />
      ) : (
        <>
          <ul className="divide-y divide-border">
            {tasks.items.map((task) => (
              <ListRow
                key={task.id}
                href="/dashboard/tasks"
                title={task.title}
                sub={[
                  task.project?.name,
                  TASK_STATUS[task.status].label,
                  task.pendingDays > 0 ? `pending ${plural(task.pendingDays, "day")}` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
                end={<StatusPill {...PRIORITY[task.priority]} />}
              />
            ))}
          </ul>
          {tasks.open > tasks.items.length && (
            <p className="pt-2 text-xs text-ink-subtle">+ {tasks.open - tasks.items.length} more on the board</p>
          )}
        </>
      )}
    </SectionCard>
  );
}

export function ProjectList({ projects, showLead }: { projects: OverviewProject[]; showLead?: boolean }) {
  return (
    <ul className="space-y-3">
      {projects.map((p) => (
        <li key={p.id}>
          <Link href="/dashboard/projects" className="-mx-2 block space-y-1.5 rounded-lg px-2 py-1.5 hover:bg-surface">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate text-ink">{p.name}</span>
              <span className={cn("shrink-0 text-xs", p.isOverdue ? "font-medium text-red-600" : "text-ink-subtle")}>
                {p.dueDate ? (p.isOverdue ? `Overdue · ${shortDate(p.dueDate)}` : `Due ${shortDate(p.dueDate)}`) : "No due date"}
              </span>
            </div>
            <MeterBar value={p.progress} accent={p.isOverdue ? "danger" : "purple"} label={`${p.name} progress`} />
            <p className="truncate text-xs text-ink-subtle">
              {[p.client?.name, showLead ? (p.lead ? `Lead: ${p.lead.name}` : "No lead") : p.isLead ? "You lead" : null, `${p.progress}%`]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function MyProjectsCard({ projects }: { projects: OverviewProject[] }) {
  return (
    <SectionCard title="My projects" description="Projects you lead or work on" action={<CardLink href="/dashboard/projects">All</CardLink>}>
      {projects.length ? <ProjectList projects={projects} /> : <EmptyLine>You aren&apos;t on any open project.</EmptyLine>}
    </SectionCard>
  );
}

const ACTIVITY_ICON: Record<string, LucideIcon> = {
  call: Phone,
  meeting: Users,
  email: Mail,
  note: StickyNote,
  task: MessageSquare,
};

export function FollowUpsCard({ followUps }: { followUps: NonNullable<OverviewMe["followUps"]> }) {
  return (
    <SectionCard title="Follow-ups" description="Calls, meetings and emails you owe clients" action={<CardLink href="/dashboard/crm">CRM</CardLink>}>
      {followUps.items.length === 0 ? (
        <EmptyLine>No follow-ups scheduled.</EmptyLine>
      ) : (
        <ul>
          {followUps.items.map((f) => {
            const Icon = ACTIVITY_ICON[f.type] ?? MessageSquare;
            const { overdue } = f;
            return (
              <ListRow
                key={f.id}
                href="/dashboard/crm"
                lead={
                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-surface text-ink-muted">
                    <Icon className="size-3.5" aria-hidden />
                  </span>
                }
                title={f.subject}
                sub={f.client?.name ?? f.deal?.title ?? "—"}
                end={
                  <span className={cn("text-xs", overdue ? "font-medium text-red-600" : "text-ink-subtle")}>
                    {overdue ? "Overdue" : shortDate(f.dueAt)}
                  </span>
                }
              />
            );
          })}
        </ul>
      )}
    </SectionCard>
  );
}

export function TimeOffCard({ me }: { me: OverviewMe }) {
  const upcoming = me.leave?.upcoming ?? [];
  return (
    <SectionCard title="Time off & things you hold" action={<CardLink href="/dashboard/leaves">Leaves</CardLink>}>
      <div className="space-y-3">
        {upcoming.length === 0 ? (
          <p className="text-sm text-ink-muted">No upcoming leave.</p>
        ) : (
          <ul>
            {upcoming.map((l) => (
              <ListRow
                key={l.id}
                href="/dashboard/leaves"
                title={`${LEAVE_TYPE_LABEL[l.type]} leave · ${l.halfDay ? "half day" : plural(l.days, "day")}`}
                sub={dateRange(l.from, l.to)}
                end={<StatusPill label={l.status === "approved" ? "Approved" : "Pending"} tone={l.status === "approved" ? "success" : "warning"} />}
              />
            ))}
          </ul>
        )}
        {!!me.assets && (
          <Link href="/dashboard/inventory" className="block rounded-lg bg-surface px-3 py-2 text-xs text-ink-muted hover:text-ink">
            {plural(me.assets, "company asset")} assigned to you
          </Link>
        )}
      </div>
    </SectionCard>
  );
}
