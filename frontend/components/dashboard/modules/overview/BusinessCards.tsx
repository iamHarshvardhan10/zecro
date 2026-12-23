"use client";

import { Cake, PartyPopper } from "lucide-react";

import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatusPill } from "@/components/dashboard/common/StatusPill";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import type { OverviewFinance, OverviewInventory, OverviewPayroll, OverviewPeople, OverviewSales } from "@/types/overview";

import { CardLink, EmptyLine, ListRow, MiniStat, inDaysLabel, inrShort, plural, shortDate } from "./overviewUtils";

function Subheading({ children }: { children: React.ReactNode }) {
  return <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">{children}</p>;
}

// ---------- People (hr.view) ----------

export function PeopleCard({ people }: { people: OverviewPeople }) {
  const { stats } = people;
  const changes = [
    ...people.upcomingJoiners.map((p) => ({ ...p, label: "Joins", tone: "success" as const })),
    ...people.leaving.map((p) => ({ ...p, label: p.overdue ? "Exit overdue" : "Leaves", tone: p.overdue ? ("danger" as const) : ("warning" as const) })),
    ...people.probationDue.map((p) => ({
      ...p,
      label: p.overdue ? "Probation overdue" : "Probation ends",
      tone: p.overdue ? ("danger" as const) : ("info" as const),
    })),
  ].slice(0, 6);

  return (
    <SectionCard title="People" description="Your organization at a glance" action={<CardLink href="/dashboard/hr">People</CardLink>}>
      <div className="space-y-5">
        <div className="grid grid-cols-3 gap-2">
          <MiniStat label="Headcount" value={stats.headcount} />
          <MiniStat label="Present" value={stats.presentToday} />
          <MiniStat label="On leave" value={stats.onLeaveToday} />
        </div>

        {people.celebrations.length > 0 && (
          <div className="space-y-1">
            <Subheading>Celebrations</Subheading>
            <ul>
              {people.celebrations.map((c) => (
                <ListRow
                  key={`${c.kind}-${c.id}`}
                  lead={
                    <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand-purple-soft text-[#8a4fd1]">
                      {c.kind === "birthday" ? <Cake className="size-3.5" aria-hidden /> : <PartyPopper className="size-3.5" aria-hidden />}
                    </span>
                  }
                  title={c.name}
                  sub={c.kind === "birthday" ? "Birthday" : `${plural(c.years ?? 1, "year")} at the company`}
                  end={<span className="text-xs text-ink-subtle">{inDaysLabel(c.inDays)}</span>}
                />
              ))}
            </ul>
          </div>
        )}

        <div className="space-y-1">
          <Subheading>Coming up</Subheading>
          {changes.length === 0 ? (
            <EmptyLine>No joiners, exits or probation reviews coming up.</EmptyLine>
          ) : (
            <ul>
              {changes.map((p) => (
                <ListRow
                  key={`${p.label}-${p.id}`}
                  href="/dashboard/hr"
                  lead={<UserAvatar name={p.name} size="sm" />}
                  title={p.name}
                  sub={[p.designation, p.date ? shortDate(p.date) : null].filter(Boolean).join(" · ")}
                  end={<StatusPill label={p.label} tone={p.tone} />}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </SectionCard>
  );
}

// ---------- Sales (crm.view) ----------

export function SalesCard({ sales }: { sales: OverviewSales }) {
  const { pipeline, proposals } = sales;
  return (
    <SectionCard
      title="Sales"
      description={pipeline.seesAll ? "The whole pipeline" : "Your clients and deals"}
      action={<CardLink href="/dashboard/crm">CRM</CardLink>}
    >
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-2">
          <MiniStat label={`Open deals (${pipeline.openDeals})`} value={inrShort(pipeline.pipelineValue)} />
          <MiniStat label="Weighted" value={inrShort(pipeline.weightedValue)} />
          <MiniStat label="Won this month" value={inrShort(pipeline.wonThisMonth)} tone="success" />
          <MiniStat label="Win rate (90 days)" value={pipeline.winRate === null ? "—" : `${pipeline.winRate}%`} />
        </div>

        {proposals && (
          <div className="space-y-1">
            <div className="flex items-baseline justify-between gap-2">
              <Subheading>Proposals awaiting a reply</Subheading>
              <span className="text-xs text-ink-subtle">
                {proposals.awaiting} · {inrShort(proposals.awaitingValue)}
                {proposals.viewed ? ` · ${proposals.viewed} viewed` : ""}
              </span>
            </div>
            {proposals.expiringSoon.length === 0 ? (
              <EmptyLine>None expiring this week.</EmptyLine>
            ) : (
              <ul>
                {proposals.expiringSoon.map((p) => (
                  <ListRow
                    key={p.id}
                    href="/dashboard/proposals"
                    title={`${p.number} · ${p.title}`}
                    sub={`${p.client?.name ?? "No client"} · ${inrShort(p.value)}`}
                    end={
                      <StatusPill
                        label={p.expired ? "Expired" : `Expires ${shortDate(p.validUntil)}`}
                        tone={p.expired ? "danger" : "warning"}
                      />
                    }
                  />
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </SectionCard>
  );
}

// ---------- Finance (invoices.view) ----------

export function FinanceCard({ finance }: { finance: OverviewFinance }) {
  return (
    <SectionCard title="Receivables" description="Money clients owe you" action={<CardLink href="/dashboard/invoices">Invoices</CardLink>}>
      <div className="space-y-5">
        <div className="grid grid-cols-3 gap-2">
          <MiniStat label="Outstanding" value={inrShort(finance.outstanding)} />
          <MiniStat label="Overdue" value={inrShort(finance.overdue)} tone={finance.overdue ? "danger" : undefined} />
          <MiniStat label="Received (month)" value={inrShort(finance.receivedThisMonth)} tone="success" />
        </div>
        <div className="space-y-1">
          <Subheading>Oldest overdue</Subheading>
          {finance.overdueInvoices.length === 0 ? (
            <EmptyLine>No overdue invoices.</EmptyLine>
          ) : (
            <ul>
              {finance.overdueInvoices.map((i) => (
                <ListRow
                  key={i.id}
                  href="/dashboard/invoices"
                  title={i.client.name}
                  sub={[i.number, i.title].filter(Boolean).join(" · ")}
                  end={
                    <div className="text-right">
                      <p className="text-sm text-ink">{inrShort(i.balance)}</p>
                      <p className="text-xs text-red-600">{i.daysOverdue}d overdue</p>
                    </div>
                  }
                />
              ))}
            </ul>
          )}
        </div>
        {finance.drafts > 0 && <p className="text-xs text-ink-subtle">{plural(finance.drafts, "draft invoice")} not issued yet.</p>}
      </div>
    </SectionCard>
  );
}

// ---------- Operations (inventory.view / payroll.view) ----------

export function OperationsCard({ inventory, payroll }: { inventory: OverviewInventory | null; payroll: OverviewPayroll | null }) {
  return (
    <SectionCard title="Operations" description="Stock and payroll">
      <div className="space-y-5">
        {payroll && (
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <Subheading>{payroll.label} payroll</Subheading>
              <CardLink href="/dashboard/payroll">Payroll</CardLink>
            </div>
            {payroll.employees === 0 ? (
              <p className="text-sm text-ink-muted">No salaries set up yet.</p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                <MiniStat label="On payroll" value={payroll.employees} />
                <MiniStat label="Slips made" value={payroll.generated} tone={payroll.generated < payroll.employees ? "danger" : undefined} />
                <MiniStat label="Slips sent" value={payroll.sent} tone={payroll.sent === payroll.employees ? "success" : undefined} />
              </div>
            )}
          </div>
        )}

        {inventory && (
          <div className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <Subheading>Inventory</Subheading>
              <CardLink href="/dashboard/inventory">Inventory</CardLink>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <MiniStat
                label="Low / out"
                value={`${inventory.stats.lowStock} / ${inventory.stats.outOfStock}`}
                tone={inventory.stats.outOfStock ? "danger" : undefined}
              />
              <MiniStat label="Open POs" value={inventory.stats.openPurchaseOrders} />
              <MiniStat label="Assets free" value={inventory.stats.assets.available} />
            </div>
            {inventory.reorder.length > 0 && (
              <ul>
                {inventory.reorder.map((i) => (
                  <ListRow
                    key={i.id}
                    href="/dashboard/inventory"
                    title={i.name}
                    sub={`${i.onHand} ${i.unit} on hand${i.reorderLevel !== null ? ` · reorder at ${i.reorderLevel}` : ""}`}
                    end={<StatusPill label={i.status === "out" ? "Out" : "Low"} tone={i.status === "out" ? "danger" : "warning"} />}
                  />
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </SectionCard>
  );
}
