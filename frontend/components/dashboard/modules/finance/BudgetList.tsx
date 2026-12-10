import { MeterBar } from "@/components/dashboard/common/MeterBar";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { EXPENSE_CATEGORY_LABEL } from "@/constants/dashboard/status";
import { formatCurrency } from "@/lib/format";
import type { Budget } from "@/types/dashboard";

export function BudgetList({ budgets }: { budgets: Budget[] }) {
  return (
    <SectionCard title="Monthly budgets" description="Spend vs limit per category">
      <ul className="space-y-4">
        {budgets.map((budget) => {
          const pct = Math.round((budget.spent / budget.limit) * 100);
          const accent = pct >= 90 ? "danger" : pct >= 70 ? "purple" : "lime";
          return (
            <li key={budget.category} className="space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-ink">{EXPENSE_CATEGORY_LABEL[budget.category]}</span>
                <span className="text-xs text-ink-muted">
                  {formatCurrency(budget.spent)} / {formatCurrency(budget.limit)}
                </span>
              </div>
              <MeterBar value={pct} accent={accent} label={`${budget.category} budget`} />
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}
