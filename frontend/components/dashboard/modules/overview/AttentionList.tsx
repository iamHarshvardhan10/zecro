"use client";

import {
  Boxes,
  CalendarClock,
  CalendarOff,
  ChevronRight,
  ClipboardCheck,
  FileClock,
  FolderClock,
  ListChecks,
  PhoneCall,
  Receipt,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { cn } from "@/lib/utils";
import type { Overview } from "@/types/overview";

import { inrShort, plural } from "./overviewUtils";

type Item = { key: string; icon: LucideIcon; text: string; href: string; urgent?: boolean };

/** The things waiting on this member, most pressing first, from every section they can see. */
export function attentionItems(o: Overview): Item[] {
  const items: Item[] = [];
  const add = (item: Item | false | null | undefined | 0) => item && items.push(item);

  // Approvals and money first: other people are waiting on these.
  add(
    !!o.approvals?.pendingLeaves && {
      key: "leaves",
      icon: CalendarOff,
      text: `${plural(o.approvals.pendingLeaves, "leave request")} waiting for your approval`,
      href: "/dashboard/leaves",
      urgent: true,
    },
  );
  add(
    !!o.finance?.overdueCount && {
      key: "invoices",
      icon: Receipt,
      text: `${plural(o.finance.overdueCount, "invoice")} overdue · ${inrShort(o.finance.overdue)} to collect`,
      href: "/dashboard/invoices",
      urgent: true,
    },
  );
  add(
    !!o.me.followUps?.overdue && {
      key: "followups",
      icon: PhoneCall,
      text: `${plural(o.me.followUps.overdue, "follow-up")} overdue`,
      href: "/dashboard/crm",
      urgent: true,
    },
  );
  const expiring = o.sales?.proposals?.expiringSoon.length ?? 0;
  add(
    expiring > 0 && {
      key: "proposals",
      icon: FileClock,
      text: `${plural(expiring, "proposal")} expiring this week without a reply`,
      href: "/dashboard/proposals",
    },
  );

  // People
  const probation = o.people?.probationDue.length ?? 0;
  add(
    probation > 0 && {
      key: "probation",
      icon: ClipboardCheck,
      text: `${plural(probation, "probation review")} due in the next 30 days`,
      href: "/dashboard/hr",
      urgent: o.people!.probationDue.some((p) => p.overdue),
    },
  );
  add(
    !!o.people?.stats.overdueTasks && {
      key: "checklists",
      icon: CalendarClock,
      text: `${plural(o.people.stats.overdueTasks, "onboarding / offboarding task")} overdue`,
      href: "/dashboard/hr",
      urgent: true,
    },
  );

  // Operations
  const payroll = o.payroll;
  add(
    !!payroll &&
      payroll.employees > 0 &&
      payroll.sent < payroll.employees && {
        key: "payroll",
        icon: Wallet,
        text:
          payroll.generated < payroll.employees
            ? `${payroll.label} salary slips: ${payroll.generated} of ${payroll.employees} generated`
            : `${payroll.label} salary slips: ${payroll.employees - payroll.sent} not sent yet`,
        href: "/dashboard/payroll",
      },
  );
  const stockAlerts = (o.inventory?.stats.lowStock ?? 0) + (o.inventory?.stats.outOfStock ?? 0);
  add(
    stockAlerts > 0 && {
      key: "stock",
      icon: Boxes,
      text: `${plural(stockAlerts, "item")} low or out of stock`,
      href: "/dashboard/inventory",
      urgent: !!o.inventory?.stats.outOfStock,
    },
  );

  // Work
  const lateProjects = o.team?.projects?.filter((p) => p.isOverdue).length ?? 0;
  add(
    lateProjects > 0 && {
      key: "projects",
      icon: FolderClock,
      text: `${plural(lateProjects, "project")} past the due date`,
      href: "/dashboard/projects",
      urgent: true,
    },
  );
  add(
    !!o.me.tasks?.carriedOver && {
      key: "tasks",
      icon: ListChecks,
      text: `${plural(o.me.tasks.carriedOver, "task")} carried over from earlier days`,
      href: "/dashboard/tasks",
    },
  );

  return items.sort((a, b) => Number(!!b.urgent) - Number(!!a.urgent));
}

export function AttentionList({ overview }: { overview: Overview }) {
  const items = attentionItems(overview);
  if (!items.length) return null;

  return (
    <SectionCard title="Needs your attention" description="Things waiting on you right now">
      <ul className="grid gap-2 md:grid-cols-2">
        {items.map((item) => (
          <li key={item.key}>
            <Link
              href={item.href}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ring-1 transition-colors",
                item.urgent ? "bg-red-50/60 text-red-800 ring-red-100 hover:bg-red-50" : "bg-surface text-ink ring-transparent hover:ring-border",
              )}
            >
              <span
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-lg",
                  item.urgent ? "bg-red-100 text-red-600" : "bg-background text-ink-muted",
                )}
              >
                <item.icon className="size-3.5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">{item.text}</span>
              <ChevronRight className="size-4 shrink-0 opacity-50 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </SectionCard>
  );
}
