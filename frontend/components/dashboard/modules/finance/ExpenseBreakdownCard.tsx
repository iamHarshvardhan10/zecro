"use client";

import { DonutChart } from "@/components/dashboard/charts/DonutChart";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { EXPENSE_CATEGORY_LABEL } from "@/constants/dashboard/status";
import { formatCompactCurrency } from "@/lib/format";
import { useAppSelector } from "@/redux/hooks";
import { selectExpenses } from "@/redux/slices/financeSlice";
import type { ExpenseCategory } from "@/types/dashboard";

/** Reads from Redux so approving/rejecting an expense updates the chart. */
export function ExpenseBreakdownCard() {
  const expenses = useAppSelector(selectExpenses);

  const slices = (Object.keys(EXPENSE_CATEGORY_LABEL) as ExpenseCategory[])
    .map((category) => ({
      key: category,
      label: EXPENSE_CATEGORY_LABEL[category],
      value: expenses
        .filter((e) => e.category === category && e.status !== "rejected")
        .reduce((sum, e) => sum + e.amount, 0),
    }))
    .filter((slice) => slice.value > 0);
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);

  return (
    <SectionCard title="Spend by category" description="Approved & pending, excluding rejected">
      <DonutChart data={slices} centerLabel="Total spend" centerValue={formatCompactCurrency(total)} />
    </SectionCard>
  );
}
