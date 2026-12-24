"use client";

import { AlertTriangle, ArrowDownLeft, ArrowUpRight, Banknote, Hourglass, Landmark, Loader2, Receipt, Wallet } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { SimpleBarChart } from "@/components/dashboard/charts/SimpleBarChart";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatCard } from "@/components/dashboard/common/StatCard";
import type { ChartConfig } from "@/components/ui/chart";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { FinanceOptions, FinanceOverview } from "@/types/finance";

import { BudgetBar, ProfitText, fmtMonth, inr, inrShort, marginText, type Period } from "./financeFormat";

const pnlConfig = {
  revenue: { label: "Revenue", color: "var(--chart-1)" },
  costs: { label: "Costs", color: "var(--chart-3)" },
} satisfies ChartConfig;
const cashConfig = {
  cashIn: { label: "Money in", color: "var(--chart-2)" },
  cashOut: { label: "Money out", color: "var(--chart-4)" },
} satisfies ChartConfig;
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const rupeeTick = (v: number) => `₹${compact.format(v)}`;

export function OverviewTab({ period, options, onTab }: { period: Period; options: FinanceOptions; onTab: (tab: string) => void }) {
  const [data, setData] = useState<FinanceOverview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.financeOverview(period.from, period.to).then(
      (d) => !cancelled && setData(d),
      (err) => !cancelled && setError(err instanceof Error ? err.message : "Couldn't load"),
    );
    return () => {
      cancelled = true;
    };
  }, [period.from, period.to]);

  if (error) return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>;
  if (!data) return <Loader2 className="mx-auto mt-12 size-6 animate-spin text-ink-muted" />;
  const t = data.totals;
  const label = (k: string) => options.categories.find((c) => c.key === k)?.label ?? k;
  const months = data.months.map((m) => ({ ...m, label: fmtMonth(m.month) }));

  return (
    <div className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={`Revenue · ${period.label}`} value={inr(t.revenue)} hint={`${inr(t.invoiced)} invoiced incl. GST`} icon={ArrowUpRight} accent="lime" />
        <StatCard label="Costs" value={inr(t.costs)} hint={`Expenses ${inrShort(t.expenses)} · Bills ${inrShort(t.bills)} · Salaries ${inrShort(t.salaries)}`} icon={ArrowDownLeft} accent="purple" />
        <StatCard label="Profit" value={inr(t.profit)} hint={`${marginText(t)} margin`} icon={Landmark} accent="blue" />
        <StatCard label="Money received" value={inr(t.received)} hint={`Net cash ${inr(data.netCash)}`} icon={Banknote} accent="lime" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { icon: Hourglass, label: "Clients owe you", value: inr(data.receivables.total), hint: data.receivables.overdue ? `${inr(data.receivables.overdue)} overdue` : "Nothing overdue", danger: data.receivables.overdue > 0, href: "/dashboard/invoices" },
          { icon: Wallet, label: "You owe vendors", value: inr(data.payables.total), hint: data.payables.overdue ? `${inr(data.payables.overdue)} overdue` : `${data.payables.open} open bill${data.payables.open === 1 ? "" : "s"}`, danger: data.payables.overdue > 0, tab: "bills" },
          { icon: Receipt, label: "Claims", value: `${data.claims.pending.count} to approve`, hint: [
              data.claims.pending.count ? `${inr(data.claims.pending.amount)} waiting for approval` : null,
              data.claims.toReimburse.count ? `${inr(data.claims.toReimburse.amount)} approved, to reimburse` : null,
            ]
              .filter(Boolean)
              .join(" · ") || "Nothing waiting", danger: data.claims.pending.count > 0, tab: "expenses" },
          { icon: ArrowUpRight, label: "Costs not billed yet", value: inr(data.unbilled.amount), hint: `${data.unbilled.count} billable item${data.unbilled.count === 1 ? "" : "s"}`, danger: false, tab: "ledger" },
        ].map((x) => {
          const body = (
            <>
              <p className="flex items-center gap-1.5 text-xs text-ink-muted">
                <x.icon className="size-3.5" /> {x.label}
              </p>
              <p className="mt-1 text-lg font-medium text-ink">{x.value}</p>
              <p className={cn("text-xs", x.danger ? "text-red-600" : "text-ink-subtle")}>{x.hint}</p>
            </>
          );
          return x.href ? (
            <Link key={x.label} href={x.href} className="rounded-2xl border border-border bg-white p-4 hover:bg-surface/50">
              {body}
            </Link>
          ) : (
            <button key={x.label} type="button" onClick={() => onTab(x.tab!)} className="rounded-2xl border border-border bg-white p-4 text-left hover:bg-surface/50">
              {body}
            </button>
          );
        })}
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <SectionCard title="Profit & loss" description="Revenue vs costs (before GST), last 12 months">
          <SimpleBarChart data={months} categoryKey="label" config={pnlConfig} showLegend tickFormatter={rupeeTick} className="h-64" />
        </SectionCard>
        <SectionCard title="Cash flow" description="Money in vs money out, last 12 months">
          <SimpleBarChart data={months} categoryKey="label" config={cashConfig} showLegend tickFormatter={rupeeTick} className="h-64" />
        </SectionCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <SectionCard title="Top clients" description={`By revenue · ${period.label}`} action={<button type="button" onClick={() => onTab("ledger")} className="text-xs text-[#2f68c0] hover:underline">All clients</button>}>
          {data.topClients.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-muted">No client revenue in this period.</p>
          ) : (
            <ul className="divide-y divide-border">
              {data.topClients.map((c) => (
                <li key={c.client.id}>
                  <Link href={`/dashboard/finance/clients/${c.client.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-surface/50">
                    <span className="truncate text-sm text-ink">{c.client.name}</span>
                    <span className="text-right text-xs">
                      <span className="block text-ink">{inr(c.totals.revenue)}</span>
                      <ProfitText value={c.totals.profit} /> <span className="text-ink-subtle">· {marginText(c.totals)}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Projects near budget" description="Costs at 90% of the budget or more">
          {data.overBudget.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-muted">Every project with a budget is within it.</p>
          ) : (
            <ul className="divide-y divide-border">
              {data.overBudget.map((p) => (
                <li key={p.project.id}>
                  <Link href={`/dashboard/finance/projects/${p.project.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:bg-surface/50">
                    <span className="min-w-0">
                      <span className="flex items-center gap-1 truncate text-sm text-ink">
                        {(p.budget.used ?? 0) > 100 && <AlertTriangle className="size-3.5 text-red-500" />} {p.project.name}
                      </span>
                      <span className="block truncate text-xs text-ink-subtle">
                        {p.client?.name ?? "Internal"} · {inr(p.budget.spent)} of {inr(p.budget.amount)}
                      </span>
                    </span>
                    <BudgetBar used={p.budget.used} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Spending this month" description="Expenses + bills by category, against budgets" action={<button type="button" onClick={() => onTab("budgets")} className="text-xs text-[#2f68c0] hover:underline">Budgets</button>}>
          {data.categoriesThisMonth.length === 0 ? (
            <p className="py-6 text-center text-sm text-ink-muted">Nothing spent yet this month.</p>
          ) : (
            <ul className="space-y-3">
              {data.categoriesThisMonth.slice(0, 8).map((c) => (
                <li key={c.category} className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate text-ink">{label(c.category)}</span>
                    <span className="text-xs text-ink-subtle">
                      {inr(c.spent)}
                      {c.limit ? ` of ${inr(c.limit)}` : ""}
                    </span>
                  </span>
                  {c.limit ? <BudgetBar used={c.used} /> : null}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      {(data.overhead.costs > 0) && (
        <p className="text-xs text-ink-subtle">
          {inr(data.overhead.costs)} of costs in this period aren&apos;t tied to a client or project (overhead: {inr(data.overhead.salaries)} salaries for time without project tasks, {inr(data.overhead.expenses + data.overhead.bills)} expenses and bills).
        </p>
      )}
    </div>
  );
}
