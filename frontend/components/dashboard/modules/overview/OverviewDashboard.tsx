"use client";

import Link from "next/link";

import { CtaLink } from "@/components/common/CtaLink";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useApiData } from "@/hooks/useApiData";
import { usePermission } from "@/hooks/useSession";
import { api } from "@/lib/api";
import type { Overview } from "@/types/overview";

import { AttentionList } from "./AttentionList";
import { FinanceCard, OperationsCard, PeopleCard, SalesCard } from "./BusinessCards";
import { DiscussionPoints } from "./DiscussionPoints";
import { Greeting } from "./Greeting";
import { FollowUpsCard, MyProjectsCard, MyTasksCard, TimeOffCard } from "./MyWork";
import { RecentActivity } from "./RecentActivity";
import { LeaveApprovalsCard, ProjectsAtRiskCard, TeamTodayCard } from "./TeamCards";
import { TodayStrip } from "./TodayStrip";
import { UpcomingEvents } from "./UpcomingEvents";

/** One line under the greeting, matching what this member's overview covers. */
function describe(o: Overview | null) {
  if (!o) return "Here's your day at a glance.";
  const business = o.finance || o.sales || o.inventory || o.payroll;
  const team = o.team || o.approvals || o.people;
  if (business && team) return "Your day, your team and how the business is doing.";
  if (business) return "Your day and how the business is doing.";
  if (team) return "Your day and what your team needs from you.";
  return "Your work, time and schedule for today.";
}

/** Shortcuts for what this member does most; the first one is the main button. */
function QuickActions() {
  const canInvoice = usePermission("invoices.manage");
  const canSell = usePermission("crm.manage");
  const canHire = usePermission("hr.manage");

  const actions = [
    canInvoice && { href: "/dashboard/invoices", label: "New invoice" },
    canSell && { href: "/dashboard/crm", label: "Add a deal" },
    canHire && { href: "/dashboard/hr", label: "People" },
    { href: "/dashboard/tasks", label: "Plan my day" },
    { href: "/dashboard/leaves", label: "Apply for leave" },
  ]
    .filter((a): a is { href: string; label: string } => !!a)
    .slice(0, 3);

  const [primary, ...rest] = actions;
  return (
    <>
      {rest.map((a) => (
        <Link key={a.href} href={a.href} className={buttonVariants({ variant: "outline", size: "sm", className: "rounded-full" })}>
          {a.label}
        </Link>
      ))}
      <CtaLink href={primary.href}>{primary.label}</CtaLink>
    </>
  );
}

function OverviewSkeleton() {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-36 rounded-2xl" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Skeleton className="h-80 rounded-2xl xl:col-span-2" />
        <Skeleton className="h-80 rounded-2xl" />
      </div>
    </>
  );
}

export function OverviewDashboard() {
  const { data: o, error, loading, reload } = useApiData(api.overview);

  return (
    <>
      <PageHeader title={<Greeting />} description={describe(o)} actions={<QuickActions />} />

      {loading ? (
        <OverviewSkeleton />
      ) : error || !o ? (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error ?? "Couldn't load your overview"}
          <button type="button" onClick={reload} className="font-medium underline">
            Try again
          </button>
        </div>
      ) : (
        <>
          <TodayStrip me={o.me} />

          <AttentionList overview={o} />

          <div className="grid items-start gap-6 xl:grid-cols-3">
            {/* Main column: work that needs doing */}
            <div className="grid gap-6 xl:col-span-2">
              {o.approvals && o.approvals.pendingLeaves > 0 && (
                <LeaveApprovalsCard
                  key={o.approvals.leaves.map((l) => l.id).join()}
                  approvals={o.approvals}
                  onChange={reload}
                />
              )}
              {o.me.tasks && <MyTasksCard tasks={o.me.tasks} />}
              {o.team && <TeamTodayCard team={o.team} />}
              {(o.finance || o.sales) && (
                <div className="grid gap-6 lg:grid-cols-2">
                  {o.finance && <FinanceCard finance={o.finance} />}
                  {o.sales && <SalesCard sales={o.sales} />}
                </div>
              )}
              {(o.inventory || o.payroll) && <OperationsCard inventory={o.inventory} payroll={o.payroll} />}
            </div>

            {/* Side column: schedule, people and personal things */}
            <div className="grid gap-6">
              <UpcomingEvents />
              {o.people && <PeopleCard people={o.people} />}
              {o.team?.projects && <ProjectsAtRiskCard projects={o.team.projects} />}
              {o.me.projects && <MyProjectsCard projects={o.me.projects} />}
              {o.me.followUps && <FollowUpsCard followUps={o.me.followUps} />}
              <TimeOffCard me={o.me} />
              {o.activity && <RecentActivity items={o.activity} />}
            </div>
          </div>
        </>
      )}

      <DiscussionPoints />
    </>
  );
}
