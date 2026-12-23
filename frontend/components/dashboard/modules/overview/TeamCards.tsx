"use client";

import { Check, Loader2, X } from "lucide-react";
import { useState } from "react";

import { MeterBar } from "@/components/dashboard/common/MeterBar";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import type { OverviewApprovals, OverviewProject, OverviewTeam, PendingLeave } from "@/types/overview";

import { ProjectList } from "./MyWork";
import { CardLink, EmptyLine, LEAVE_TYPE_LABEL, MiniStat, dateRange, plural } from "./overviewUtils";

/** Pending leave requests, approved or rejected right here (the member is emailed as usual). */
export function LeaveApprovalsCard({ approvals, onChange }: { approvals: OverviewApprovals; onChange: () => void }) {
  const [leaves, setLeaves] = useState(approvals.leaves);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [handled, setHandled] = useState(0);

  const review = async (leave: PendingLeave, decision: "approved" | "rejected") => {
    setBusy(leave.id);
    setError(null);
    try {
      await api.reviewLeave(leave.id, decision, null);
      setLeaves((list) => list.filter((l) => l.id !== leave.id));
      setHandled((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the decision");
    } finally {
      setBusy(null);
    }
  };

  const remaining = approvals.pendingLeaves - handled;

  return (
    <SectionCard
      title="Leave requests"
      description={remaining > 0 ? `${plural(remaining, "request")} waiting for you` : "Nothing waiting for you"}
      action={<CardLink href="/dashboard/leaves">All requests</CardLink>}
    >
      {leaves.length === 0 ? (
        <div className="space-y-2 text-center">
          <EmptyLine>{handled ? "All caught up." : "No leave requests to review."}</EmptyLine>
          {remaining > 0 && (
            <Button variant="outline" size="sm" onClick={onChange}>
              Load the next {Math.min(remaining, 5)}
            </Button>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {leaves.map((l) => (
            <li key={l.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
              <UserAvatar name={l.user.name} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-ink">
                  <span className="font-medium">{l.user.name}</span>{" "}
                  <span className="text-ink-muted">
                    · {LEAVE_TYPE_LABEL[l.type]} · {l.halfDay ? "half day" : plural(l.days, "day")}
                  </span>
                </p>
                <p className="text-xs text-ink-subtle">{dateRange(l.from, l.to)}</p>
                <p className="mt-1 line-clamp-2 text-xs text-ink-muted">{l.reason}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button
                  size="icon-sm"
                  variant="outline"
                  aria-label={`Reject ${l.user.name}'s leave`}
                  disabled={!!busy}
                  onClick={() => review(l, "rejected")}
                >
                  <X />
                </Button>
                <Button size="sm" className="rounded-full" disabled={!!busy} onClick={() => review(l, "approved")}>
                  {busy === l.id ? <Loader2 className="animate-spin" aria-hidden /> : <Check />} Approve
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </p>
      )}
    </SectionCard>
  );
}

/** Who is in today and how the team's tasks for today are going. */
export function TeamTodayCard({ team }: { team: OverviewTeam }) {
  const { attendance, tasks } = team;
  if (!attendance && !tasks) return null;
  const present = attendance ? attendance.summary.checkedIn + attendance.summary.checkedOut : 0;

  return (
    <SectionCard
      title="Team today"
      description="Attendance and progress on today's tasks"
      action={<CardLink href={attendance ? "/dashboard/attendance" : "/dashboard/tasks"}>Details</CardLink>}
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {attendance && (
            <>
              <MiniStat label="In office" value={`${present}/${attendance.summary.total}`} />
              <MiniStat label="On leave" value={attendance.summary.onLeave} />
            </>
          )}
          {tasks && (
            <>
              <MiniStat label="Tasks open" value={tasks.open} />
              <MiniStat label="Done today" value={tasks.done} tone="success" />
            </>
          )}
        </div>

        {attendance && attendance.notIn.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">Not checked in yet</p>
            <div className="flex flex-wrap gap-1.5">
              {attendance.notIn.map((m) => (
                <span key={m.id} className="flex items-center gap-1.5 rounded-full bg-surface py-0.5 pr-2.5 pl-0.5 text-xs text-ink">
                  <UserAvatar name={m.name} size="sm" />
                  {m.name}
                </span>
              ))}
              {attendance.summary.absent > attendance.notIn.length && (
                <span className="rounded-full bg-surface px-2.5 py-1 text-xs text-ink-muted">
                  +{attendance.summary.absent - attendance.notIn.length} more
                </span>
              )}
            </div>
          </div>
        )}

        {tasks && tasks.members.length > 0 && (
          <div className="space-y-3">
            <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">Today&apos;s tasks by person</p>
            <ul className="space-y-3">
              {tasks.members.map(({ member, open, done, urgent }) => (
                <li key={member.id} className="flex items-center gap-3">
                  <UserAvatar name={member.name} size="sm" />
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex justify-between gap-2 text-sm">
                      <span className="truncate text-ink">{member.name}</span>
                      <span className="shrink-0 text-xs text-ink-muted">
                        {done}/{open + done} done{urgent ? ` · ${urgent} high priority` : ""}
                      </span>
                    </div>
                    <MeterBar value={(done / (open + done)) * 100} accent="lime" label={`${member.name}'s tasks done`} />
                  </div>
                </li>
              ))}
            </ul>
            {tasks.withoutTasks > 0 && (
              <p className="text-xs text-ink-subtle">{plural(tasks.withoutTasks, "member has", "members have")} nothing planned today.</p>
            )}
          </div>
        )}
      </div>
    </SectionCard>
  );
}

export function ProjectsAtRiskCard({ projects }: { projects: OverviewProject[] }) {
  return (
    <SectionCard title="Projects due soon" description="Late or due within a week" action={<CardLink href="/dashboard/projects">Projects</CardLink>}>
      {projects.length ? <ProjectList projects={projects} showLead /> : <EmptyLine>No project is due this week.</EmptyLine>}
    </SectionCard>
  );
}
