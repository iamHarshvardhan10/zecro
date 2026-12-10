import { ArrowDownLeft, ArrowUpRight, Landmark, Percent } from "lucide-react";
import type { Metadata } from "next";

import { SimpleBarChart } from "@/components/dashboard/charts/SimpleBarChart";
import { PageHeader } from "@/components/dashboard/common/PageHeader";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { StatCard } from "@/components/dashboard/common/StatCard";
import { BudgetList } from "@/components/dashboard/modules/finance/BudgetList";
import { ExpenseBreakdownCard } from "@/components/dashboard/modules/finance/ExpenseBreakdownCard";
import { ExpensesTable } from "@/components/dashboard/modules/finance/ExpensesTable";
import type { ChartConfig } from "@/components/ui/chart";
import { BUDGETS, CASH_FLOW } from "@/data/mock/finance";
import { formatCompactCurrency, formatCurrency } from "@/lib/format";

export const metadata: Metadata = { title: "Finance" };

const cashFlowConfig = {
  revenue: { label: "Revenue", color: "var(--chart-1)" },
  expenses: { label: "Expenses", color: "var(--chart-3)" },
} satisfies ChartConfig;

export default function FinancePage() {
  const current = CASH_FLOW[CASH_FLOW.length - 1];
  const previous = CASH_FLOW[CASH_FLOW.length - 2];
  const change = (now: number, before: number) => ((now - before) / before) * 100;

  const profit = current.revenue - current.expenses;
  const margin = (profit / current.revenue) * 100;
  const yearRevenue = CASH_FLOW.reduce((sum, m) => sum + m.revenue, 0);

  return (
    <>
      <PageHeader
        title="Finance"
        description="Cash flow, budgets and expense approvals in one place."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Revenue (Nov)" value={formatCurrency(current.revenue)} change={change(current.revenue, previous.revenue)} hint="vs Oct" icon={ArrowUpRight} accent="lime" />
        <StatCard label="Expenses (Nov)" value={formatCurrency(current.expenses)} change={change(current.expenses, previous.expenses)} hint="vs Oct" icon={ArrowDownLeft} accent="purple" invertTrend />
        <StatCard label="Net profit" value={formatCurrency(profit)} hint={`${margin.toFixed(1)}% margin`} icon={Percent} accent="blue" />
        <StatCard label="Revenue (12 mo)" value={formatCompactCurrency(yearRevenue)} hint="trailing year" icon={Landmark} accent="lime" />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <SectionCard title="Cash flow" description="Monthly revenue vs expenses" className="xl:col-span-2">
          <SimpleBarChart data={CASH_FLOW} categoryKey="month" config={cashFlowConfig} showLegend className="h-72" />
        </SectionCard>
        <ExpenseBreakdownCard />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <SectionCard title="Expenses" description="Approve or reject pending claims" className="xl:col-span-2">
          <ExpensesTable />
        </SectionCard>
        <BudgetList budgets={BUDGETS} />
      </div>
    </>
  );
}
