"use client";

import {
  AlarmClock,
  Cake,
  CalendarOff,
  ClipboardList,
  DoorOpen,
  PartyPopper,
  UserCheck,
  UserPlus,
  UsersRound,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { DonutChart } from "@/components/dashboard/charts/DonutChart";
import { EmptyState } from "@/components/dashboard/common/EmptyState";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiData } from "@/hooks/useApiData";
import { api } from "@/lib/api";

import { Banner } from "../inventory/shared";
import type { HrTab } from "./HrView";
import { TYPE_LABEL, fmtDate, fmtDayMonth } from "./hrOptions";

const when = (inDays: number) => (inDays === 0 ? "Today" : inDays === 1 ? "Tomorrow" : `In ${inDays} days`);

function PersonRow({ name, sub, right, onClick }: { name: string; sub?: string | null; right?: ReactNode; onClick?: () => void }) {
  return (
    <li>
      <button type="button" onClick={onClick} disabled={!onClick} className="flex w-full items-center gap-3 py-2 text-left text-sm disabled:cursor-default">
        <UserAvatar name={name} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{name}</span>
          {sub && <span className="block truncate text-xs text-ink-subtle">{sub}</span>}
        </span>
        {right}
      </button>
    </li>
  );
}

function List({ empty, children }: { empty: string; children: ReactNode[] }) {
  return children.length ? <ul className="divide-y divide-border">{children}</ul> : <p className="py-4 text-center text-xs text-ink-subtle">{empty}</p>;
}

export function DashboardTab({ onOpen }: { onOpen: (tab: HrTab, extra?: Record<string, string>) => void }) {
  const { data: d, error } = useApiData(api.hrDashboard);
  if (error) return <Banner tone="error">{error}</Banner>;
  if (!d) return <Skeleton className="h-96 rounded-2xl" />;
  const s = d.stats;
  const person = (id: string) => () => onOpen("employees", { employee: id });

  return (
    <div className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Headcount" value={String(s.headcount)} icon={UsersRound} accent="purple" hint={`${s.joinedThisMonth} joined, ${s.leftThisMonth} left this month`} />
        <StatCard label="In today" value={`${s.presentToday} / ${s.headcount}`} icon={UserCheck} accent="lime" hint="checked in on Attendance" />
        <StatCard label="On leave today" value={String(s.onLeaveToday)} icon={CalendarOff} accent="blue" hint={`${s.pendingLeaves} request${s.pendingLeaves === 1 ? "" : "s"} waiting`} />
        <StatCard label="On probation · notice" value={`${s.onProbation} · ${s.onNotice}`} icon={AlarmClock} accent="purple" hint={s.overdueTasks ? `${s.overdueTasks} checklist tasks overdue` : "no overdue tasks"} />
      </div>

      {d.needsAttention.length > 0 && (
        <Banner tone="warning" className="justify-between">
          <span>
            {d.needsAttention.length} employee record{d.needsAttention.length === 1 ? " is" : "s are"} incomplete (missing joining date, employee ID,
            department…). Letters, payslips and reports use these details.
          </span>
          <Button size="sm" variant="outline" className="bg-white" onClick={() => onOpen("employees", { filter: "incomplete" })}>
            Fill them in
          </Button>
        </Banner>
      )}

      <div className="grid gap-5 xl:grid-cols-3">
        <SectionCard title="On leave today" action={<Link href="/dashboard/leaves" className="text-xs text-ink-muted hover:text-ink">Leaves →</Link>}>
          <List empty="Everyone’s in">
            {d.onLeaveToday.map((l) => (
              <PersonRow key={l.id} name={l.name} sub={`${l.type}${l.halfDay ? " · half day" : ""} · back after ${fmtDate(l.until)}`} onClick={person(l.id)} />
            ))}
          </List>
        </SectionCard>

        <SectionCard title="Probation ending" description="Confirm or extend within 30 days">
          <List empty="No probations ending soon">
            {d.probationDue.map((p) => (
              <PersonRow
                key={p.id}
                name={p.name}
                sub={p.designation}
                onClick={person(p.id)}
                right={<StatusPill tone={p.overdue ? "danger" : "warning"} label={p.overdue ? `Overdue · ${fmtDate(p.date)}` : fmtDate(p.date)} />}
              />
            ))}
          </List>
        </SectionCard>

        <SectionCard title="Joining & leaving" action={<Button size="sm" variant="ghost" onClick={() => onOpen("checklists")}>Checklists</Button>}>
          <div className="grid gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-xs text-ink-muted">
                <UserPlus className="size-3.5" /> Joining
              </p>
              <List empty="No one joining in the next 60 days">
                {d.upcomingJoiners.map((p) => (
                  <PersonRow key={p.id} name={p.name} sub={p.designation} onClick={person(p.id)} right={<span className="text-xs text-ink-muted">{fmtDate(p.date)}</span>} />
                ))}
              </List>
            </div>
            <div>
              <p className="flex items-center gap-1.5 text-xs text-ink-muted">
                <DoorOpen className="size-3.5" /> Serving notice
              </p>
              <List empty="No one is leaving">
                {d.leaving.map((p) => (
                  <PersonRow
                    key={p.id}
                    name={p.name}
                    sub={p.designation}
                    onClick={person(p.id)}
                    right={<span className={`text-xs ${p.overdue ? "text-red-600" : "text-ink-muted"}`}>{p.date ? `Last day ${fmtDate(p.date)}` : "No last day"}</span>}
                  />
                ))}
              </List>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Open checklists">
          {d.checklists.length === 0 ? (
            <EmptyState icon={ClipboardList} title="No open checklists" description="Start onboarding for a new joiner from their record." />
          ) : (
            <ul className="grid gap-3">
              {d.checklists.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={person(c.user.id)} className="grid w-full gap-1 text-left text-sm">
                    <span className="flex justify-between gap-2">
                      <span className="truncate font-medium">{c.user.name}</span>
                      <span className="shrink-0 text-xs text-ink-muted">
                        {c.kind === "onboarding" ? "Joining" : "Leaving"} · {c.done}/{c.total}
                      </span>
                    </span>
                    <span className="h-1.5 overflow-hidden rounded-full bg-surface">
                      <span className="block h-full rounded-full bg-brand-purple" style={{ width: `${c.total ? (c.done / c.total) * 100 : 0}%` }} />
                    </span>
                    {c.overdue > 0 && <span className="text-xs text-red-600">{c.overdue} overdue</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Birthdays" description="Next 30 days">
          <List empty="No birthdays coming up (add dates of birth in Team profiles)">
            {d.birthdays.map((p) => (
              <PersonRow key={p.id} name={p.name} sub={fmtDayMonth(p.date)} right={<span className="flex items-center gap-1 text-xs text-ink-muted"><Cake className="size-3.5" />{when(p.inDays)}</span>} />
            ))}
          </List>
        </SectionCard>

        <SectionCard title="Work anniversaries" description="Next 30 days">
          <List empty="No anniversaries coming up">
            {d.anniversaries.map((p) => (
              <PersonRow
                key={p.id}
                name={p.name}
                sub={`${p.years} year${p.years === 1 ? "" : "s"} · ${fmtDayMonth(p.date)}`}
                right={<span className="flex items-center gap-1 text-xs text-ink-muted"><PartyPopper className="size-3.5" />{when(p.inDays)}</span>}
              />
            ))}
          </List>
        </SectionCard>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <SectionCard title="By department">
          {d.byDepartment.length ? (
            <DonutChart
              data={d.byDepartment.map((x) => ({ key: x.label.toLowerCase().replace(/\W+/g, "_"), label: x.label, value: x.value }))}
              centerLabel="People"
              centerValue={String(d.byDepartment.reduce((n, x) => n + x.value, 0))}
            />
          ) : (
            <EmptyState title="No departments yet" />
          )}
        </SectionCard>
        <SectionCard title="By employment type">
          {d.byType.length ? (
            <DonutChart
              data={d.byType.map((x) => ({ key: x.label, label: TYPE_LABEL[x.label as keyof typeof TYPE_LABEL] ?? x.label, value: x.value }))}
              centerLabel="With records"
              centerValue={String(d.byType.reduce((n, x) => n + x.value, 0))}
            />
          ) : (
            <EmptyState title="No employment records yet" description="Open an employee and fill in their employment details." />
          )}
        </SectionCard>
      </div>
    </div>
  );
}
